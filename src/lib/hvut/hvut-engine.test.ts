import test from "node:test";
import assert from "node:assert/strict";
import {
  WEIGHT_CATEGORIES,
  TAX_PERIOD_MONTHS,
  calculateSoldVehicleCredit,
  calculateVehicleTax,
  calculateWeightIncreaseTax,
  getRemainingMonths,
  getFilingDeadline,
  deriveNameControl,
} from "./tax-engine";
import {
  computeVinCheckDigit,
  validateVin,
  generateValidTestVin,
  validateEin,
  validateAbaRouting,
} from "./vin-validator";

test("WEIGHT_CATEGORIES defines all 23 IRS categories (A..W) accurately", () => {
  assert.equal(WEIGHT_CATEGORIES.length, 23);

  const catA = WEIGHT_CATEGORIES.find((c) => c.category === "A")!;
  assert.equal(catA.annualStandardTax, 100);
  assert.equal(catA.annualLoggingTax, 75);
  assert.equal(catA.minLbs, 55000);
  assert.equal(catA.maxLbs, 55000);

  const catB = WEIGHT_CATEGORIES.find((c) => c.category === "B")!;
  assert.equal(catB.annualStandardTax, 122);
  assert.equal(catB.annualLoggingTax, 91.5);

  const catU = WEIGHT_CATEGORIES.find((c) => c.category === "U")!;
  assert.equal(catU.annualStandardTax, 540);
  assert.equal(catU.annualLoggingTax, 405);

  const catV = WEIGHT_CATEGORIES.find((c) => c.category === "V")!;
  assert.equal(catV.annualStandardTax, 550);
  assert.equal(catV.annualLoggingTax, 412.5);
  assert.equal(catV.minLbs, 75001);
  assert.equal(catV.maxLbs, null);

  const catW = WEIGHT_CATEGORIES.find((c) => c.category === "W")!;
  assert.equal(catW.annualStandardTax, 0);
  assert.equal(catW.annualLoggingTax, 0);
});

test("Exhaustive 552-combination proration check (A..W x 12 months x Standard/Logging)", () => {
  let combinationsChecked = 0;

  for (const catInfo of WEIGHT_CATEGORIES) {
    for (const monthInfo of TAX_PERIOD_MONTHS) {
      for (const isLogging of [false, true]) {
        const actual = calculateVehicleTax(catInfo.category, isLogging, monthInfo.month);
        const expectedAnnual = isLogging ? catInfo.annualLoggingTax : catInfo.annualStandardTax;
        const expected =
          catInfo.category === "W"
            ? 0
            : Number(((expectedAnnual * monthInfo.remainingMonths) / 12).toFixed(2));

        assert.equal(
          actual,
          expected,
          `Mismatch for category=${catInfo.category}, logging=${isLogging}, month=${monthInfo.name}`,
        );
        combinationsChecked++;
      }
    }
  }

  assert.equal(combinationsChecked, 23 * 12 * 2);
});

test("IRS Form 2290 benchmark spot-checks (July, October, January, June)", () => {
  assert.equal(getRemainingMonths(7), 12);
  assert.equal(getRemainingMonths(10), 9);
  assert.equal(getRemainingMonths(1), 6);
  assert.equal(getRemainingMonths(6), 1);

  assert.equal(calculateVehicleTax("V", false, 7), 550.0);
  assert.equal(calculateVehicleTax("V", false, 10), 412.5);
  assert.equal(calculateVehicleTax("V", false, 1), 275.0);
  assert.equal(calculateVehicleTax("V", false, 6), 45.83);

  assert.equal(calculateVehicleTax("V", true, 7), 412.5);
  assert.equal(calculateVehicleTax("A", false, 7), 100.0);
  assert.equal(calculateVehicleTax("A", false, 1), 50.0);
  assert.equal(calculateVehicleTax("A", false, 6), 8.33);
  assert.equal(calculateVehicleTax("W", false, 7), 0);
});

test("Weight increase amendment calculates incremental difference and clamps >= 0", () => {
  // Category A ($75) -> Category V ($412.50) in October (9/12)
  const diff = calculateWeightIncreaseTax("A", "V", false, 10);
  assert.equal(diff, 337.5);

  // Category V -> Category A (downgrade) clamps to 0
  assert.equal(calculateWeightIncreaseTax("V", "A", false, 10), 0);

  // Same category returns 0
  assert.equal(calculateWeightIncreaseTax("M", "M", true, 7), 0);
});

test("Sold vehicle credit prorates remaining full months after dispositionDate", () => {
  // Cat V ($550) paid from July: sold in July -> 11/12 = $504.17
  assert.equal(calculateSoldVehicleCredit("V", false, "2026-07-15", 7), 504.17);
  // Sold in November -> Dec..June = 7/12 = $320.83
  assert.equal(calculateSoldVehicleCredit("V", false, "2026-11-20", 7), 320.83);
  // Sold in May -> June = 1/12 = $45.83
  assert.equal(calculateSoldVehicleCredit("V", false, "2027-05-10", 7), 45.83);
  // Sold in June -> 0 full months remaining = $0.00
  assert.equal(calculateSoldVehicleCredit("V", false, "2027-06-01", 7), 0);
  // Logging vehicle Cat V ($412.50) sold in November -> 7/12 = $240.63
  assert.equal(calculateSoldVehicleCredit("V", true, "2026-11-20", 7), 240.63);
  // Clamped by firstUsedMonth (if first used in May -> max 2 paid months; sold in Nov would clamp to 2)
  assert.equal(calculateSoldVehicleCredit("V", false, "2026-11-20", 5), 91.67);
  // Category W (suspended) -> $0.00
  assert.equal(calculateSoldVehicleCredit("W", false, "2026-11-20", 7), 0);
});

test("Statutory filing deadlines handle July, mid-year, and December year rollover", () => {
  assert.equal(getFilingDeadline("2026-2027", 7), "August 31, 2026");
  assert.equal(getFilingDeadline("2026-2027", 8), "September 30, 2026");
  assert.equal(getFilingDeadline("2026-2027", 10), "November 30, 2026");
  assert.equal(getFilingDeadline("2026-2027", 12), "January 31, 2027");
  assert.equal(getFilingDeadline("2026-2027", 1), "February 28, 2027");
  assert.equal(getFilingDeadline("2023-2024", 1), "February 29, 2024");
  assert.equal(getFilingDeadline("2026-2027", 6), "July 31, 2027");
});

test("deriveNameControl strips entity suffixes, punctuation, and pads short names", () => {
  assert.equal(deriveNameControl("SVISIONTEK LLC"), "SVIS");
  assert.equal(deriveNameControl("A.B. Trucking, Inc."), "ABTR");
  assert.equal(deriveNameControl("XY Corp"), "XYXX");
});

test("VIN validator enforces 17 chars, forbids I/O/Q, and validates ISO 3779 check digit", () => {
  for (let i = 0; i < 25; i++) {
    const vin = generateValidTestVin(100000 + i * 77);
    const res = validateVin(vin);
    assert.equal(res.valid, true, `Generated VIN ${vin} failed validation: ${res.errors.join(", ")}`);
  }

  assert.equal(validateVin("1FUJGLDR5CSBP889").valid, false); // 16 chars
  assert.equal(validateVin("1FUJGLDR5CSBP88912").valid, false); // 18 chars
  assert.equal(validateVin("1FUJGLDR5CSBPO891").valid, false); // contains O
  assert.equal(validateVin("1FUJGLDR5CSBPI891").valid, false); // contains I
  assert.equal(validateVin("1FUJGLDR5CSBPQ891").valid, false); // contains Q
  assert.equal(validateVin("1FUJGLDR5CSBP-891").valid, false); // non-alphanumeric

  // Valid VIN with altered 9th check digit
  const valid = generateValidTestVin(123456);
  const badCheckChar = valid[8] === "0" ? "1" : "0";
  const badVin = `${valid.slice(0, 8)}${badCheckChar}${valid.slice(9)}`;
  assert.equal(validateVin(badVin, false).valid, false);

  // Pre-1981 override allows check-digit mismatch with warning
  const overrideRes = validateVin(badVin, true);
  assert.equal(overrideRes.valid, true);
  assert.ok(overrideRes.checkDigitWarning);
  assert.ok(computeVinCheckDigit(valid) === valid[8]);
});

test("EIN validator formats 9 digits and rejects invalid prefixes/repeating digits", () => {
  const ok = validateEin("123456789");
  assert.equal(ok.valid, true);
  assert.equal(ok.formatted, "12-3456789");

  assert.equal(validateEin("12-345").valid, false);
  assert.equal(validateEin("11-1111111").valid, false);
  assert.equal(validateEin("00-1234567").valid, false);
  assert.equal(validateEin("66-1234567").valid, false);
});

test("ABA routing validator checks 9 digits and checksum", () => {
  assert.equal(validateAbaRouting("021000021").valid, true); // JPMorgan Chase
  assert.equal(validateAbaRouting("121000358").valid, true); // Bank of America
  assert.equal(validateAbaRouting("111000025").valid, true); // Federal Reserve

  assert.equal(validateAbaRouting("12345").valid, false);
  assert.equal(validateAbaRouting("123456789").valid, false);
});
