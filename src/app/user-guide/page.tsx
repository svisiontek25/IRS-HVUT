"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  FileText,
  Home,
  Lock,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";

type GuideStepKey =
  | "add-business"
  | "get-started"
  | "tax-options"
  | "vehicle-info"
  | "irs-options"
  | "pricing"
  | "checkout"
  | "form-summary"
  | "suspended-cat-w"
  | "line-8a-8b"
  | "vin-correction"
  | "weight-mileage"
  | "line5-8849";

interface GuideSlide {
  key: GuideStepKey;
  pill: string;
  title: string;
  caption: string;
  targetHref: string;
}

const GUIDE_SLIDES: GuideSlide[] = [
  {
    key: "add-business",
    pill: "Add Business",
    title: "Add Business Entity, Name Control & Signing Authority",
    caption:
      "Enter your Legal Business Name, 9-digit EIN, auto-derived 4-character IRS Name Control, Business Type, and Signing Authority.",
    targetHref: "/businesses/new",
  },
  {
    key: "get-started",
    pill: "Get Started",
    title: "Step 1 — Select Return Type, Tax Year & First Used Month",
    caption:
      "Choose Original Form 2290, Amendment, VIN Correction, or Form 8849, select TY 2027–2028 or TY 2026–2027, and pick the First Used Month.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "tax-options",
    pill: "Tax Options",
    title: "Step 2 — Reporting Vehicles & Category Selection",
    caption:
      "Select Taxable Vehicles (Cat A–V), Suspended Low-Mileage (Cat W), Prior-Year Suspended (8a/8b), or Credits.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "vehicle-info",
    pill: "Vehicle Info",
    title: "Step 3 — Fleet Manager, NHTSA VIN Decoder & Bulk CSV",
    caption:
      "Add vehicles individually, decode Year/Make/Model via NHTSA, import from your saved fleet roster, or upload a CSV spreadsheet.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "irs-options",
    pill: "IRS Options",
    title: "Step 4 — IRS e-File & Tax Payment Method",
    caption:
      "Choose Electronic Filing (MeF) and how you will pay the IRS: EFW Direct Debit, EFTPS, Credit/Debit Card, or Check / 2290-V Voucher.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "pricing",
    pill: "Pricing",
    title: "Step 5 — Filing Package & Optional Alerts",
    caption:
      "Review transparent per-return pricing (starting at $7.99), add optional SMS/Fax Schedule 1 alerts, or apply a promo code.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "checkout",
    pill: "Checkout",
    title: "Step 6 — Secure Checkout & Live Virtual Card Preview",
    caption:
      "Enter card details with a live virtual card preview or use express checkout. Free ($0) flows skip payment automatically.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "form-summary",
    pill: "Form Summary",
    title: "Step 7 — Audit Summary, 5-Digit PIN Jurat & Transmit",
    caption:
      "Verify business, vehicles, and net HVUT tax, sign with your 5-digit taxpayer PIN, and transmit to the IRS MeF gateway.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "suspended-cat-w",
    pill: "Suspended (Cat W)",
    title: "Scenario — Low-Mileage Suspended Vehicles (≤5,000 / 7,500 mi)",
    caption:
      "Trucks expected to travel 5,000 miles or less (7,500 agricultural) owe $0.00 HVUT but still receive a stamped Schedule 1.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "line-8a-8b",
    pill: "Line 8a / 8b",
    title: "Scenario — Prior-Year Suspended Vehicle Mileage or Transfer",
    caption:
      "Report a prior-year suspended vehicle that exceeded the mileage limit (8a) or was sold/transferred (8b) during the tax year.",
    targetHref: "/file/new?formType=2290_ORIG",
  },
  {
    key: "vin-correction",
    pill: "VIN Correction",
    title: "Scenario — Free ($0) Native VIN Correction",
    caption:
      "Correct a mistyped 17-character VIN on an accepted Form 2290 Schedule 1 with zero filing fee for native returns.",
    targetHref: "/file/new?formType=2290_VIN_CORR",
  },
  {
    key: "weight-mileage",
    pill: "Weight / Mileage",
    title: "Scenario — Form 2290 Amendment (Weight Increase / Mileage)",
    caption:
      "Amend an accepted return when a vehicle's taxable gross weight increases or a suspended truck crosses 5,000 miles.",
    targetHref: "/file/new?formType=2290_AMEND",
  },
  {
    key: "line5-8849",
    pill: "Line 5 & 8849",
    title: "Scenario — Line 5 Credits & Form 8849 Schedule 6 Refund",
    caption:
      "Claim prorated HVUT credits for sold, destroyed, stolen, or low-mileage vehicles directly on Line 5 or via Form 8849.",
    targetHref: "/post-filing",
  },
];

function StepScreenPreview({ stepKey }: { stepKey: GuideStepKey }) {
  // Interactive sandbox state
  const [bizName, setBizName] = useState("APEX FREIGHT LOGISTICS LLC");
  const [ein, setEin] = useState("84-1234567");
  const [taxYear, setTaxYear] = useState("2027-2028");
  const [fum, setFum] = useState("July");
  const [vehicleMode, setVehicleMode] = useState<"TAXABLE" | "SUSPENDED">("TAXABLE");
  const [vinInput, setVinInput] = useState("1XKYD49X8PJ123456");
  const [weightCat, setWeightCat] = useState<"A" | "V" | "W">("V");
  const [irsMethod, setIrsMethod] = useState<"EFW" | "EFTPS" | "CARD" | "CHECK">("EFW");
  const [packageTier, setPackageTier] = useState<"SINGLE" | "FLEET">("SINGLE");
  const [cardLast4, setCardLast4] = useState("4242");
  const [pin, setPin] = useState("12345");
  const [priorVin, setPriorVin] = useState("1XKYD49X8PJ123450");
  const [newVin, setNewVin] = useState("1XKYD49X8PJ123456");
  const [amendKind, setAmendKind] = useState<"WEIGHT" | "MILEAGE">("WEIGHT");
  const [creditAmount, setCreditAmount] = useState("366.67");

  const estimatedTax = weightCat === "W" ? 0 : weightCat === "A" ? 100 : 550;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
      {/* Browser Frame Chrome */}
      <div className="bg-[#18181b] px-4 py-2.5 flex items-center justify-between border-b border-zinc-800">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
        </div>
        <div className="px-3 py-0.5 rounded-md bg-[#27272a] border border-zinc-700 text-[11px] font-mono text-zinc-300">
          irs-hvut.app / interactive-sandbox / {stepKey}
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
          Live Sandbox
        </span>
      </div>

      {/* Interactive Step Body */}
      <div className="p-5 bg-stone-50 text-xs space-y-4">
        {stepKey === "add-business" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Business Entity Profile</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Legal Business Name</span>
                <input
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value.toUpperCase())}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 bg-white font-semibold"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">9-Digit EIN</span>
                <input
                  value={ein}
                  onChange={(e) => setEin(e.target.value)}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 bg-white font-mono"
                />
              </label>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[#b45309] font-semibold">
              Derived IRS Name Control:{" "}
              <span className="font-mono font-bold">
                {bizName.replace(/[^A-Z0-9]/g, "").slice(0, 4).padEnd(4, "X")}
              </span>
            </div>
          </div>
        )}

        {stepKey === "get-started" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Tax Period &amp; First Used Month</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Tax Year</span>
                <select
                  value={taxYear}
                  onChange={(e) => setTaxYear(e.target.value)}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 bg-white"
                >
                  <option value="2027-2028">2027-2028 (Jul 2027 – Jun 2028)</option>
                  <option value="2026-2027">2026-2027 (Jul 2026 – Jun 2027)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">First Used Month</span>
                <select
                  value={fum}
                  onChange={(e) => setFum(e.target.value)}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 bg-white"
                >
                  <option value="July">July (12 months)</option>
                  <option value="October">October (9 months)</option>
                  <option value="January">January (6 months)</option>
                </select>
              </label>
            </div>
            <div className="text-zinc-600">
              Filing for <strong>{taxYear}</strong> with First Used Month <strong>{fum}</strong>.
            </div>
          </div>
        )}

        {stepKey === "tax-options" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Select Vehicle Reporting Section</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {(["TAXABLE", "SUSPENDED"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setVehicleMode(m)}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                    vehicleMode === m
                      ? "bg-[#18181b] text-white border-[#18181b]"
                      : "bg-stone-50 text-zinc-800 border-zinc-200"
                  }`}
                >
                  <div className="font-bold">
                    {m === "TAXABLE" ? "Taxable Vehicles (Cat A–V)" : "Suspended (Cat W ≤5k mi)"}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${vehicleMode === m ? "text-amber-300" : "text-zinc-500"}`}>
                    {m === "TAXABLE" ? "$100 – $550 annual HVUT" : "$0.00 HVUT tax due"}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {stepKey === "vehicle-info" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Add Vehicle &amp; Weight Category</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">17-Char VIN</span>
                <input
                  maxLength={17}
                  value={vinInput}
                  onChange={(e) => setVinInput(e.target.value.toUpperCase())}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono uppercase bg-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Weight Category</span>
                <select
                  value={weightCat}
                  onChange={(e) => setWeightCat(e.target.value as "A" | "V" | "W")}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 bg-white"
                >
                  <option value="A">Category A (55,000 lbs — $100)</option>
                  <option value="V">Category V (75,000+ lbs — $550)</option>
                  <option value="W">Category W (Suspended — $0)</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-800 font-semibold flex items-center justify-between">
              <span>VIN Length: {vinInput.length}/17</span>
              <span>Estimated HVUT: ${estimatedTax.toFixed(2)}</span>
            </div>
          </div>
        )}

        {stepKey === "irs-options" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">IRS Payment Method</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(["EFW", "EFTPS", "CARD", "CHECK"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setIrsMethod(m)}
                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                    irsMethod === m
                      ? "bg-[#18181b] text-amber-300 border-[#18181b]"
                      : "bg-stone-50 text-zinc-700 border-zinc-200"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <p className="text-zinc-600">
              Selected: <strong>{irsMethod}</strong>{" "}
              {irsMethod === "CHECK" && "— generates Form 2290-V Payment Voucher PDF."}
              {irsMethod === "EFW" && "— direct bank debit upon IRS acceptance."}
            </p>
          </div>
        )}

        {stepKey === "pricing" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Filing Service Package</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPackageTier("SINGLE")}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  packageTier === "SINGLE"
                    ? "border-[#d97706] bg-amber-50"
                    : "border-zinc-200 bg-stone-50"
                }`}
              >
                <div className="font-bold text-zinc-900">Single Vehicle — $7.99</div>
                <div className="text-zinc-600">Includes instant Schedule 1 &amp; Free VIN fixes</div>
              </button>
              <button
                type="button"
                onClick={() => setPackageTier("FLEET")}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  packageTier === "FLEET"
                    ? "border-[#d97706] bg-amber-50"
                    : "border-zinc-200 bg-stone-50"
                }`}
              >
                <div className="font-bold text-zinc-900">Fleet Bundle — $29.99</div>
                <div className="text-zinc-600">Up to 25 vehicles + CSV bulk upload</div>
              </button>
            </div>
          </div>
        )}

        {stepKey === "checkout" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 grid sm:grid-cols-2 gap-4 items-center">
            <div className="space-y-2">
              <div className="font-bold text-sm text-zinc-900">Card Last 4 Digits</div>
              <input
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ""))}
                className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono bg-white"
              />
            </div>
            <div className="rounded-2xl bg-[#18181b] text-white p-4 space-y-3 border border-zinc-700">
              <div className="flex items-center justify-between text-[11px] text-amber-300 font-bold">
                <span>VIRTUAL CARD PREVIEW</span>
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="font-mono text-sm tracking-widest">
                •••• •••• •••• {cardLast4.padEnd(4, "•")}
              </div>
              <div className="text-[11px] text-zinc-300">{bizName}</div>
            </div>
          </div>
        )}

        {stepKey === "form-summary" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Jurat Signature &amp; 5-Digit PIN</div>
            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Taxpayer 5-Digit PIN</span>
                <input
                  maxLength={5}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono bg-white"
                />
              </label>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-800 font-semibold flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {pin.length === 5 ? "Ready to transmit to IRS MeF" : "Enter 5 digits to sign"}
                </span>
              </div>
            </div>
          </div>
        )}

        {stepKey === "suspended-cat-w" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-zinc-900">
              <Truck className="w-4 h-4 text-[#d97706]" />
              Category W — Suspended Vehicle ($0.00 Tax Due)
            </div>
            <p className="text-zinc-600">
              Vehicles driven 5,000 miles or less (7,500 miles for agricultural vehicles) during the
              tax period are exempt from HVUT tax while still receiving an IRS Schedule 1.
            </p>
          </div>
        )}

        {stepKey === "line-8a-8b" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-2">
            <div className="font-bold text-sm text-zinc-900">Prior-Year Suspended Reporting (Line 8a / 8b)</div>
            <div className="grid sm:grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200">
                <div className="font-bold text-zinc-900">Line 8a — Mileage Exceeded</div>
                <div className="text-zinc-600">Prior suspended truck crossed 5,000 miles.</div>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200">
                <div className="font-bold text-zinc-900">Line 8b — Sold / Transferred</div>
                <div className="text-zinc-600">Transfer of suspended vehicle ownership.</div>
              </div>
            </div>
          </div>
        )}

        {stepKey === "vin-correction" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-zinc-900">Free VIN Correction ($0.00 Fee)</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                $0.00
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Previous Incorrect VIN</span>
                <input
                  value={priorVin}
                  onChange={(e) => setPriorVin(e.target.value.toUpperCase())}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono bg-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-700">Corrected VIN</span>
                <input
                  value={newVin}
                  onChange={(e) => setNewVin(e.target.value.toUpperCase())}
                  className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono bg-white"
                />
              </label>
            </div>
          </div>
        )}

        {stepKey === "weight-mileage" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Form 2290 Amendment Type</div>
            <div className="flex gap-2">
              {(["WEIGHT", "MILEAGE"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAmendKind(k)}
                  className={`px-3.5 py-2 rounded-xl border font-bold cursor-pointer ${
                    amendKind === k
                      ? "bg-[#18181b] text-amber-300 border-[#18181b]"
                      : "bg-stone-50 text-zinc-700 border-zinc-200"
                  }`}
                >
                  {k === "WEIGHT" ? "Taxable Gross Weight Increase" : "Mileage Limit Exceeded"}
                </button>
              ))}
            </div>
            <div className="text-zinc-600">
              {amendKind === "WEIGHT"
                ? "Automatically calculates only the incremental tax difference between old and new categories."
                : "Converts a Category W suspended vehicle to taxable status starting from the month exceeded."}
            </div>
          </div>
        )}

        {stepKey === "line5-8849" && (
          <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
            <div className="font-bold text-sm text-zinc-900">Line 5 Credit / Form 8849 Schedule 6</div>
            <label className="block space-y-1 max-w-xs">
              <span className="font-semibold text-zinc-700">Prorated Credit Claim ($)</span>
              <input
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                className="w-full border border-zinc-300 rounded-xl px-3 py-2 font-mono bg-white"
              />
            </label>
            <div className="flex items-center gap-2 text-emerald-700 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Deducts directly from Form 2290 Line 5 or generates Form 8849 Schedule 6.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function UserGuidePage() {
  const [slideIdx, setSlideIdx] = useState(0);
  const currentSlide = GUIDE_SLIDES[slideIdx];
  const totalSlides = GUIDE_SLIDES.length;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <div className="flex items-center gap-2">
          <Link href="/" className="text-zinc-900 font-semibold hover:underline inline-flex items-center gap-1">
            <Home className="w-3.5 h-3.5" /> Home
          </Link>
          <span>/</span>
          <span className="text-zinc-700 font-medium">Interactive User Guide</span>
        </div>
        <Link
          href={currentSlide.targetHref}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white font-semibold shadow-xs transition"
        >
          <span>Try This Step Live</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Solid #18181b Header Banner */}
      <div className="rounded-2xl bg-[#18181b] text-white p-6 shadow-md border border-zinc-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#27272a] border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              IRS-HVUT Interactive Sandbox Walkthrough
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Form 2290 E-Filing &amp; Schedule 1 User Guide
            </h1>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#27272a] border border-zinc-700 text-xs font-semibold text-amber-300">
          <Sparkles className="w-3.5 h-3.5" />
          Step {slideIdx + 1} of {totalSlides}
        </div>
      </div>

      {/* Clickable Stepper Pills */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {GUIDE_SLIDES.map((s, idx) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition border ${
                idx === slideIdx
                  ? "bg-[#18181b] border-[#18181b] text-amber-300 shadow-xs"
                  : "bg-stone-50 border-zinc-200 text-zinc-700 hover:border-[#d97706]"
              }`}
            >
              {idx + 1}. {s.pill}
            </button>
          ))}
        </div>

        {/* Title & Caption */}
        <div className="border-t border-zinc-200 pt-4 space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#d97706]" />
            <h2 className="text-base font-bold text-zinc-900">{currentSlide.title}</h2>
          </div>
          <p className="text-xs text-zinc-600 leading-relaxed">{currentSlide.caption}</p>
        </div>

        {/* Interactive Browser-Frame Mockup */}
        <StepScreenPreview stepKey={currentSlide.key} />

        {/* Navigation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSlideIdx(0)}
              disabled={slideIdx === 0}
              className="p-2 rounded-xl border border-zinc-300 bg-white hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              aria-label="First step"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              disabled={slideIdx === 0}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-stone-50 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}
              disabled={slideIdx === totalSlides - 1}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#18181b] hover:bg-[#27272a] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx(totalSlides - 1)}
              disabled={slideIdx === totalSlides - 1}
              className="p-2 rounded-xl border border-zinc-300 bg-white hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              aria-label="Last step"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          <Link
            href={currentSlide.targetHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-bold shadow-xs transition"
          >
            <span>Open Live Wizard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
