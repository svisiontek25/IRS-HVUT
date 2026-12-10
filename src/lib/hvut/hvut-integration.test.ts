import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

// Isolate SQLite DB in a temp directory before importing db/filing-service
const TEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hvut-int-test-"));
process.env.HVUT_DATA_DIR = TEST_DATA_DIR;

import {
  saveFiling,
  upsertBusiness,
  createUser,
  updateSimulatorConfig,
  getFilingById,
  listAuditLogs,
  listNotifications,
  listVehicles,
  findVehicleByAnyVin,
  upsertVehicle,
} from "./db";
import {
  checkoutAndTransmitFiling,
  applyAdminSimulatedDecision,
  pdfGenerator,
} from "./filing-service";
import { computeServiceFeeQuote } from "../adapters/payment-simulator";
import { buildSimulatedMefXml } from "../adapters/mef-simulator";
import { GideonTaxAdapter } from "../adapters/gideon-tax-adapter";
import {
  hashPassword,
  maskTaxPayment,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "./security";
import { generateValidTestVin } from "./vin-validator";
import { calculateVehicleTax } from "./tax-engine";
import { BusinessEntity, ReturnFiling } from "../adapters/types";

const testUserId = "usr-test-1";
const testBizId = "biz-test-1";

function makeTestBusiness(overrides?: Partial<BusinessEntity>): BusinessEntity {
  return {
    id: testBizId,
    ownerUserId: testUserId,
    ein: "12-3456789",
    legalName: "Apex & Sons Trucking LLC",
    nameControl: "APEX",
    addressLine1: "100 Freight Way",
    city: "Dallas",
    state: "TX",
    zip: "75001",
    signingAuthorityName: "Jane Driver",
    signingAuthorityTitle: "Owner/President",
    phone: "555-010-2000",
    ...overrides,
  };
}

function makeTestFiling(
  id: string,
  vin: string,
  overrides?: Partial<ReturnFiling>,
): ReturnFiling {
  const tax = calculateVehicleTax("V", false, 7);
  return {
    id,
    businessId: testBizId,
    formType: "2290_ORIG",
    taxYear: "2026-2027",
    firstUsedMonth: 7,
    addressChange: false,
    finalReturn: false,
    status: "DRAFT",
    totalTaxDue: tax,
    totalCredits: 0,
    netTaxDue: tax,
    createdAt: new Date().toISOString(),
    lines: [
      {
        id: `line-${id}-1`,
        filingId: id,
        vin,
        unitNumber: "T-101",
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "TAXABLE",
        computedTax: tax,
      },
    ],
    taxPayment: {
      id: `pay-${id}`,
      filingId: id,
      method: "EFW",
      bankRoutingNumber: "021000021",
      bankAccountNumber: "987654321",
      accountType: "CHECKING",
    },
    ...overrides,
  };
}

test.before(() => {
  createUser({
    id: testUserId,
    email: "tester@apex.test",
    name: "Test Owner",
    role: "OWNER_OP",
    mfaEnabled: false,
    createdAt: new Date().toISOString(),
  });
  upsertBusiness(makeTestBusiness());
});

test.after(() => {
  try {
    fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  } catch {
    // Ignore Windows file-handle cleanup timing on temp dir
  }
});

test("Pricing & promo reconciliation across tiers, add-ons, unlimited plan, and free flows", () => {
  const single = computeServiceFeeQuote({ formType: "2290_ORIG", vehicleCount: 1 });
  assert.equal(single.baseAmount, 7.99);
  assert.equal(single.finalAmount, 7.99);

  const withAddOns = computeServiceFeeQuote({
    formType: "2290_ORIG",
    vehicleCount: 1,
    addOnFax: true,
    addOnSms: true,
    promoCode: "TRUCK10",
  });
  // $7.99 - 10% ($0.80) + $1 fax + $1 sms = $9.19
  assert.equal(withAddOns.faxFee, 1.0);
  assert.equal(withAddOns.smsFee, 1.0);
  assert.equal(withAddOns.discountAmount, 0.8);
  assert.equal(withAddOns.finalAmount, 9.19);

  const pocFree = computeServiceFeeQuote({
    formType: "2290_ORIG",
    vehicleCount: 5,
    promoCode: "POCFREE",
  });
  assert.equal(pocFree.finalAmount, 0);

  const fleet25 = computeServiceFeeQuote({
    formType: "2290_ORIG",
    vehicleCount: 1,
    promoCode: "FLEET25",
  });
  assert.equal(fleet25.finalAmount, 0); // Clamped >= 0

  const annual = computeServiceFeeQuote({
    formType: "2290_ORIG",
    vehicleCount: 10,
    packageType: "UNLIMITED_ANNUAL",
  });
  assert.equal(annual.baseAmount, 199.99);
  assert.equal(annual.finalAmount, 199.99);

  const activeAnnual = computeServiceFeeQuote({
    formType: "2290_ORIG",
    vehicleCount: 10,
    hasUnlimitedAnnualPlan: true,
    addOnSms: true,
  });
  assert.equal(activeAnnual.baseAmount, 0);
  assert.equal(activeAnnual.finalAmount, 1.0);

  const vinCorr = computeServiceFeeQuote({
    formType: "2290_VIN_CORR",
    vehicleCount: 1,
  });
  assert.equal(vinCorr.finalAmount, 0);
  assert.equal(vinCorr.isWaived, true);
});

test("State Machine: AUTO_ACCEPT end-to-end transitions DRAFT -> ACCEPTED, logs audit & notification, and blocks duplicate VIN", async () => {
  updateSimulatorConfig({ mode: "AUTO_ACCEPT", simulatedDelayMs: 0 });
  const vin = generateValidTestVin(202601);
  const filing = makeTestFiling("FIL-INT-001", vin);
  saveFiling(filing);

  const res = await checkoutAndTransmitFiling({
    filingId: filing.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: filing.taxPayment!,
  });

  assert.equal(res.filing.status, "ACCEPTED");
  assert.ok(res.filing.irsSubmissionId);
  assert.ok(res.filing.mefXml?.includes(`<VIN>${vin}</VIN>`));
  assert.equal(res.filing.serviceOrder?.paymentStatus, "PAID");

  const stored = getFilingById(filing.id);
  assert.equal(stored?.status, "ACCEPTED");

  // Vehicle roster synced
  assert.ok(listVehicles().some((v) => v.vin === vin && v.businessId === testBizId));

  // Audit & notification records created
  assert.ok(listAuditLogs().some((a) => a.entityId === filing.id && a.action === "MEF_TRANSMIT_ACCEPTED"));
  assert.ok(listNotifications().some((n) => n.filingId === filing.id));

  // Duplicate VIN in same tax year must be rejected by MeF simulator
  const dupFiling = makeTestFiling("FIL-INT-DUP", vin);
  saveFiling(dupFiling);
  const dupRes = await checkoutAndTransmitFiling({
    filingId: dupFiling.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: dupFiling.taxPayment!,
  });
  assert.equal(dupRes.filing.status, "EDITING_AFTER_REJECT");
});

test("State Machine: AUTO_REJECT -> Free ($0.00) Resubmission -> ACCEPTED", async () => {
  updateSimulatorConfig({ mode: "AUTO_REJECT", simulatedDelayMs: 0, forcedRejectCode: "R0000-900-01" });
  const vin = generateValidTestVin(202602);
  const filing = makeTestFiling("FIL-INT-REJ", vin);
  saveFiling(filing);

  const rejRes = await checkoutAndTransmitFiling({
    filingId: filing.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: filing.taxPayment!,
  });
  assert.equal(rejRes.filing.status, "EDITING_AFTER_REJECT");
  assert.equal(rejRes.filing.rejectionCode, "R0000-900-01");

  // Fix and resubmit under AUTO_ACCEPT -> fee must be waived ($0.00)
  updateSimulatorConfig({ mode: "AUTO_ACCEPT", simulatedDelayMs: 0 });
  const resubRes = await checkoutAndTransmitFiling({
    filingId: filing.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: filing.taxPayment!,
  });
  assert.equal(resubRes.filing.status, "ACCEPTED");
  assert.equal(resubRes.filing.serviceOrder?.finalAmount, 0);
  assert.equal(resubRes.filing.serviceOrder?.paymentStatus, "WAIVED_RESUBMIT");
});

test("State Machine: MANUAL_REVIEW + applyAdminSimulatedDecision and GATEWAY_OUTAGE queuing", async () => {
  // 1. MANUAL_REVIEW -> TRANSMITTED_TO_IRS -> Admin Accept
  updateSimulatorConfig({ mode: "MANUAL_REVIEW", simulatedDelayMs: 0 });
  const vin1 = generateValidTestVin(202603);
  const f1 = makeTestFiling("FIL-INT-MAN", vin1);
  saveFiling(f1);

  const r1 = await checkoutAndTransmitFiling({
    filingId: f1.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: f1.taxPayment!,
  });
  assert.equal(r1.filing.status, "TRANSMITTED_TO_IRS");

  const decided = applyAdminSimulatedDecision({
    filingId: f1.id,
    decision: "ACCEPT",
    actorName: "Admin Tester",
  });
  assert.equal(decided.status, "ACCEPTED");

  // 2. GATEWAY_OUTAGE -> QUEUED
  updateSimulatorConfig({ mode: "GATEWAY_OUTAGE", simulatedDelayMs: 0 });
  const vin2 = generateValidTestVin(202604);
  const f2 = makeTestFiling("FIL-INT-OUT", vin2);
  saveFiling(f2);

  const r2 = await checkoutAndTransmitFiling({
    filingId: f2.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: f2.taxPayment!,
  });
  assert.equal(r2.filing.status, "QUEUED");
});

test("Idempotency: alreadyPaid filing skips duplicate payment charge", async () => {
  updateSimulatorConfig({ mode: "AUTO_ACCEPT", simulatedDelayMs: 0 });
  const vin = generateValidTestVin(202605);
  const filing = makeTestFiling("FIL-INT-IDEM", vin, {
    status: "PAID",
    serviceOrder: {
      id: "ORD-FIXED-1",
      filingId: "FIL-INT-IDEM",
      packageType: "PER_VEHICLE",
      pricingTier: "Single Vehicle",
      baseAmount: 7.99,
      discountAmount: 0,
      finalAmount: 7.99,
      addOnFax: false,
      addOnSms: false,
      addOnEmail: false,
      paymentStatus: "PAID",
      paidAt: "2026-11-01T00:00:00.000Z",
    },
  });
  saveFiling(filing);

  const res = await checkoutAndTransmitFiling({
    filingId: filing.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: filing.taxPayment!,
  });

  assert.equal(res.filing.serviceOrder?.id, "ORD-FIXED-1");
  assert.equal(res.filing.status, "ACCEPTED");
});

test("XML Structure & Escaping: buildSimulatedMefXml escapes entities and reconciles totals", () => {
  const biz = makeTestBusiness({ legalName: "Bob's <Heavy> & Freight \"LLC\"" });
  const vin = generateValidTestVin(202606);
  const filing = makeTestFiling("FIL-XML-1", vin, {
    totalTaxDue: 550,
    totalCredits: 100,
    netTaxDue: 450,
  });

  const xml = buildSimulatedMefXml(
    filing,
    biz,
    { mode: "AUTO_ACCEPT", simulatedDelayMs: 0, forcedRejectCode: "F2290-001", efin: "990001", etin: "SIM01", softwareId: "HVUT2290-V11" },
    "99000120260000001",
  );

  assert.ok(xml.includes("Bob&apos;s &lt;Heavy&gt; &amp; Freight &quot;LLC&quot;"));
  assert.ok(xml.includes("<EIN>123456789</EIN>"));
  assert.ok(xml.includes("<BusinessNameControlTxt>APEX</BusinessNameControlTxt>"));
  assert.ok(xml.includes("<FirstUsedMonthCd>202607</FirstUsedMonthCd>"));
  assert.ok(xml.includes("<IRS2290 documentId=\"DOC-1\">"));
  assert.ok(xml.includes("<ComputedTaxAmt>550.00</ComputedTaxAmt>"));
});

test("PDF Generation & Reconciliation: Form 2290, Watermarked Schedule 1, and 2290-V Voucher are valid PDFs", async () => {
  const biz = makeTestBusiness();
  const vin1 = generateValidTestVin(202607);
  const vin2 = generateValidTestVin(202608);
  const filing = makeTestFiling("FIL-PDF-1", vin1, {
    status: "ACCEPTED",
    acceptedAt: new Date().toISOString(),
    irsSubmissionId: "99000120269999999",
    totalTaxDue: 550,
    totalCredits: 0,
    netTaxDue: 550,
    taxPayment: {
      id: "pay-pdf-1",
      filingId: "FIL-PDF-1",
      method: "CHECK",
    },
    lines: [
      {
        id: "l1",
        filingId: "FIL-PDF-1",
        vin: vin1,
        unitNumber: "T-1",
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "TAXABLE",
        computedTax: 550,
      },
      {
        id: "l2",
        filingId: "FIL-PDF-1",
        vin: vin2,
        unitNumber: "T-2",
        weightCategory: "W",
        isLogging: false,
        isAgricultural: false,
        lineType: "SUSPENDED",
        computedTax: 0,
      },
    ],
  });

  const formBytes = await pdfGenerator.generateForm2290Pdf(filing, biz);
  const sch1Bytes = await pdfGenerator.generateSchedule1Pdf(filing, biz);
  const voucherBytes = await pdfGenerator.generate2290VPdf(filing, biz);

  const formDoc = await PDFDocument.load(formBytes);
  const sch1Doc = await PDFDocument.load(sch1Bytes);
  const voucherDoc = await PDFDocument.load(voucherBytes);

  assert.ok(formBytes.length > 5000);
  assert.ok(sch1Bytes.length > 5000);
  assert.ok(voucherBytes.length > 5000);
  assert.equal(formDoc.getPageCount(), 7);
  assert.ok(sch1Doc.getPageCount() >= 1);
  assert.ok(voucherDoc.getPageCount() >= 1);

  // Form 8849 Schedule 6 Claim PDF
  const claimFiling = makeTestFiling("FIL-8849-1", vin1, {
    formType: "8849_SCH6",
    totalTaxDue: 0,
    totalCredits: 320.83,
    netTaxDue: 0,
    lines: [
      {
        id: "c1",
        filingId: "FIL-8849-1",
        vin: vin1,
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "CREDIT",
        dispositionReason: "SOLD",
        dispositionDate: "2026-11-15",
        computedTax: 320.83,
      },
    ],
  });
  const claimPdfBytes = await pdfGenerator.generateForm2290Pdf(claimFiling, biz);
  const claimDoc = await PDFDocument.load(claimPdfBytes);
  assert.ok(claimPdfBytes.length > 1000);
  assert.equal(claimDoc.getPageCount(), 1);
});

test("GideonTaxAdapter maps Return2290Input payload and environment URLs accurately", () => {
  const sandboxAdapter = new GideonTaxAdapter({ apiKey: "gt_test_sample123" });
  assert.equal(sandboxAdapter.isConfigured(), true);
  assert.equal(sandboxAdapter.apiBaseUrl, "https://development.gideontax.com/api/v1");

  const prodAdapter = new GideonTaxAdapter({ apiKey: "gt_live_sample123" });
  assert.equal(prodAdapter.apiBaseUrl, "https://www.gideontax.com/api/v1");

  const biz = makeTestBusiness();
  const vin = generateValidTestVin(202609);
  const filing = makeTestFiling("FIL-GID-1", vin, { firstUsedMonth: 1 }); // Jan 2027 in 2026-2027 period
  const payload = sandboxAdapter.buildPayload(filing, biz);

  assert.equal(payload.return.taxYear, "2026");
  assert.equal(payload.return.firstUsedMonth, "2027-01");
  assert.equal(payload.return.returnType, "firstTime");
  assert.equal(payload.return.paymentMethod, "efw");
  assert.equal(payload.authorization.signedFormRetained, true);
  assert.equal(payload.authorization.taxpayerPin, "12345");
});

test("VIN Correction: Rejected submission does not mutate active VIN; Accepted submission updates vehicle in-place and prevents duplicates", async () => {
  updateSimulatorConfig({ mode: "AUTO_ACCEPT", simulatedDelayMs: 0 });
  const origVin = generateValidTestVin(202650);
  const corrVin = generateValidTestVin(202651);
  const badCorrVin = "INVALIDVIN1234567";

  // 1. Create and accept original filing so vehicle exists in DB
  const origFiling = makeTestFiling("FIL-VC-ORIG", origVin);
  saveFiling(origFiling);
  const origRes = await checkoutAndTransmitFiling({
    filingId: origFiling.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: origFiling.taxPayment!,
  });
  assert.equal(origRes.filing.status, "ACCEPTED");

  const initialVehicles = listVehicles(testBizId).filter((v) => v.vin === origVin);
  assert.equal(initialVehicles.length, 1);
  const vehicleId = initialVehicles[0].id;

  // 2. Rejected VIN correction (invalid VIN) must NOT update active VIN
  const badCorrFiling = makeTestFiling("FIL-VC-BAD", badCorrVin, {
    formType: "2290_VIN_CORR",
    totalTaxDue: 0,
    netTaxDue: 0,
    lines: [
      {
        id: "l-vc-bad",
        filingId: "FIL-VC-BAD",
        vin: badCorrVin,
        priorVin: origVin,
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "VIN_CORRECTION",
        computedTax: 0,
      },
    ],
  });
  saveFiling(badCorrFiling);
  const badRes = await checkoutAndTransmitFiling({
    filingId: badCorrFiling.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: badCorrFiling.taxPayment!,
  });
  assert.equal(badRes.filing.status, "EDITING_AFTER_REJECT");
  assert.equal(listVehicles(testBizId).find((v) => v.id === vehicleId)?.vin, origVin);

  // 3. Rejected VIN correction (AUTO_REJECT) must NOT update active VIN
  updateSimulatorConfig({ mode: "AUTO_REJECT", forcedRejectCode: "F2290-001", simulatedDelayMs: 0 });
  const rejCorrFiling = makeTestFiling("FIL-VC-REJ", corrVin, {
    formType: "2290_VIN_CORR",
    totalTaxDue: 0,
    netTaxDue: 0,
    lines: [
      {
        id: "l-vc-rej",
        filingId: "FIL-VC-REJ",
        vin: corrVin,
        priorVin: origVin,
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "VIN_CORRECTION",
        computedTax: 0,
      },
    ],
  });
  saveFiling(rejCorrFiling);
  const rejRes = await checkoutAndTransmitFiling({
    filingId: rejCorrFiling.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: rejCorrFiling.taxPayment!,
  });
  assert.equal(rejRes.filing.status, "EDITING_AFTER_REJECT");
  assert.equal(listVehicles(testBizId).find((v) => v.id === vehicleId)?.vin, origVin);

  // 4. Accepted VIN correction updates the same vehicle record in-place and preserves originalVin
  updateSimulatorConfig({ mode: "AUTO_ACCEPT", simulatedDelayMs: 0 });
  const accCorrFiling = makeTestFiling("FIL-VC-ACC", corrVin, {
    formType: "2290_VIN_CORR",
    totalTaxDue: 0,
    netTaxDue: 0,
    lines: [
      {
        id: "l-vc-acc",
        filingId: "FIL-VC-ACC",
        vin: corrVin,
        priorVin: origVin,
        unitNumber: "UNIT-50",
        weightCategory: "V",
        isLogging: false,
        isAgricultural: false,
        lineType: "VIN_CORRECTION",
        computedTax: 0,
      },
    ],
  });
  saveFiling(accCorrFiling);
  const accRes = await checkoutAndTransmitFiling({
    filingId: accCorrFiling.id,
    actorRole: "OWNER_OP",
    actorName: "Test Owner",
    cardNumber: "4242424242424242",
    pinSignature: "12345",
    taxPayment: accCorrFiling.taxPayment!,
  });
  assert.equal(accRes.filing.status, "ACCEPTED");

  const matchingAfter = listVehicles(testBizId).filter(
    (v) => v.vin === corrVin || v.vin === origVin,
  );
  assert.equal(matchingAfter.length, 1);
  assert.equal(matchingAfter[0].id, vehicleId);
  assert.equal(matchingAfter[0].vin, corrVin);
  assert.equal(matchingAfter[0].originalVin, origVin);
  assert.equal(matchingAfter[0].vinHistory?.length, 1);
  assert.equal(matchingAfter[0].vinHistory?.[0].previousVin, origVin);
  assert.equal(matchingAfter[0].vinHistory?.[0].newVin, corrVin);

  // 5. Lookup by either original or corrected VIN resolves to the same corrected vehicle
  assert.equal(findVehicleByAnyVin(testBizId, origVin)?.vin, corrVin);
  assert.equal(findVehicleByAnyVin(testBizId, corrVin)?.id, vehicleId);

  // 6. Re-upserting with original VIN does NOT revert active VIN or create a duplicate
  upsertVehicle({
    id: `veh-${testBizId}-${origVin}-dup`,
    businessId: testBizId,
    vin: origVin,
    defaultWeightCategory: "V",
    isLogging: false,
    isAgricultural: false,
    status: "ACTIVE",
  });
  const afterReUpsert = listVehicles(testBizId).filter(
    (v) => v.vin === corrVin || v.vin === origVin,
  );
  assert.equal(afterReUpsert.length, 1);
  assert.equal(afterReUpsert[0].vin, corrVin);
});

test("Security: salted scrypt password hashing, HMAC session tokens, and EFW bank masking", () => {
  const hash = hashPassword("StrongPass!2026");
  assert.ok(hash.startsWith("scrypt:"));
  assert.equal(verifyPassword("StrongPass!2026", hash), true);
  assert.equal(verifyPassword("demo1234", hash), false);

  const token = signSessionToken("usr-123", "OWNER_OP");
  const verified = verifySessionToken(token);
  assert.deepEqual(verified, { userId: "usr-123", role: "OWNER_OP" });
  assert.equal(verifySessionToken(token + "tampered"), null);

  const masked = maskTaxPayment({
    id: "pay-mask-1",
    filingId: "FIL-1",
    method: "EFW",
    bankRoutingNumber: "122000496",
    bankAccountNumber: "9876543210",
    accountType: "CHECKING",
  });
  assert.equal(masked?.bankRoutingNumber, undefined);
  assert.equal(masked?.bankAccountNumber, undefined);
  assert.equal(masked?.bankRoutingLast4, "0496");
  assert.equal(masked?.bankAccountLast4, "3210");
});
