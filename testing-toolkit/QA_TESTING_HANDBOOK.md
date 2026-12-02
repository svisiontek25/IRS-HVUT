# IRS-HVUT v1.1 — QA & Test Engineer Testing Toolkit Handbook

> **Purpose:** Complete, self-contained manual, automated, and API integration testing toolkit for QA Engineers.  
> **Application:** IRS-HVUT v1.1 (IRS Form 2290 Heavy Highway Vehicle Use Tax Platform)

---

## 1. Quick Start — Environment Setup

1. **Install dependencies (first time only):**
   ```powershell
   npm install
   ```
2. **Start the application locally:**
   ```powershell
   npm run dev
   ```
   *(If PowerShell blocks `npm`, use `npm.cmd run dev`.)*
3. **Open in browser:** `http://localhost:3000`
4. **Default Login Credentials (if seeded) or Register New:**
   * You can register any new account at `/register` and onboard a business at `/businesses/new?onboarding=1`.
   * Or sign in with an existing account (e.g., `sandeep@gmail.com` / `sandeep123` if present in `data/hvut-poc.db`).

---

## 2. Automated Testing (Run Every Build / Daily)

### A. Unit + State-Machine + XML + PDF Automated Suite (`17` test suites)
Runs all 552 IRS tax proration combinations, VIN/EIN/ABA validators, filing state machine (`AUTO_ACCEPT`, `MANUAL_REVIEW`, `AUTO_REJECT`, `GATEWAY_OUTAGE`), payment idempotency, XML escaping, `pdf-lib` PDF generation, and `GideonTaxAdapter` payload mapping in an isolated temp SQLite database:

```powershell
npm.cmd test
```
*(Or directly: `node testing-toolkit/run-all-tests.mjs`)*

### B. Live HTTP API Integration & Security Suite
Tests the live Next.js HTTP routes (`/api/bootstrap`, `/api/auth/register`, `/api/auth/login`, `/api/businesses`, `/api/filings`, `/api/filings/[id]/checkout-submit`, `/api/filings/[id]/form2290`, `/api/filings/[id]/schedule1`, `/api/filings/[id]/voucher`, `/api/simulator`, `/api/notifications/read`) against a running server on `http://localhost:3000` (or pass `--port=3009`):

```powershell
# Ensure the app is running (npm.cmd run dev), then in a second terminal:
node testing-toolkit/run-api-smoke.mjs
```

---

## 3. Manual Testing Workflow (69 Test Cases)

1. Open **[IRS_HVUT_Manual_Test_Cases.csv](file:///d:/IRS%20HVUT-1.1/IRS_HVUT_Manual_Test_Cases.csv)** in **Microsoft Excel** or **Google Sheets** (a copy is also kept in `testing-toolkit/IRS_HVUT_Manual_Test_Cases.csv`).
2. Execute test cases module by module (`TC-NAV-001` through `TC-ADM-003`):
   * **Modules 1–5:** Public Homepage, Registration, Login, Public Tax Calculator, User Guide.
   * **Modules 6–7:** Business Entity & Signing Authority, Dashboard, Carry-Forward Fleet, Sync IRS Status, MeF XML Inspector.
   * **Module 8:** All 7 Steps of the Form 2290 Wizard (Original, Amendment, VIN Correction, Bulk CSV Upload, Stream 2 IRS Payment, Stream 1 Pricing/Promos/Stripe Checkout, Jurat & 5-digit PIN).
   * **Modules 9–12:** Post-Filing Tracker, Watermarked Schedule 1 / Form 2290 / Form 2290-V PDFs, IRS Rejection & `$0` Resubmission, Sandbox Delivery Inbox, Admin Simulator.
3. For each test case, update:
   * `Status` $\rightarrow$ `Pass`, `Fail`, `Blocked`, or `Skipped`
   * `Actual Result` $\rightarrow$ What you observed
   * `Tested By`, `Test Date`, and `Defect / Bug ID` (if `Fail`)
4. Log any failed test cases in **`testing-toolkit/BUG_REPORT_TEMPLATE.csv`**.

---

## 4. Using the Built-In IRS MeF Simulator (`/admin`)

To test all IRS outcomes without needing live IRS credentials:
1. Navigate to **`/admin`**.
2. Switch **IRS MeF Gateway Behavior Mode** between:
   * `Auto-Accept` (`AUTO_ACCEPT`): Immediate `ACCEPTED` + Watermarked Schedule 1.
   * `Manual Review` (`MANUAL_REVIEW`): Pauses in `TRANSMITTED_TO_IRS` until Admin clicks Accept/Reject.
   * `Force Reject` (`AUTO_REJECT`): Rejects with selected IRS error code (e.g., `R0000-900-01`) to test `$0.00` resubmission.
   * `Gateway Outage (503)` (`GATEWAY_OUTAGE`): Queues filing as `QUEUED` to test recovery & `Sync IRS Status`.

---

## 5. Test Data Files Included (`testing-toolkit/test-data/`)

* `valid_fleet_5_vehicles.csv` — Ready-to-upload CSV for Wizard Step 3 Bulk Upload (5 valid trucks across Categories A, G, V, Logging, and Suspended W).
* `mixed_invalid_fleet.csv` — Mix of valid and invalid VINs to test Bulk Upload error detection.
* `TEST_DATA_CHEATSHEET.md` — Valid/invalid EINs, ABA routing numbers, Stripe test cards, promo codes, and rejection codes.

---

## 6. Daily QA Sign-Off Criteria (100% Completion Gate)

Testing is considered **100% complete** for local/staging sign-off when:
- [ ] `npm.cmd test` passes `17/17` automated unit & integration tests (`0` failures).
- [ ] `node testing-toolkit/run-api-smoke.mjs` passes all HTTP API & PDF endpoint checks (`0` failures).
- [ ] All **69** test cases in `IRS_HVUT_Manual_Test_Cases.csv` are executed (`0` `Not Run`, `0` critical/high `Fail`).
- [ ] Generated PDFs (`Form 2290`, `Schedule 1`, `Form 2290-V`) are visually inspected and reconcile to the penny with the Wizard Summary.
- [ ] All defects in `BUG_REPORT_TEMPLATE.csv` are triaged and resolved.
