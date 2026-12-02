import {
  BusinessEntity,
  IMefTransmitter,
  MefTransmitResult,
  ReturnFiling,
} from "./types";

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
      .filter((l) => l.lineType !== "CREDIT")
      .map((l) => ({
        vin: l.vin.toUpperCase(),
        category: l.weightCategory,
        logging: Boolean(l.isLogging),
        ...(l.priorVin ? { previousVin: l.priorVin.toUpperCase() } : {}),
      }));

    const creditLines = filing.lines.filter((l) => l.lineType === "CREDIT");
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

    try {
      // 1. Prepare or update return in place if previously created on Gideon
      const isExistingUuid =
        Boolean(filing.irsSubmissionId) &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          filing.irsSubmissionId || "",
        );

      const prepareUrl = isExistingUuid
        ? `${this.apiBaseUrl}/2290/returns/${filing.irsSubmissionId}`
        : `${this.apiBaseUrl}/2290/returns`;

      const prepareRes = await fetch(prepareUrl, {
        method: isExistingUuid ? "PUT" : "POST",
        headers: this.authHeaders,
        body: JSON.stringify(payload),
      });

      const prepareData = (await prepareRes.json()) as GideonReturn2290Response & {
        error?: { code?: string; message?: string };
      };

      if (!prepareRes.ok || !prepareData.id) {
        return {
          acceptedImmediately: false,
          queued: false,
          status: "EDITING_AFTER_REJECT",
          irsSubmissionId: filing.irsSubmissionId || `GIDEON-ERR-${Date.now()}`,
          generatedXml: JSON.stringify(payload, null, 2),
          rejectionCode: prepareData.error?.code || `HTTP-${prepareRes.status}`,
          rejectionMessage:
            prepareData.error?.message || "Gideon Tax return validation failed.",
        };
      }

      // 2. Submit prepared return to IRS / IRS ATS
      const efileRes = await fetch(`${this.apiBaseUrl}/2290/returns/${prepareData.id}/efile`, {
        method: "POST",
        headers: this.authHeaders,
        body: JSON.stringify({}),
      });

      const efileData = (await efileRes.json()) as GideonReturn2290Response & {
        error?: { code?: string; message?: string };
      };

      if (!efileRes.ok) {
        return {
          acceptedImmediately: false,
          queued: false,
          status: "EDITING_AFTER_REJECT",
          irsSubmissionId: prepareData.id,
          generatedXml: JSON.stringify({ request: payload, response: efileData }, null, 2),
          rejectionCode: efileData.error?.code || `HTTP-${efileRes.status}`,
          rejectionMessage:
            efileData.error?.message || "Gideon Tax e-file submission failed.",
        };
      }

      const mappedStatus = mapGideonStatus(efileData.status);
      const firstErr = efileData.ack?.errors?.[0];

      return {
        acceptedImmediately: mappedStatus === "ACCEPTED",
        queued: mappedStatus === "QUEUED",
        status: mappedStatus,
        irsSubmissionId: efileData.id || prepareData.id,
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
        irsSubmissionId: filing.irsSubmissionId || `GIDEON-QUEUED-${Date.now()}`,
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
