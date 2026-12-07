"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Home,
  ShieldCheck,
} from "lucide-react";

interface GuideSlide {
  pill: string;
  title: string;
  image: string;
  caption: string;
}

interface GuideCategory {
  id: string;
  label: string;
  targetHref: string;
  slides: GuideSlide[];
}

const GUIDE_CATEGORIES: GuideCategory[] = [
  {
    id: "2290-efile",
    label: "2290 e-file",
    targetHref: "/file/new?formType=2290_ORIG",
    slides: [
      {
        pill: "Register & Login",
        title: "Register Here — Account Creation",
        image: "/app-screens/hvut-02-register.png",
        caption: "Create your IRS-HVUT account with First Name, Last Name, Email, Phone Number, and Password.",
      },
      {
        pill: "Add Business",
        title: "Add Business Entity, Point of Contact & Signing Authority",
        image: "/app-screens/hvut-06-business-edit.png",
        caption: "Enter your Legal Business Name, Name Control, 9-digit EIN, Business Type, Signing Authority, and optional Third-Party Designee.",
      },
      {
        pill: "Get Started",
        title: "Step 1 — Get Started (8-Step Numbered Pill Stepper)",
        image: "/app-screens/hvut-08-wizard-step1-get-started.png",
        caption: "Select your Business, illustrated Tax Return Type (Form 2290 Tax, Amendment, VIN Correction, or 8849 Claim), Tax Year, and Month of First Use.",
      },
      {
        pill: "Tax Options",
        title: "Step 2 — Reporting Vehicles",
        image: "/app-screens/hvut-09-wizard-step2-reporting-vehicles.png",
        caption: "Choose from the illustrated vehicle category cards (Taxable, Suspended Cat W, Sold/Destroyed Credits, Low Mileage Credits, Prior Year Suspended).",
      },
      {
        pill: "Vehicle Info",
        title: "Step 3 — Vehicle Information & Fleet Manager",
        image: "/app-screens/hvut-10-wizard-step3-vehicle-info.png",
        caption: "Add vehicles one-by-one, import from your saved fleet roster, or bulk upload via CSV with automatic VIN check-digit & prior-correction matching.",
      },
      {
        pill: "IRS Options",
        title: "Step 4 — IRS Filing & Payment Options",
        image: "/app-screens/hvut-11-wizard-step4-irs-options.png",
        caption: "Select Electronic or Paper filing and your IRS tax payment method (EFW Direct Debit, EFTPS.gov, Credit/Debit Card, or Check / Money Order).",
      },
      {
        pill: "Pricing",
        title: "Step 5 — Pricing & Purchase Summary",
        image: "/app-screens/hvut-12-wizard-step5-pricing-summary.png",
        caption: "Choose a filing package (Standard, Large Fleet, Best Value), toggle FAX/SMS/Email alerts, apply promo codes, and review the Purchase Summary.",
      },
      {
        pill: "Checkout",
        title: "Step 6 — Payment Information & Live Virtual Card Preview",
        image: "/app-screens/hvut-13-wizard-step6-payment-checkout.png",
        caption: "Use Stripe Express Checkout or enter card details with the live Virtual Credit Card preview (Visa, MasterCard, Amex, Discover).",
      },
      {
        pill: "Form Summary",
        title: "Step 7 — Form Summary, Tax Audit & Submission",
        image: "/app-screens/hvut-14-wizard-step7-form-summary.png",
        caption: "Audit your Business, Payment, Vehicle, and IRS Tax Summary cards, preview Form 2290 PDF, authorize Jurat consent with 5-digit PIN, and transmit.",
      },
      {
        pill: "Schedule 1",
        title: "Step 8 & IRS Processing — Stamped Schedule 1 (SAMPLE / DEMO)",
        image: "/app-screens/hvut-15-post-filing.png",
        caption: "Track the 10-stage IRS MeF Processing timeline on /irs-processing and download your watermarked Schedule 1 PDF (SAMPLE / DEMO).",
      },
      {
        pill: "Dashboard",
        title: "Executive Dashboard, KPI Cards & Saved Fleet Roster",
        image: "/app-screens/hvut-07-dashboard.png",
        caption: "Switch entities in the navy hero bar, filter returns by status, inspect 4-step e-file progress bars, download PDFs/XML, and view your Fleet Roster.",
      },
    ],
  },
  {
    id: "exceed-mileage",
    label: "Exceed Mileage",
    targetHref: "/file/new?formType=2290_AMEND&amendReason=MILEAGE_EXCEEDED",
    slides: [
      {
        pill: "Exceed Mileage",
        title: "Form 2290 Amendment — Suspended Vehicle Exceeded Mileage Limit",
        image: "/app-screens/hvut-08-wizard-step1-get-started.png",
        caption: "Select 'Suspended Vehicle Exceeds Mileage Use Limit' in Step 2 and specify the month the 5,000-mile (7,500 agricultural) threshold was crossed.",
      },
    ],
  },
  {
    id: "gross-weight",
    label: "Increase Gross Weight",
    targetHref: "/file/new?formType=2290_AMEND&amendReason=WEIGHT_INCREASE",
    slides: [
      {
        pill: "Gross Weight",
        title: "Form 2290 Amendment — Increase in Taxable Gross Weight",
        image: "/app-screens/hvut-09-wizard-step2-reporting-vehicles.png",
        caption: "Report both Prior Weight Category and New Weight Category to pay only the incremental tax difference.",
      },
    ],
  },
  {
    id: "vin-correction",
    label: "VIN Correction",
    targetHref: "/file/new?formType=2290_VIN_CORR",
    slides: [
      {
        pill: "VIN Correction",
        title: "Free Form 2290 VIN Correction ($0 Service Fee)",
        image: "/app-screens/hvut-10-wizard-step3-vehicle-info.png",
        caption: "Select a previously filed vehicle, enter the Corrected 17-char VIN, and submit. Once IRS-accepted, your Fleet Roster updates in place while preserving original VIN history.",
      },
    ],
  },
  {
    id: "sold-credits",
    label: "2290 Sold Credits",
    targetHref: "/file/new?formType=8849_SCH6",
    slides: [
      {
        pill: "Sold / Destroyed Credits",
        title: "Claim HVUT Credit on Sold, Destroyed, or Stolen Vehicles",
        image: "/app-screens/hvut-11-wizard-step4-irs-options.png",
        caption: "Enter VIN, weight, disposition date, and prior tax paid to offset current tax or claim a Form 8849 Schedule 6 refund.",
      },
    ],
  },
  {
    id: "bulk-upload",
    label: "Bulk Upload / Import Vehicles",
    targetHref: "/file/new?formType=2290_ORIG",
    slides: [
      {
        pill: "Bulk CSV Upload",
        title: "Bulk Upload Fleet Vehicles via CSV Spreadsheet",
        image: "/app-screens/hvut-10-wizard-step3-vehicle-info.png",
        caption: "Download the IRS-HVUT CSV template, upload your fleet file, and review row-by-row VIN validation with automatic corrected-VIN recognition.",
      },
    ],
  },
];

export default function UserGuidePage() {
  const [catId, setCatId] = useState(GUIDE_CATEGORIES[0].id);
  const [slideIdx, setSlideIdx] = useState(0);

  const activeCategory = GUIDE_CATEGORIES.find((c) => c.id === catId) || GUIDE_CATEGORIES[0];
  const slide = activeCategory.slides[Math.min(slideIdx, activeCategory.slides.length - 1)];
  const total = activeCategory.slides.length;

  function chooseCategory(id: string) {
    setCatId(id);
    setSlideIdx(0);
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="text-[#0b1f3a] font-semibold hover:underline inline-flex items-center gap-1"
          >
            <Home className="w-3.5 h-3.5" /> Dashboard
          </Link>
          <span>/</span>
          <span className="text-slate-700 font-medium">2290 Visual User Guide</span>
        </div>
        <Link href={activeCategory.targetHref} className="text-emerald-700 font-bold hover:underline">
          Try {activeCategory.label} Now -&gt;
        </Link>
      </div>

      {/* Navy Gradient Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Interactive Walkthrough
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              IRS-HVUT 2290 Visual User Guide
            </h1>
          </div>
        </div>

        <Link
          href={activeCategory.targetHref}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition"
        >
          <span>Launch {activeCategory.label} in E-File Wizard</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Segmented Category Pills */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        {GUIDE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => chooseCategory(c.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer transition ${
              c.id === activeCategory.id
                ? "bg-white text-[#0b1f3a] shadow-xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Carousel Box */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">{slide.title}</h2>
            <p className="text-xs text-slate-600 mt-1">{slide.caption}</p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => setSlideIdx(0)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer transition"
            >
              <ChevronsLeft className="w-3.5 h-3.5" /> First
            </button>
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            <button
              type="button"
              disabled={slideIdx >= total - 1}
              onClick={() => setSlideIdx((i) => Math.min(total - 1, i + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer transition"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={slideIdx >= total - 1}
              onClick={() => setSlideIdx(total - 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer transition"
            >
              Last <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Step Pills */}
        <div className="flex flex-wrap gap-1.5">
          {activeCategory.slides.map((s, idx) => (
            <button
              key={s.pill}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer transition ${
                idx === slideIdx
                  ? "bg-[#0b1f3a] border-[#0b1f3a] text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {idx + 1}. {s.pill}
            </button>
          ))}
        </div>

        {/* Screenshot Viewport */}
        <div className="border border-slate-200 rounded-2xl bg-slate-50 p-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slide.image}
            alt={slide.title}
            className="mx-auto max-h-[640px] w-auto rounded-xl border border-slate-200 shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}
