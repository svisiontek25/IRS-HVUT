"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { usePoc } from "@/components/PocProvider";

const FAQ_ITEMS = [
  {
    q: "Who is required to file IRS Form 2290?",
    a: "Anyone who registers a heavy highway motor vehicle with a taxable gross weight of 55,000 pounds or more in their name (owner-operators, fleets, LLCs, corporations) must file Form 2290 and pay HVUT.",
  },
  {
    q: "How fast do I get my IRS watermarked Schedule 1?",
    a: "Once your Form 2290 return is transmitted and accepted by the IRS MeF gateway, your watermarked Schedule 1 PDF is generated immediately and available for download in your dashboard and delivery inbox.",
  },
  {
    q: "Are VIN corrections really free ($0)?",
    a: "Yes. Native IRS-HVUT filings receive $0.00 service-fee VIN corrections so you can fix a transposed or mistyped 17-character VIN on an accepted Schedule 1 without paying another filing fee.",
  },
  {
    q: "What if my truck runs 5,000 miles or less (7,500 miles agricultural)?",
    a: "You still report the VIN on Form 2290 as a Category W Suspended vehicle. Your HVUT tax is $0.00, and you still receive an IRS Schedule 1 for state DMV tag renewal.",
  },
  {
    q: "What IRS payment methods are supported?",
    a: "You can pay the IRS via Electronic Funds Withdrawal (EFW direct debit), EFTPS, Credit/Debit Card, or Check/Money Order with a generated Form 2290-V payment voucher.",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { users, businesses, isAuthenticated, activeUserId, loginUser, logoutUser } = usePoc();
  const activeUser = isAuthenticated ? users.find((u) => u.id === activeUserId) : undefined;
  const userBusinesses = activeUser
    ? activeUser.role === "ADMIN" || activeUser.role === "CPA"
      ? businesses
      : businesses.filter((b) => b.ownerUserId === activeUser.id)
    : [];
  const hasBusiness = userBusinesses.length > 0;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<"flow" | "scenarios" | "checklist">("flow");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const timer = setTimeout(() => setGuideOpen(true), 350);
    return () => clearTimeout(timer);
  }, []);

  async function handleQuickLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Invalid email or password.");
        return;
      }
      loginUser(data.user.id);
      const ownedBiz = businesses.some((b) => b.ownerUserId === data.user.id);
      router.push(ownedBiz ? "/dashboard" : "/businesses/new?onboarding=1");
    } finally {
      setSubmitting(false);
    }
  }

  function resolveProtectedHref(target: string): string {
    if (!isAuthenticated) return "/login";
    if (activeUser?.role !== "ADMIN" && !hasBusiness) {
      return "/businesses/new?onboarding=1";
    }
    return target;
  }

  return (
    <div className="space-y-8">
      {/* Solid Obsidian Charcoal Hero + Embedded Sign-In Split */}
      <section className="rounded-2xl bg-[#18181b] text-white p-6 sm:p-8 shadow-sm border border-zinc-800 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            IRS-HVUT · Form 2290 MeF Workspace (Rev. July 2026)
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
              File IRS Form 2290 Online &amp; Get Your Stamped Schedule 1 in Minutes
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
              Prepare your Heavy Highway Vehicle Use Tax return for free and pay only when you
              transmit — starting at <strong className="text-amber-300">$7.99</strong> per return.
            </p>
          </div>

          {/* 4-Point Checklist */}
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs text-zinc-200">
            {[
              "Instant IRS Watermarked Schedule 1 PDF",
              "Built-in NHTSA VIN Decoder & Bulk CSV",
              "Free ($0) Native VIN Corrections",
              "All IRS Payment Methods (EFW, EFTPS, Card, 2290-V)",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* Primary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={
                isAuthenticated
                  ? resolveProtectedHref("/file/new")
                  : "/register"
              }
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold inline-flex items-center gap-2 shadow-xs transition"
            >
              <span>{isAuthenticated ? (hasBusiness ? "Start Filing Free" : "Add Business Info") : "Start Filing Free"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/tax-calculator"
              className="px-5 py-2.5 rounded-xl bg-[#27272a] hover:bg-zinc-700 border border-zinc-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition"
            >
              <Calculator className="w-4 h-4 text-amber-400" />
              <span>HVUT Tax Calculator</span>
            </Link>
          </div>
        </div>

        {/* Right: Embedded Sign-In / Active Session Card */}
        <div className="lg:col-span-5 bg-white text-zinc-900 border border-zinc-200 rounded-2xl p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3">
            <h2 className="text-lg font-bold text-zinc-900">
              {isAuthenticated && activeUser ? `Signed In as ${activeUser.name}` : "Sign In to IRS-HVUT"}
            </h2>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-[#b45309] border border-amber-200">
              {isAuthenticated ? "Active Session" : "Taxpayer Portal"}
            </span>
          </div>

          {isAuthenticated && activeUser ? (
            <div className="space-y-3.5 text-xs">
              <div className="rounded-xl border border-zinc-200 bg-stone-50 p-3 text-zinc-800">
                Account: <strong>{activeUser.email}</strong>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {hasBusiness ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="bg-[#18181b] hover:bg-[#27272a] text-white font-semibold py-2.5 px-4 rounded-xl text-center shadow-xs transition"
                    >
                      Open Dashboard
                    </Link>
                    <Link
                      href="/file/new"
                      className="bg-[#d97706] hover:bg-[#b45309] text-white font-semibold py-2.5 px-4 rounded-xl text-center shadow-xs transition"
                    >
                      File Return
                    </Link>
                  </>
                ) : (
                  <Link
                    href="/businesses/new?onboarding=1"
                    className="col-span-2 bg-[#d97706] hover:bg-[#b45309] text-white font-semibold py-2.5 px-4 rounded-xl text-center shadow-xs transition"
                  >
                    Step 1: Add Business Info -&gt;
                  </Link>
                )}
              </div>
              <div className="pt-2 border-t border-zinc-200 flex items-center justify-between">
                <Link href="/businesses/new" className="text-[#b45309] hover:underline font-semibold">
                  + Add Business
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    router.push("/login");
                  }}
                  className="inline-flex items-center gap-1 text-rose-700 hover:underline font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleQuickLogin} className="space-y-3.5 text-sm">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-zinc-700">
                New here?{" "}
                <Link href="/register" className="text-[#b45309] font-bold hover:underline">
                  Create a Free Account
                </Link>{" "}
                or sign in below to start filing.
              </div>
              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                </div>
              )}
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-zinc-700">
                  Email <span className="text-rose-600">*</span>
                </span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-zinc-300 rounded-xl pl-9 pr-3 py-2 text-sm placeholder:text-zinc-400 focus:outline-none focus:border-[#d97706] focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </label>
              <label className="block space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-700">
                    Password <span className="text-rose-600">*</span>
                  </span>
                  <Link href="/forgot-password" className="text-[11px] font-semibold text-[#b45309] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white border border-zinc-300 rounded-xl pl-9 pr-10 py-2 text-sm placeholder:text-zinc-400 focus:outline-none focus:border-[#d97706] focus:ring-2 focus:ring-amber-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#d97706] hover:bg-[#b45309] text-white font-bold py-2.5 rounded-xl text-sm shadow-xs cursor-pointer transition disabled:opacity-60"
              >
                {submitting ? "Signing In..." : "Sign In"}
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 4-Metric Trust Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: "Schedule 1 Delivery", value: "In Minutes", sub: "Watermarked PDF ready" },
          { label: "Single-Truck Filing", value: "$7.99", sub: "Pay only on transmit" },
          { label: "Native VIN Corrections", value: "FREE ($0)", sub: "Unlimited typo fixes" },
          { label: "IRS Weight Classes", value: "Cat A – W", sub: "55,000+ lbs & Suspended" },
        ].map((metric) => (
          <div
            key={metric.label}
            className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              {metric.label}
            </span>
            <div className="text-xl font-extrabold text-zinc-900 mt-1">{metric.value}</div>
            <span className="text-xs text-zinc-500 mt-0.5">{metric.sub}</span>
          </div>
        ))}
      </section>

      {/* 3-Step How to E-File Form 2290 Online */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#b45309]">
              Simple 3-Step Workflow
            </span>
            <h2 className="text-lg font-bold text-zinc-900">How to E-File Form 2290 Online</h2>
          </div>
          <Link
            href="/user-guide"
            className="text-xs font-semibold text-[#b45309] hover:underline inline-flex items-center gap-1"
          >
            Open Interactive User Guide <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs">
          {[
            {
              step: "Step 01",
              title: "Add Business & EIN",
              desc: "Enter your legal entity name, 9-digit EIN, auto-derived IRS Name Control, and signing authority.",
            },
            {
              step: "Step 02",
              title: "Add Fleet & Decode VINs",
              desc: "Enter VINs manually, decode Year/Make/Model via NHTSA, upload CSV, or carry forward last year's fleet.",
            },
            {
              step: "Step 03",
              title: "Transmit & Get Schedule 1",
              desc: "Choose EFW, EFTPS, Card, or 2290-V check, sign with your 5-digit PIN, and download Schedule 1 PDF.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-zinc-200 bg-stone-50 p-4 space-y-2"
            >
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#18181b] text-amber-300 font-bold text-[11px]">
                {item.step}
              </span>
              <h3 className="text-sm font-bold text-zinc-900">{item.title}</h3>
              <p className="text-zinc-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Card Capabilities Grid */}
      <section className="space-y-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#b45309]">
            Built for Owner-Operators &amp; Fleets
          </span>
          <h2 className="text-lg font-bold text-zinc-900">Everything Included in IRS-HVUT</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {[
            {
              icon: Clock,
              title: "Instant Schedule 1",
              desc: "Download your IRS watermarked Schedule 1 PDF immediately upon acceptance for DMV registration.",
            },
            {
              icon: FileSpreadsheet,
              title: "NHTSA VIN Lookup & Bulk CSV",
              desc: "Validate 17-char ISO 3779 VINs, auto-decode Year/Make/Model via NHTSA, or import spreadsheets in seconds.",
            },
            {
              icon: ShieldCheck,
              title: "Free VIN Corrections",
              desc: "Fix a mistyped VIN on any native accepted Form 2290 return with $0.00 filing service fee.",
            },
            {
              icon: RefreshCw,
              title: "One-Click Fleet Carry-Forward",
              desc: "Roll over prior-year vehicles into TY 2027–2028 without retyping your entire fleet.",
            },
            {
              icon: CreditCard,
              title: "All IRS Payment Methods",
              desc: "Supports EFW bank debit, EFTPS, Credit/Debit Card, and Form 2290-V payment voucher.",
            },
            {
              icon: Sparkles,
              title: "Automatic HVUT & Line 5 Credits",
              desc: "Auto-prorates Categories A–V by First Used Month, handles Cat W Suspended, and deducts Line 5 credits.",
            },
          ].map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-[#b45309] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-zinc-900">{cap.title}</h3>
                <p className="text-zinc-600 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Direct Filing Workflow Cards */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="border-b border-zinc-200 pb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-zinc-900">Direct Filing Workflows</h2>
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
              isAuthenticated
                ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                : "text-[#b45309] bg-amber-50 border-amber-200"
            }`}
          >
            {isAuthenticated ? "Ready to File" : "Sign In Required"}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <Link
            href={resolveProtectedHref("/file/new?formType=2290_ORIG")}
            className="border border-zinc-200 hover:border-[#d97706] hover:bg-amber-50/40 p-4 rounded-2xl space-y-2 transition group"
          >
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#18181b] text-amber-400 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              Form 2290 Return
            </div>
            <p className="text-zinc-600 leading-relaxed">
              Report Taxable, Suspended, and Credit vehicles &amp; download IRS Schedule 1.
            </p>
          </Link>

          <Link
            href={resolveProtectedHref("/file/new?formType=2290_AMEND")}
            className="border border-zinc-200 hover:border-[#d97706] hover:bg-amber-50/40 p-4 rounded-2xl space-y-2 transition group"
          >
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-[#b45309] flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </span>
              2290 Amendment
            </div>
            <p className="text-zinc-600 leading-relaxed">
              Increase Taxable Gross Weight or report Suspended vehicles exceeding 5,000 miles.
            </p>
          </Link>

          <Link
            href={resolveProtectedHref("/file/new?formType=2290_VIN_CORR")}
            className="border border-zinc-200 hover:border-[#d97706] hover:bg-amber-50/40 p-4 rounded-2xl space-y-2 transition group"
          >
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              Free VIN Correction
            </div>
            <p className="text-zinc-600 leading-relaxed">
              Correct a typo in an accepted VIN ($0 service fee for native filings).
            </p>
          </Link>

          <Link
            href="/tax-calculator"
            className="border border-zinc-200 hover:border-[#d97706] hover:bg-amber-50/40 p-4 rounded-2xl space-y-2 transition group"
          >
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-stone-100 border border-zinc-200 text-zinc-900 flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </span>
              HVUT Calculator
            </div>
            <p className="text-zinc-600 leading-relaxed">
              Calculate prorated HVUT tax across Categories A–W and check your IRS deadline.
            </p>
          </Link>
        </div>
      </section>

      {/* Solid #18181b Pricing Strip */}
      <section className="rounded-2xl bg-[#18181b] text-white p-6 border border-zinc-800 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Transparent Per-Return Pricing
          </div>
          <h2 className="text-lg font-bold text-white">
            Starting at $7.99 Single Vehicle · Free VIN Corrections · No Upfront Commitment
          </h2>
          <p className="text-xs text-zinc-300">
            Prepare your return, decode VINs, and preview Form 2290 totals before paying anything.
          </p>
        </div>
        <Link
          href={isAuthenticated ? resolveProtectedHref("/file/new") : "/register"}
          className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 transition"
        >
          <span>Begin Form 2290</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Interactive FAQ Accordion */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-bold text-zinc-900">Frequently Asked Questions</h2>
        <div className="divide-y divide-zinc-200">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 text-left text-sm font-semibold text-zinc-900 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-[#d97706]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 text-xs text-zinc-600 leading-relaxed">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Slide-Up Interactive User Guide Popup */}
      <div
        className={`fixed bottom-4 inset-x-4 sm:left-auto sm:right-6 sm:max-w-2xl z-50 transition-transform duration-500 ease-out ${
          guideOpen ? "translate-y-0" : "translate-y-[120%] pointer-events-none"
        }`}
        aria-hidden={!guideOpen}
      >
        <div className="rounded-2xl bg-white border border-zinc-200 shadow-2xl overflow-hidden">
          {/* Solid #18181b Header + 3 Interactive Tabs */}
          <div className="bg-[#18181b] text-white px-5 py-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#27272a] border border-amber-400/30 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Quick Start Walkthrough
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    How to File IRS Form 2290 &amp; Get Schedule 1
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close User Guide"
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Tabs */}
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: "flow" as const, label: "3-Step Flow" },
                { id: "scenarios" as const, label: "Scenarios" },
                { id: "checklist" as const, label: "Checklist" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGuideTab(tab.id)}
                  className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition ${
                    guideTab === tab.id
                      ? "bg-amber-400 text-zinc-950"
                      : "bg-[#27272a] text-zinc-300 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="bg-stone-50 p-5 space-y-4">
            {guideTab === "flow" && (
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white rounded-xl border border-zinc-200 p-3.5 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold text-[#b45309] uppercase tracking-wide">
                    Step 1 • Setup
                  </div>
                  <div className="font-bold text-zinc-900">Add Business &amp; EIN</div>
                  <p className="text-zinc-600 leading-relaxed">
                    Enter legal name, 9-digit EIN, Name Control, and Signing Authority.
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-zinc-200 p-3.5 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold text-[#b45309] uppercase tracking-wide">
                    Step 2 • Fleet
                  </div>
                  <div className="font-bold text-zinc-900">Add, Import or CSV Upload</div>
                  <p className="text-zinc-600 leading-relaxed">
                    Taxable A–V, Low-Mileage Suspended Cat W, Prior-Year 8a/8b, or Credits.
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-zinc-200 p-3.5 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold text-[#b45309] uppercase tracking-wide">
                    Step 3 • E-File
                  </div>
                  <div className="font-bold text-zinc-900">Transmit &amp; Get Schedule 1</div>
                  <p className="text-zinc-600 leading-relaxed">
                    EFW, EFTPS, Card, or 2290-V Check, 5-digit PIN, and Schedule 1 PDF.
                  </p>
                </div>
              </div>
            )}

            {guideTab === "scenarios" && (
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  {
                    title: "Taxable Vehicles (Cat A–V)",
                    desc: "55,000+ lbs gross weight; prorated automatically by First Used Month.",
                  },
                  {
                    title: "Suspended (Cat W ≤5k/7.5k mi)",
                    desc: "$0 tax due; still receives IRS Schedule 1 for state registration.",
                  },
                  {
                    title: "Prior-Year Suspended (8a / 8b)",
                    desc: "Report mileage exceeded or transfer of suspended vehicle.",
                  },
                  {
                    title: "Free VIN Correction & 8849 Credits",
                    desc: "Fix mistyped VINs at $0 fee or claim Line 5 credits for sold/destroyed trucks.",
                  },
                ].map((s) => (
                  <div key={s.title} className="bg-white rounded-xl border border-zinc-200 p-3 space-y-1">
                    <div className="font-bold text-zinc-900">{s.title}</div>
                    <p className="text-zinc-600">{s.desc}</p>
                  </div>
                ))}
              </div>
            )}

            {guideTab === "checklist" && (
              <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-2 text-xs text-zinc-700">
                {[
                  "9-digit Employer Identification Number (EIN — SSNs are not accepted by IRS MeF)",
                  "17-character Vehicle Identification Number (VIN) & Taxable Gross Weight (Cat A–W)",
                  "First Used Month (FUM) in the tax period (July 1 – June 30)",
                  "IRS Payment details (EFW routing/account, EFTPS, Card, or Check / 2290-V)",
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="bg-white border-t border-zinc-200 px-5 py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-stone-50 text-xs font-semibold text-zinc-700 cursor-pointer transition"
            >
              Dismiss
            </button>
            <Link
              href="/user-guide"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-bold shadow-xs transition"
            >
              <span>Open Interactive Guide</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Floating Reopen Pill Button when dismissed */}
      {!guideOpen && (
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181b] hover:bg-[#27272a] text-white text-xs font-bold shadow-lg border border-amber-400/30 cursor-pointer transition"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
          </span>
          <BookOpen className="w-4 h-4 text-amber-400" />
          <span>2290 Quick Guide</span>
        </button>
      )}
    </div>
  );
}
