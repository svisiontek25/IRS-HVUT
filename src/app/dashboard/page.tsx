"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CopyCheck,
  Edit,
  FileCode2,
  FileText,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { buildPdfHref, usePoc } from "@/components/PocProvider";
import { ReturnFiling } from "@/lib/adapters/types";
import { lookupRejection } from "@/lib/adapters/rejection-codes";
import { DecodedVinInfo, decodeVinsBatch } from "@/lib/hvut/vin-decoder";

type FilterTab = "ALL" | "SCHEDULE_1" | "IN_REVIEW" | "ACTION";

function formatFormType(formType: ReturnFiling["formType"], amendedReason?: string): string {
  switch (formType) {
    case "2290_ORIG":
      return "Form 2290";
    case "2290_AMEND":
      return amendedReason === "MILEAGE_EXCEEDED" ? "Amendment (Mileage)" : "Amendment";
    case "2290_VIN_CORR":
      return "VIN Correction";
    case "8849_SCH6":
      return "Form 8849";
    default:
      return formType;
  }
}

function formatStatusLabel(status: ReturnFiling["status"]): string {
  switch (status) {
    case "ACCEPTED":
      return "Schedule 1 Ready";
    case "EDITING_AFTER_REJECT":
      return "Rejected — Fix Free";
    case "TRANSMITTED_TO_IRS":
      return "In IRS MeF Review";
    case "QUEUED":
      return "Queued for MeF";
    case "PAID":
      return "Paid — Ready to Submit";
    default:
      return "Draft";
  }
}

function getProgressStage(status: ReturnFiling["status"]): number {
  switch (status) {
    case "ACCEPTED":
      return 4;
    case "TRANSMITTED_TO_IRS":
    case "QUEUED":
      return 3;
    case "PAID":
      return 2;
    default:
      return 1;
  }
}

function getAug31CountdownDays(): number {
  const now = new Date();
  const year = now.getMonth() > 7 ? now.getFullYear() + 1 : now.getFullYear();
  const target = new Date(year, 7, 31, 23, 59, 59);
  const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

function ShortcutArtwork({ kind }: { kind: "2290" | "VIN" | "AMEND" }) {
  if (kind === "2290") {
    return (
      <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="12" fill="#fef3c7" />
        <rect x="14" y="10" width="20" height="26" rx="3" fill="#ffffff" stroke="#18181b" strokeWidth="2" />
        <line x1="18" y1="17" x2="30" y2="17" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="18" y1="22" x2="28" y2="22" stroke="#a1a1aa" strokeWidth="2" strokeLinecap="round" />
        <line x1="18" y1="27" x2="25" y2="27" stroke="#a1a1aa" strokeWidth="2" strokeLinecap="round" />
        <circle cx="33" cy="33" r="7" fill="#10b981" />
        <path d="M30 33l2 2 4-4" stroke="#ffffff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "VIN") {
    return (
      <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="12" fill="#fff1f2" />
        <rect x="10" y="16" width="28" height="16" rx="4" fill="#ffffff" stroke="#e11d48" strokeWidth="2" />
        <text x="14" y="27" fontSize="8" fontWeight="bold" fill="#18181b" fontFamily="monospace">
          VIN
        </text>
        <circle cx="35" cy="14" r="6" fill="#18181b" />
        <path d="M32.5 14h5M35 11.5v5" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
      <rect x="4" y="4" width="40" height="40" rx="12" fill="#fef3c7" />
      <rect x="12" y="12" width="18" height="22" rx="3" fill="#ffffff" stroke="#b45309" strokeWidth="2" />
      <path d="M22 24l10-10 4 4-10 10-5 1 1-5z" fill="#d97706" stroke="#18181b" strokeWidth="1.5" />
    </svg>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const {
    users,
    businesses,
    vehicles,
    filings,
    activeUserId,
    activeBusinessId,
    setActiveBusinessId,
    loading,
    refresh,
  } = usePoc();

  const activeUser = users.find((u) => u.id === activeUserId);
  const visibleBusinesses = useMemo(() => {
    if (!activeUser) return [];
    if (activeUser.role === "ADMIN" || activeUser.role === "CPA") return businesses;
    return businesses.filter((b) => b.ownerUserId === activeUser.id);
  }, [activeUser, businesses]);

  useEffect(() => {
    if (!loading && activeUser && activeUser.role !== "ADMIN" && visibleBusinesses.length === 0) {
      router.replace("/businesses/new?onboarding=1");
    }
  }, [loading, activeUser, visibleBusinesses.length, router]);

  const activeBiz =
    visibleBusinesses.find((b) => b.id === activeBusinessId) || visibleBusinesses[0];

  const bizFilings = useMemo(
    () => (activeBiz ? filings.filter((f) => f.businessId === activeBiz.id) : []),
    [filings, activeBiz],
  );
  const bizVehicles = useMemo(
    () => (activeBiz ? vehicles.filter((v) => v.businessId === activeBiz.id) : []),
    [vehicles, activeBiz],
  );

  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [targetTaxYear, setTargetTaxYear] = useState<"2027-2028" | "2026-2027">("2027-2028");
  const [carryBusy, setCarryBusy] = useState(false);
  const [renewalDismissed, setRenewalDismissed] = useState(false);
  const [checkingStatusId, setCheckingStatusId] = useState<string | null>(null);
  const [xmlFiling, setXmlFiling] = useState<ReturnFiling | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [decodedVins, setDecodedVins] = useState<Record<string, DecodedVinInfo>>({});
  const [decodingVins, setDecodingVins] = useState(false);

  const daysUntilAug31 = useMemo(() => getAug31CountdownDays(), []);

  const kpis = useMemo(() => {
    const totalTaxSum = bizFilings.reduce((acc, f) => acc + Number(f.netTaxDue || 0), 0);
    const acceptedCount = bizFilings.filter((f) => f.status === "ACCEPTED").length;
    const reviewCount = bizFilings.filter(
      (f) => f.status === "TRANSMITTED_TO_IRS" || f.status === "QUEUED",
    ).length;
    const actionCount = bizFilings.filter(
      (f) =>
        f.status === "DRAFT" ||
        f.status === "VALIDATED" ||
        f.status === "PAID" ||
        f.status === "EDITING_AFTER_REJECT",
    ).length;
    return { totalTaxSum, acceptedCount, reviewCount, actionCount };
  }, [bizFilings]);

  const filteredFilings = useMemo(() => {
    if (filterTab === "SCHEDULE_1") {
      return bizFilings.filter((f) => f.status === "ACCEPTED");
    }
    if (filterTab === "IN_REVIEW") {
      return bizFilings.filter(
        (f) => f.status === "TRANSMITTED_TO_IRS" || f.status === "QUEUED",
      );
    }
    if (filterTab === "ACTION") {
      return bizFilings.filter(
        (f) =>
          f.status === "DRAFT" ||
          f.status === "VALIDATED" ||
          f.status === "PAID" ||
          f.status === "EDITING_AFTER_REJECT",
      );
    }
    return bizFilings;
  }, [bizFilings, filterTab]);

  async function handleSyncStatus(filingId: string) {
    setCheckingStatusId(filingId);
    setBanner(null);
    try {
      const res = await fetch(`/api/filings/${filingId}/sync-status`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        await refresh();
        setBanner(`IRS Status updated: ${data.status}`);
      } else {
        setBanner(data.error || "Could not check IRS status");
      }
    } catch {
      setBanner("Failed to connect to status check API");
    } finally {
      setCheckingStatusId(null);
    }
  }

  async function handleCarryForward(overrideYear?: "2027-2028" | "2026-2027") {
    if (!activeBiz) return;
    setCarryBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/businesses/${activeBiz.id}/carry-forward`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taxYear: overrideYear || targetTaxYear,
          business: activeBiz,
          vehicles: bizVehicles,
        }),
      });
      const data = await res.json();
      if (res.ok && data.filing) {
        await refresh();
        router.push(`/file/new?editFilingId=${data.filing.id}`);
      } else {
        setBanner(data.error || "Could not carry forward fleet.");
      }
    } finally {
      setCarryBusy(false);
    }
  }

  async function handleDecodeFleetVins() {
    if (bizVehicles.length === 0) return;
    setDecodingVins(true);
    try {
      const results = await decodeVinsBatch(bizVehicles.map((v) => v.vin));
      setDecodedVins((prev) => ({ ...prev, ...results }));
    } finally {
      setDecodingVins(false);
    }
  }

  if (!loading && activeUser && activeUser.role !== "ADMIN" && visibleBusinesses.length === 0) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white border border-zinc-200 rounded-2xl p-6 text-center shadow-sm space-y-2">
        <div className="text-sm font-semibold text-zinc-900">Redirecting to Add Business Info...</div>
        <p className="text-xs text-zinc-500">
          Please add your business entity before accessing your return dashboard.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Solid #18181b Executive Hero + Multi-Year Carry-Forward */}
      <section className="rounded-2xl bg-[#18181b] text-white shadow-md border border-zinc-800 overflow-hidden">
        <div className="p-6 sm:p-7 flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Form 2290 Tax Operations Workspace
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {activeBiz?.legalName || "Select Business Entity"}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-200">
              <span className="px-2.5 py-0.5 rounded-full bg-[#27272a] border border-zinc-700 font-mono">
                EIN: {activeBiz?.ein || "—"}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#27272a] border border-zinc-700 font-mono">
                Name Control: {activeBiz?.nameControl || "—"}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#27272a] border border-zinc-700">
                {bizVehicles.length} Fleet Vehicle{bizVehicles.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <Link
            href="/file/new"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold shadow-sm transition"
          >
            <span>New Form 2290 Return</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Entity Switcher & Multi-Year Carry-Forward Bar */}
        <div className="bg-[#27272a] border-t border-zinc-700 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Building2 className="w-3.5 h-3.5 text-amber-400" />
              Active Entity:
            </span>
            <select
              value={activeBiz?.id || ""}
              onChange={(e) => setActiveBusinessId(e.target.value)}
              className="rounded-xl border border-zinc-600 bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold min-w-[240px] focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {visibleBusinesses.length === 0 && <option value="">No businesses yet</option>}
              {visibleBusinesses.map((b) => (
                <option key={b.id} value={b.id} className="bg-zinc-900 text-white">
                  {b.legalName} ({b.ein})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeBiz && (
              <Link
                href={`/businesses/new?editBusinessId=${activeBiz.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#18181b] hover:bg-zinc-900 border border-zinc-600 text-xs font-semibold text-white transition"
              >
                <Edit className="w-3.5 h-3.5 text-amber-400" /> Edit Business
              </Link>
            )}

            <Link
              href="/businesses/new"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#18181b] hover:bg-zinc-900 border border-zinc-600 text-xs font-semibold text-white transition"
            >
              <PlusCircle className="w-3.5 h-3.5 text-amber-400" /> Add Business
            </Link>

            {activeBiz && bizVehicles.length > 0 && (
              <div className="inline-flex items-center gap-1.5">
                <select
                  aria-label="Target Tax Year"
                  value={targetTaxYear}
                  onChange={(e) => setTargetTaxYear(e.target.value as "2027-2028" | "2026-2027")}
                  className="rounded-xl border border-amber-400/40 bg-[#18181b] text-amber-200 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="2027-2028">TY 2027–2028</option>
                  <option value="2026-2027">TY 2026–2027</option>
                </select>
                <button
                  type="button"
                  disabled={carryBusy}
                  onClick={() => handleCarryForward()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-xs font-semibold text-white cursor-pointer disabled:opacity-50 transition"
                >
                  <CopyCheck className="w-3.5 h-3.5" />
                  {carryBusy ? "Copying..." : "Carry-Forward Fleet"}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Dismissible Annual Renewal Reminder Banner */}
      {!renewalDismissed && (
        <section className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#18181b] text-amber-400 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-zinc-900">
                  Annual Form 2290 Renewal Reminder — August 31 Statutory Deadline
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#18181b] text-amber-300 font-bold text-[11px]">
                  {daysUntilAug31} days remaining
                </span>
              </div>
              <p className="text-zinc-700">
                Vehicles operated in July must be filed by August 31. Roll over your saved fleet in one click.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeBiz && bizVehicles.length > 0 ? (
              <button
                type="button"
                disabled={carryBusy}
                onClick={() => handleCarryForward("2027-2028")}
                className="px-3.5 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition"
              >
                {carryBusy ? "Carrying Forward..." : "Carry-Forward to TY 2027–2028"}
              </button>
            ) : (
              <Link
                href="/file/new"
                className="px-3.5 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-bold transition"
              >
                Start TY 2027–2028 Return
              </Link>
            )}
            <button
              type="button"
              onClick={() => setRenewalDismissed(true)}
              aria-label="Dismiss reminder"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-amber-100 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {banner && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-zinc-900">
          {banner}
        </div>
      )}

      {/* Top-Accented KPI Summary Cards */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200 border-t-4 border-t-[#18181b] p-5 shadow-xs space-y-1">
          <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
            Total Returns
          </div>
          <div className="text-2xl font-bold text-zinc-900">{bizFilings.length}</div>
          <div className="text-xs text-zinc-500">
            Total HVUT: <strong className="text-zinc-800">${kpis.totalTaxSum.toFixed(2)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 border-t-4 border-t-emerald-500 p-5 shadow-xs space-y-1">
          <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
            Schedule 1 Ready
          </div>
          <div className="text-2xl font-bold text-emerald-700">{kpis.acceptedCount}</div>
          <div className="text-xs text-zinc-500">IRS Accepted &amp; Stamped</div>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 border-t-4 border-t-[#d97706] p-5 shadow-xs space-y-1">
          <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
            In IRS MeF Review
          </div>
          <div className="text-2xl font-bold text-[#b45309]">{kpis.reviewCount}</div>
          <div className="text-xs text-zinc-500">Transmitted or Queued</div>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 border-t-4 border-t-rose-500 p-5 shadow-xs space-y-1">
          <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
            Action Needed / Drafts
          </div>
          <div className="text-2xl font-bold text-rose-700">{kpis.actionCount}</div>
          <div className="text-xs text-zinc-500">Drafts, Paid, or Rejected</div>
        </div>
      </section>

      {/* Illustrated Quick-Filing Shortcut Cards */}
      <section className="grid md:grid-cols-3 gap-4">
        <Link
          href="/file/new?formType=2290_ORIG"
          className="bg-white rounded-2xl border border-zinc-200 hover:border-[#d97706] hover:shadow-md p-5 transition flex items-center gap-4 group"
        >
          <ShortcutArtwork kind="2290" />
          <div className="min-w-0">
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] transition">
              File Form 2290
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Report taxable or suspended heavy highway vehicles for 2026–2028.
            </p>
          </div>
        </Link>

        <Link
          href="/file/new?formType=2290_VIN_CORR"
          className="bg-white rounded-2xl border border-zinc-200 hover:border-rose-300 hover:shadow-md p-5 transition flex items-center gap-4 group"
        >
          <ShortcutArtwork kind="VIN" />
          <div className="min-w-0">
            <div className="font-bold text-sm text-zinc-900 group-hover:text-rose-700 transition">
              Free VIN Correction
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Correct a mistyped VIN on a previously accepted Schedule 1 at $0 fee.
            </p>
          </div>
        </Link>

        <Link
          href="/post-filing"
          className="bg-white rounded-2xl border border-zinc-200 hover:border-[#d97706] hover:shadow-md p-5 transition flex items-center gap-4 group"
        >
          <ShortcutArtwork kind="AMEND" />
          <div className="min-w-0">
            <div className="font-bold text-sm text-zinc-900 group-hover:text-[#b45309] transition">
              Amendments &amp; Form 8849
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Weight increases, mileage exceeded, or sold/destroyed refund claims.
            </p>
          </div>
        </Link>
      </section>

      {/* Filings Table & Status Visualization */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Return Summary &amp; IRS Status</h2>
            <p className="text-xs text-zinc-500">
              Modernized e-File submissions and Schedule 1 PDF downloads
            </p>
          </div>

          {/* Interactive Status Filter Pills */}
          <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-zinc-200 text-xs font-semibold">
            {(
              [
                ["ALL", `All (${bizFilings.length})`],
                ["SCHEDULE_1", `Schedule 1 (${kpis.acceptedCount})`],
                ["IN_REVIEW", `In Review (${kpis.reviewCount})`],
                ["ACTION", `Action (${kpis.actionCount})`],
              ] as [FilterTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterTab(key)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  filterTab === key
                    ? "bg-[#18181b] text-white shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-zinc-200 rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-zinc-200 text-zinc-600 font-semibold uppercase tracking-wide text-[11px]">
              <tr>
                <th className="px-4 py-3">Return ID</th>
                <th className="px-4 py-3">Form Type</th>
                <th className="px-4 py-3">Date &amp; Method</th>
                <th className="px-4 py-3">IRS Status &amp; Progress</th>
                <th className="px-4 py-3 text-right">Actions &amp; Documents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 bg-white">
              {filteredFilings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                    No returns match this filter for {activeBiz?.legalName || "this business"}.{" "}
                    <Link href="/file/new" className="text-[#b45309] font-bold hover:underline">
                      Start a New Form 2290 Return
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredFilings.map((f) => {
                  const rej = f.rejectionCode ? lookupRejection(f.rejectionCode) : undefined;
                  const dt = new Date(f.submittedAt || f.createdAt);
                  const mmddyyyy = `${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")}/${dt.getFullYear()}`;
                  const stage = getProgressStage(f.status);

                  return (
                    <tr key={f.id} className="hover:bg-stone-50/80 transition">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Link
                          href={`/file/new?editFilingId=${f.id}`}
                          className="font-bold text-zinc-900 hover:text-[#b45309] hover:underline font-mono"
                        >
                          {f.displayReturnId || f.id}
                        </Link>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          {f.lines.length} vehicle(s) · ${f.netTaxDue.toFixed(2)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-semibold text-zinc-800 whitespace-nowrap">
                        {formatFormType(f.formType, f.amendedReason)}
                        <div className="text-[11px] font-normal text-zinc-500">{f.taxYear}</div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-zinc-700 font-medium">{mmddyyyy}</div>
                        <span className="inline-flex items-center px-2 py-0.5 mt-1 rounded-full bg-stone-100 text-zinc-700 font-semibold text-[10px]">
                          {f.eFileMethod === false ? "Paper Filing" : "MeF e-file"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 min-w-[230px]">
                        <div className="flex items-center gap-2">
                          {f.status === "ACCEPTED" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {formatStatusLabel(f.status)}
                            </span>
                          ) : f.status === "EDITING_AFTER_REJECT" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px]">
                              <XCircle className="w-3.5 h-3.5" />
                              {formatStatusLabel(f.status)}
                            </span>
                          ) : f.status === "TRANSMITTED_TO_IRS" || f.status === "QUEUED" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#b45309] font-semibold text-[11px]">
                              <Clock className="w-3.5 h-3.5" />
                              {formatStatusLabel(f.status)}
                            </span>
                          ) : f.status === "PAID" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#b45309] font-semibold text-[11px]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {formatStatusLabel(f.status)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 border border-zinc-200 text-zinc-700 font-semibold text-[11px]">
                              <FileText className="w-3.5 h-3.5" />
                              {formatStatusLabel(f.status)}
                            </span>
                          )}

                          {(f.status === "TRANSMITTED_TO_IRS" || f.status === "QUEUED") && (
                            <button
                              type="button"
                              onClick={() => handleSyncStatus(f.id)}
                              disabled={checkingStatusId === f.id}
                              className="inline-flex items-center gap-1 text-[11px] text-[#b45309] hover:underline cursor-pointer font-semibold"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${checkingStatusId === f.id ? "animate-spin" : ""}`}
                              />
                              Sync
                            </button>
                          )}
                        </div>

                        {/* 4-Step IRS e-file Progress Bar */}
                        <div className="mt-2 flex items-center gap-1" title="Draft -> Paid -> IRS MeF -> Schedule 1">
                          {[1, 2, 3, 4].map((stepNum) => (
                            <div
                              key={stepNum}
                              className={`h-1.5 flex-1 rounded-full ${
                                f.status === "EDITING_AFTER_REJECT" && stepNum === 3
                                  ? "bg-rose-500"
                                  : stage >= stepNum
                                    ? f.status === "ACCEPTED"
                                      ? "bg-emerald-500"
                                      : "bg-[#d97706]"
                                    : "bg-zinc-200"
                              }`}
                            />
                          ))}
                        </div>

                        {f.status === "EDITING_AFTER_REJECT" && f.rejectionCode && (
                          <div className="text-[11px] text-rose-700 mt-1 max-w-[240px]">
                            <strong>{f.rejectionCode}:</strong> {rej?.title || f.rejectionMessage}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            href={
                              f.status === "ACCEPTED"
                                ? `/file/new?formType=2290_VIN_CORR`
                                : `/file/new?editFilingId=${f.id}`
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-zinc-800 font-semibold text-[11px] transition"
                          >
                            <Edit className="w-3 h-3 text-[#d97706]" />
                            {f.status === "ACCEPTED" ? "VIN Fix" : "Edit"}
                          </Link>

                          <a
                            href={buildPdfHref("form2290", f, activeBiz)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-zinc-800 font-semibold text-[11px] transition"
                          >
                            <FileText className="w-3 h-3 text-zinc-900" />
                            {f.formType === "8849_SCH6" ? "8849" : "2290"}
                          </a>

                          {f.formType !== "8849_SCH6" && f.status === "ACCEPTED" && (
                            <a
                              href={buildPdfHref("schedule1", f, activeBiz)}
                              target="_blank"
                              rel="noreferrer"
                              title="Download Schedule 1 PDF"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-semibold text-[11px] transition"
                            >
                              <FileText className="w-3 h-3" />
                              Sch. 1
                            </a>
                          )}

                          {f.formType !== "8849_SCH6" &&
                            f.status !== "ACCEPTED" &&
                            f.taxPayment?.method === "CHECK" && (
                              <a
                                href={buildPdfHref("voucher", f, activeBiz)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[#b45309] font-semibold text-[11px] transition"
                              >
                                2290-V
                              </a>
                            )}

                          {f.mefXml && (
                            <button
                              type="button"
                              onClick={() => setXmlFiling(f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-zinc-800 font-semibold text-[11px] cursor-pointer transition"
                            >
                              <FileCode2 className="w-3 h-3 text-[#d97706]" />
                              XML
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Saved Fleet Roster with NHTSA VIN Decoder */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-base font-bold text-zinc-900">
            <Truck className="w-5 h-5 text-[#d97706]" />
            <span>Saved Fleet Roster ({bizVehicles.length} Vehicles)</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {bizVehicles.length > 0 && (
              <button
                type="button"
                disabled={decodingVins}
                onClick={handleDecodeFleetVins}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#18181b] hover:bg-[#27272a] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
              >
                <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${decodingVins ? "animate-spin" : ""}`} />
                {decodingVins ? "Decoding VINs..." : "Decode Fleet VINs (NHTSA)"}
              </button>
            )}
            <Link href="/post-filing" className="text-xs text-[#b45309] hover:underline font-semibold">
              Amendments &amp; Form 8849 Refund Hub -&gt;
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto border border-zinc-200 rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-zinc-200 text-zinc-600 font-semibold uppercase tracking-wide text-[11px]">
              <tr>
                <th className="px-4 py-3">VIN</th>
                <th className="px-4 py-3">Year / Make / Model (NHTSA)</th>
                <th className="px-4 py-3">Unit #</th>
                <th className="px-4 py-3">Gross Weight Category</th>
                <th className="px-4 py-3">Special Flags</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {bizVehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-zinc-500">
                    No saved fleet vehicles yet. File an original Form 2290 return to populate your fleet roster.
                  </td>
                </tr>
              ) : (
                bizVehicles.map((v) => {
                  const decoded = decodedVins[v.vin.toUpperCase()];
                  const summary = decoded
                    ? [decoded.year, decoded.make, decoded.model].filter(Boolean).join(" ")
                    : "";
                  return (
                    <tr key={v.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-zinc-900">
                        <div>{v.vin}</div>
                        {v.originalVin && v.originalVin !== v.vin && (
                          <div className="text-[10px] font-normal text-zinc-500">
                            Orig: {v.originalVin}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {summary ? (
                          <span className="font-semibold text-zinc-900">{summary}</span>
                        ) : (
                          <span className="text-zinc-400">Click Decode Fleet VINs</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-600">{v.unitNumber || "—"}</td>
                      <td className="px-4 py-3 font-semibold text-zinc-800">
                        Category {v.defaultWeightCategory}
                      </td>
                      <td className="px-4 py-3 text-zinc-600">
                        {[v.isLogging ? "Logging" : null, v.isAgricultural ? "Agricultural" : null]
                          .filter(Boolean)
                          .join(", ") || "Standard"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                          {v.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MeF XML Inspector Modal */}
      {xmlFiling?.mefXml && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-zinc-200">
            <div className="bg-[#18181b] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                MeF XML — {xmlFiling.displayReturnId || xmlFiling.id} ({xmlFiling.irsSubmissionId})
              </h3>
              <button
                type="button"
                onClick={() => setXmlFiling(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono bg-zinc-950 text-amber-300 overflow-auto flex-1">
              {xmlFiling.mefXml}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
