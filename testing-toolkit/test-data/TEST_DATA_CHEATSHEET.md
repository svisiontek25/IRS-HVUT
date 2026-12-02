# QA Test Data Cheatsheet (`IRS-HVUT v1.1`)

Use these verified test values when executing manual test cases in `IRS_HVUT_Manual_Test_Cases.csv`.

---

## 1. Vehicle Identification Numbers (VINs)

### Valid 17-Character ISO 3779 VINs
*(Generated with valid 9th check digit, no `I`, `O`, or `Q`)*
* `1FUJGLD50NL100000` (or click **"Generate Test VIN"** inside Wizard Step 3)
* Use the 5 pre-validated VINs in `testing-toolkit/test-data/valid_fleet_5_vehicles.csv` for Bulk Upload.

### Invalid VINs (Negative Testing)
| Test Case | Sample Input | Expected Validation Error |
| :--- | :--- | :--- |
| Too short (16 chars) | `1FUJGLD50NL10000` | VIN must be exactly 17 characters (found 16) |
| Too long (18 chars) | `1FUJGLD50NL1000001` | VIN must be exactly 17 characters (found 18) |
| Contains forbidden `O` | `1FUJGLD5ONL100000` | VIN cannot contain the letters I, O, or Q |
| Contains forbidden `I` | `1FUJGLD5INL100000` | VIN cannot contain the letters I, O, or Q |
| Contains forbidden `Q` | `1FUJGLD5QNL100000` | VIN cannot contain the letters I, O, or Q |
| Bad 9th check digit | Change 9th character of any valid VIN | ISO 3779 check digit mismatch at position 9 |

---

## 2. Employer Identification Numbers (EINs)

* **Valid EINs:** `12-3456789`, `45-6789012`, `98-7654321`
* **Invalid EINs:**
  * `12-345` (too short)
  * `11-1111111` (repeating digits rejected)
  * `00-1234567` (invalid prefix `00`)
  * `66-1234567` (invalid prefix `66`)

---

## 3. Bank ABA Routing Numbers (Stream 2 — EFW Direct Debit)

* **Valid 9-Digit Routing Numbers:**
  * `021000021` (JPMorgan Chase)
  * `121000358` (Bank of America)
  * `111000025` (Federal Reserve)
* **Invalid Routing Numbers:**
  * `123456789` (invalid ABA checksum)
  * `12345` (must be 9 digits)

---

## 4. Stripe Test Cards (Stream 1 — Platform Service Fee)

* **Approve Payment:** `4242 4242 4242 4242` | Any future Exp (`12/28`) | Any 3-digit CVC (`424`) | ZIP `75001`
* **Declined Card (Negative Test when Stripe keys active):** `4000 0000 0000 0002`

---

## 5. Promo / Discount Codes (Wizard Step 5)

| Code | Effect |
| :--- | :--- |
| `TRUCK10` | 10% off base service fee |
| `FLEET25` | $25.00 flat discount (clamped $\ge \$0.00$) |
| `POCFREE` | 100% off base service fee (`$0.00`) |

---

## 6. IRS Tax Benchmark Spot Checks (Wizard Step 3 & Tax Calculator)

| Weight Category | First Used Month | Logging? | Expected Tax |
| :--- | :--- | :--- | :--- |
| `A` (55,000 lbs) | July (`12/12`) | No | `$100.00` |
| `A` (55,000 lbs) | January (`6/12`) | No | `$50.00` |
| `V` (>75,000 lbs) | July (`12/12`) | No | `$550.00` |
| `V` (>75,000 lbs) | October (`9/12`) | No | `$412.50` |
| `V` (>75,000 lbs) | June (`1/12`) | No | `$45.83` |
| `V` (>75,000 lbs) | July (`12/12`) | **Yes (25% off)** | `$412.50` |
| `W` (Suspended) | Any | Any | `$0.00` |
