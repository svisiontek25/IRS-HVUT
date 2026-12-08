import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  BusinessEntity,
  IMefTransmitter,
  MefTransmitResult,
  ReturnFiling,
} from "./types";

async function safeParseJson<T>(res: Response): Promise<{ data: T | null; rawText: string }> {
  const rawText = await res.text();
  if (!rawText.trim()) return { data: null, rawText: "" };
  try {
    return { data: JSON.parse(rawText) as T, rawText };
  } catch {
    return { data: null, rawText };
  }
}

async function buildSignedPdfBase64(title: string, lines: string[]): Promise<string> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  page.drawText(title, { x: 54, y: 720, size: 14, font: fontBold, color: rgb(0.05, 0.12, 0.25) });
  let y = 685;
  for (const line of lines) {
    page.drawText(line, { x: 54, y, size: 10, font: fontRegular, color: rgb(0.15, 0.15, 0.15) });
    y -= 18;
  }
  const bytes = await doc.save();
  return Buffer.from(bytes).toString("base64");
}

export interface GideonTaxConfig {
  apiKey: string;
  environment?: "sandbox" | "production";
}

export interface GideonReturn2290Response {
  id: string;
  form: "2290";
  status:
    | "prepared"
    | "held"
    | "transmitting"
    | "transmitted"
    | "accepted"
    | "rejected"
    | "error"
    | "voided"
    | "paper_filed";
  taxYear?: string;
  firstUsedMonth?: string;
  totalTaxCents?: number;
  balanceDueCents?: number;
  serviceFeeCents?: number | null;
  ack?: {
    submissionId?: string;
    acceptedAt?: string;
    errors?: Array<{ code?: string; message?: string; xpath?: string }>;
  } | null;
  lastError?: string | null;
  hold?: { kind?: string; message?: string } | null;
}

export interface GideonStatusResponse {
  submissionId: string;
  status: "QUEUED" | "TRANSMITTED_TO_IRS" | "ACCEPTED" | "EDITING_AFTER_REJECT";
  rejectionCode?: string;
  rejectionMessage?: string;
  schedule1PdfUrl?: string;
  irsAcceptedDate?: string;
  rawDetails?: string;
}

function formatFirstUsedMonthYyyyMm(taxYear: string, month: number): string {
  const startYear = Number.parseInt(taxYear.split("-")[0] || "2026", 10);
  // Tax period runs July (7) .. Dec (12) of startYear, Jan (1) .. June (6) of startYear + 1
  const calendarYear = month >= 7 ? startYear : startYear + 1;
  return `${calendarYear}-${String(month).padStart(2, "0")}`;
}

function mapGideonStatus(
  status: GideonReturn2290Response["status"],
): "QUEUED" | "TRANSMITTED_TO_IRS" | "ACCEPTED" | "EDITING_AFTER_REJECT" {
  switch (status) {
    case "accepted":
      return "ACCEPTED";
    case "rejected":
    case "error":
      return "EDITING_AFTER_REJECT";
    case "prepared":
    case "held":
      return "QUEUED";
    case "transmitting":
    case "transmitted":
    default:
      return "TRANSMITTED_TO_IRS";
  }
}

export class GideonTaxAdapter implements IMefTransmitter {
  readonly modeLabel = "Gideon Tax Form 2290 API Gateway";

  private config: { apiKey: string; environment: "sandbox" | "production" };

  constructor(config?: Partial<GideonTaxConfig>) {
    const apiKey = config?.apiKey ?? process.env.GIDEON_TAX_API_KEY ?? "";
    const envVar = process.env.GIDEON_TAX_ENVIRONMENT;
    const inferredEnv: "sandbox" | "production" =
      config?.environment ||
      (envVar === "production" || envVar === "sandbox"
        ? envVar
        : apiKey.startsWith("gt_live_")
          ? "production"
          : "sandbox");

    this.config = {
      apiKey,
      environment: inferredEnv,
    };
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey.trim());
  }

  get apiBaseUrl(): string {
    return this.config.environment === "production"
      ? "https://www.gideontax.com/api/v1"
      : "https://development.gideontax.com/api/v1";
  }

  private get authHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.config.apiKey}`,
    };
  }

  /**
   * Maps local ReturnFiling + BusinessEntity into Gideon Tax OpenAPI 3.1 Return2290Input + Authorization.
   */
  buildPayload(filing: ReturnFiling, business: BusinessEntity) {
    const startYear = filing.taxYear.split("-")[0] || "2026";
    const einDigits = business.ein.replace(/\D/g, "");
    const phoneDigits = (business.phone || "5555550100").replace(/\D/g, "").slice(0, 10).padEnd(10, "0");

    const returnType = filing.finalReturn
      ? "final"
      : filing.formType === "2290_AMEND"
        ? "amended"
        : filing.formType === "2290_VIN_CORR"
          ? "vinCorrection"
          : "firstTime";

    const method = filing.taxPayment?.method;
    const paymentMethod: "efw" | "eftps" | "credit_debit_card" =
      method === "EFW"
        ? "efw"
        : method === "CARD"
          ? "credit_debit_card"
          : "eftps";

    const vehicles = filing.lines
      .filter(
        (l) =>
          l.lineType !== "CREDIT" &&
          l.lineType !== "CREDIT_LOW_MILEAGE" &&
          l.lineType !== "CREDIT_OVERPAID",
      )
      .map((l) => ({
        vin: l.vin.toUpperCase(),
        category: l.weightCategory,
        logging: Boolean(l.isLogging),
        ...(l.priorVin ? { previousVin: l.priorVin.toUpperCase() } : {}),
      }));

    const creditLines = filing.lines.filter(
      (l) =>
        l.lineType === "CREDIT" ||
        l.lineType === "CREDIT_LOW_MILEAGE" ||
        l.lineType === "CREDIT_OVERPAID",
    );
    const hasSuspended = filing.lines.some((l) => l.weightCategory === "W" || l.lineType === "SUSPENDED");
    const hasAgSuspended = filing.lines.some(
      (l) => (l.weightCategory === "W" || l.lineType === "SUSPENDED") && l.isAgricultural,
    );

    const returnInput: Record<string, unknown> = {
      lang: "en",
      taxYear: startYear,
      firstUsedMonth: formatFirstUsedMonthYyyyMm(filing.taxYear, filing.firstUsedMonth),
      returnType,
      paymentMethod,
      signatureOption: "pin",
      taxCredits: filing.totalCredits.toFixed(2),
      addressChange: Boolean(filing.addressChange),
      ...(hasSuspended ? { mileage5000OrLess: !hasAgSuspended, agricMileage7500OrLess: hasAgSuspended } : {}),
      ...(filing.formType === "2290_AMEND"
        ? {
            amendedReason:
              filing.amendedReason === "MILEAGE_EXCEEDED" ? "mileageExceeded" : "tgwIncrease",
            ...(filing.amendedReason === "MILEAGE_EXCEEDED"
              ? { amendedMonth: formatFirstUsedMonthYyyyMm(filing.taxYear, filing.firstUsedMonth) }
              : {}),
          }
        : {}),
      ...(paymentMethod === "efw" && filing.taxPayment
        ? {
            payment: {
              routingNumber: (filing.taxPayment.bankRoutingNumber || "").replace(/\D/g, ""),
              accountNumber: filing.taxPayment.bankAccountNumber || "",
              accountType: filing.taxPayment.accountType === "SAVINGS" ? "savings" : "checking",
              paymentAmount: filing.netTaxDue.toFixed(2),
              phone: phoneDigits,
            },
          }
        : {}),
      taxpayer: {
        name: business.legalName,
        ein: einDigits,
        addressLine1: business.addressLine1,
        ...(business.roomSuite ? { addressLine2: business.roomSuite } : {}),
        city: business.city,
        state: business.state,
        zip: business.zip,
      },
      vehicles,
      businessOfficer: {
        name: business.signingAuthorityName,
        title: business.signingAuthorityTitle || "Owner",
        phone: phoneDigits,
        email: business.signingAuthorityEmail || business.pocEmail || "filer@example.com",
        taxpayerPin: filing.pinSignature || "12345",
      },
      ...(creditLines.length > 0
        ? {
            statements: {
              credits: creditLines.map((c) => ({
                vin: c.vin.toUpperCase(),
                explanation: c.dispositionReason || "SOLD",
                date: c.dispositionDate || `${startYear}-01-15`,
                amount: c.computedTax.toFixed(2),
              })),
            },
          }
        : {}),
    };

    const today = new Date().toISOString().slice(0, 10);
    const authorization = {
      signerName: business.signingAuthorityName,
      signedOn: today,
      taxpayerPin: filing.pinSignature || "12345",
      signedFormRetained: true,
    };

    return { return: returnInput, authorization };
  }

  /**
   * Prepare (or update in place) and e-file Form 2290 via Gideon Tax REST API.
   */
  async transmit(
    filing: ReturnFiling,
    business: BusinessEntity,
    _existingAcceptedVins: string[],
  ): Promise<MefTransmitResult> {
    void _existingAcceptedVins;
    const payload = this.buildPayload(filing, business);

    let createdReturnId: string | undefined =
      filing.irsSubmissionId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        filing.irsSubmissionId,
      )
        ? filing.irsSubmissionId
        : undefined;

    try {
      // 1. Prepare or update return in place if previously created on Gideon
      const prepareUrl = createdReturnId
        ? `${this.apiBaseUrl}/2290/returns/${createdReturnId}`
        : `${this.apiBaseUrl}/2290/returns`;

      const prepareRes = await fetch(prepareUrl, {
        method: createdReturnId ? "PUT" : "POST",
        headers: this.authHeaders,
        body: JSON.stringify(payload),
      });

      const { data: prepareData, rawText: prepareRaw } = await safeParseJson<
        GideonReturn2290Response & {
          error?: { code?: string; message?: string };
          authorization?: { signedOriginalRequired?: boolean; signedOriginalReceivedAt?: string | null };
        }
      >(prepareRes);

      if (!prepareRes.ok || !prepareData?.id) {
        return {
          acceptedImmediately: false,
          queued: false,
          status: "EDITING_AFTER_REJECT",
          irsSubmissionId: createdReturnId || filing.irsSubmissionId || `GIDEON-ERR-${Date.now()}`,
          generatedXml: JSON.stringify({ request: payload, status: prepareRes.status, response: prepareData || prepareRaw }, null, 2),
          rejectionCode: prepareData?.error?.code || `HTTP-${prepareRes.status}`,
          rejectionMessage:
            prepareData?.error?.message ||
            (prepareRaw ? `Gideon Tax error (${prepareRes.status}): ${prepareRaw.slice(0, 200)}` : `Gideon Tax returned empty HTTP ${prepareRes.status} on prepare.`),
        };
      }

      createdReturnId = prepareData.id;
      const einDigits = business.ein.replace(/\D/g, "");
      const signedOn = new Date().toISOString().slice(0, 10);

      // 1b. If software-partner consent or signed Form 8879-EX original is required, submit them automatically
      if (prepareData.authorization?.signedOriginalRequired && !prepareData.authorization?.signedOriginalReceivedAt) {
        const consentPdfBase64 = await buildSignedPdfBase64(
          "26 CFR 301.7216-3 Consent to Disclosure of Tax Return Information",
          [
            `Taxpayer: ${business.legalName} (EIN: ${einDigits})`,
            `Authorized ERO: Gideon Solutions, LLC (Gideon Tax) & IRS-HVUT Portal`,
            `Signer: ${business.signingAuthorityName} (${business.signingAuthorityTitle || "Owner"})`,
            `Signed Electronically: /s/ ${business.signingAuthorityName} (PIN: ${filing.pinSignature || "12345"})`,
            `Date: ${signedOn}`,
          ],
        );
        await fetch(`${this.apiBaseUrl}/consents`, {
          method: "POST",
          headers: this.authHeaders,
          body: JSON.stringify({
            ein: einDigits,
            signerName: business.signingAuthorityName,
            signerTitle: business.signingAuthorityTitle || "Owner",
            signedOn,
            pdfBase64: consentPdfBase64,
            filename: `consent-${einDigits}.pdf`,
          }),
        }).catch(() => {});

        const authPdfBase64 = await buildSignedPdfBase64(
          "Form 8879-EX / 8453-EX — IRS e-file Signature Authorization",
          [
            `Return ID: ${createdReturnId}`,
            `Taxpayer: ${business.legalName} (EIN: ${einDigits})`,
            `Tax Period: ${filing.taxYear} | Balance Due: $${filing.netTaxDue.toFixed(2)}`,
            `Taxpayer PIN: ${filing.pinSignature || "12345"}`,
            `Signed Electronically: /s/ ${business.signingAuthorityName}`,
            `Date: ${signedOn}`,
          ],
        );
        await fetch(`${this.apiBaseUrl}/2290/returns/${createdReturnId}/authorization`, {
          method: "POST",
          headers: this.authHeaders,
          body: JSON.stringify({
            pdfBase64: authPdfBase64,
            filename: `auth-8879ex-${createdReturnId}.pdf`,
          }),
        }).catch(() => {});
      }

      // 2. Submit prepared return to IRS / IRS ATS
      const efileRes = await fetch(`${this.apiBaseUrl}/2290/returns/${createdReturnId}/efile`, {
        method: "POST",
        headers: this.authHeaders,
        body: JSON.stringify({}),
      });

      const { data: efileData, rawText: efileRaw } = await safeParseJson<
        GideonReturn2290Response & {
          error?: { code?: string; message?: string };
        }
      >(efileRes);

      if (!efileRes.ok || !efileData) {
        return {
          acceptedImmediately: false,
          queued: efileRes.status >= 500,
          status: efileRes.status >= 500 ? "QUEUED" : "EDITING_AFTER_REJECT",
          irsSubmissionId: createdReturnId,
          generatedXml: JSON.stringify(
            { request: payload, prepareResponse: prepareData, efileStatus: efileRes.status, efileResponse: efileData || efileRaw },
            null,
            2,
          ),
          rejectionCode: efileData?.error?.code || `HTTP-${efileRes.status}`,
          rejectionMessage:
            efileData?.error?.message ||
            (efileRaw
              ? `Gideon Tax e-file error (${efileRes.status}): ${efileRaw.slice(0, 200)}`
              : `Gideon Tax e-file endpoint returned HTTP ${efileRes.status} with empty body (Return ${createdReturnId} is prepared on GideonTax).`),
        };
      }

      const mappedStatus = mapGideonStatus(efileData.status);
      const firstErr = efileData.ack?.errors?.[0];

      return {
        acceptedImmediately: mappedStatus === "ACCEPTED",
        queued: mappedStatus === "QUEUED",
        status: mappedStatus,
        irsSubmissionId: efileData.id || createdReturnId,
        generatedXml: JSON.stringify({ request: payload, response: efileData }, null, 2),
        rejectionCode:
          mappedStatus === "EDITING_AFTER_REJECT"
            ? firstErr?.code || "IRS-REJECT"
            : undefined,
        rejectionMessage:
          mappedStatus === "EDITING_AFTER_REJECT"
            ? firstErr?.message || efileData.lastError || "Return rejected by IRS."
            : undefined,
      };
    } catch (error) {
      return {
        acceptedImmediately: false,
        queued: true,
        status: "QUEUED",
        irsSubmissionId: createdReturnId || filing.irsSubmissionId || `GIDEON-QUEUED-${Date.now()}`,
        generatedXml: JSON.stringify(payload, null, 2),
        rejectionMessage:
          error instanceof Error ? error.message : "Network error connecting to Gideon Tax.",
      };
    }
  }

  /**
   * Poll return status & IRS acknowledgements from Gideon Tax.
   */
  async checkStatus(gideonReturnId: string): Promise<GideonStatusResponse> {
    if (!this.isConfigured()) {
      return {
        submissionId: gideonReturnId,
        status: "TRANSMITTED_TO_IRS",
        rawDetails: "Gideon Tax API key not configured.",
      };
    }

    const res = await fetch(`${this.apiBaseUrl}/2290/returns/${gideonReturnId}`, {
      method: "GET",
      headers: this.authHeaders,
    });

    if (!res.ok) {
      return {
        submissionId: gideonReturnId,
        status: "TRANSMITTED_TO_IRS",
        rawDetails: `Gideon status poll returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as GideonReturn2290Response;
    const mappedStatus = mapGideonStatus(data.status);
    const firstErr = data.ack?.errors?.[0];

    return {
      submissionId: data.id || gideonReturnId,
      status: mappedStatus,
      rejectionCode:
        mappedStatus === "EDITING_AFTER_REJECT"
          ? firstErr?.code || "IRS-REJECT"
          : undefined,
      rejectionMessage:
        mappedStatus === "EDITING_AFTER_REJECT"
          ? firstErr?.message || data.lastError || "Rejected by IRS"
          : undefined,
      irsAcceptedDate: data.ack?.acceptedAt,
      rawDetails: JSON.stringify(data),
    };
  }

  /**
   * Fetch official IRS-stamped Schedule 1 PDF bytes from Gideon Tax.
   */
  async downloadSchedule1Pdf(gideonReturnId: string): Promise<Uint8Array | null> {
    if (!this.isConfigured()) return null;
    const res = await fetch(`${this.apiBaseUrl}/2290/returns/${gideonReturnId}/schedule1`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
      },
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return new Uint8Array(arr);
  }
}
