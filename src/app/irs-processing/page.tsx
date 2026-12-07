"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Home,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { buildPdfHref, usePoc } from "@/components/PocProvider";

type ProcessingTab = "TIMELINE" | "ACKNOWLEDGMENT" | "PAYMENTS" | "SCHEDULE1";

const MEF_STAGES = [
  "Return Prepared & Validated",
  "Taxpayer Jurat & 5-Digit PIN Signed",
  "MeF XML Schema & Business Rules Checked",
  "Transmitted to IRS Modernized e-File Gateway",
  "IRS Receipt & Submission ID Assigned",
  "EIN & Name Control Matched",
  "VIN Check-Digit & Duplicate Screening",
  "Tax Computation & Proration Verified",
  "IRS Acknowledgment Generated",
  "Watermarked Schedule 1 Issued",
];

export default function IrsProcessingPage() {
  const { filings, businesses, activeBusinessId, refresh } = usePoc();
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<ProcessingTab>("TIMELINE");
  const [syncing, setSyncing] = useState(false);

  const bizFilings = useMemo(
    () =>
      activeBusinessId
        ? filings.filter((f) => f.businessId === activeBusinessId)
        : filings,
    [filings, activeBusinessId],
  );

  const activeFiling =
    bizFilings.find((f) => f.id === selectedId) || bizFilings[0];
  const activeBiz = businesses.find((b) => b.id === activeFiling?.businessId);

  const completedStages = useMemo(() => {
    if (!activeFiling) return 0;
    if (activeFiling.status === "ACCEPTED") return 10;
    if (activeFiling.status === "EDITING_AFTER_REJECT") return 6;
    if (activeFiling.status === "TRANSMITTED_TO_IRS" || activeFiling.status === "QUEUED") return 5;
    if (activeFiling.status === "PAID") return 2;
    return 1;
  }, [activeFiling]);

  async function handleSync() {
    if (!activeFiling) return;
    setSyncing(true);
    try {
      await fetch(`/api/filings/${activeFiling.id}/sync-status`, { method: "POST" });
      await refresh();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Strict Simulation Isolation Banner */}
      <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-amber-900">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>DEMO MODE – SIMULATED IRS PROCESSING – NOT AN ACTUAL IRS SUBMISSION</span>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Link href="/dashboard" className="text-[#0b1f3a] font-semibold hover:underline inline-flex items-center gap-1">
            <Home className="w-3.5 h-3.5" /> Dashboard
          </Link>
          <span>/</span>
          <span className="text-slate-700 font-medium">Client IRS Processing &amp; Payment Center</span>
        </div>

        {bizFilings.length > 0 && (
          <select
            value={activeFiling?.id || ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            {bizFilings.map((f) => (
              <option key={f.id} value={f.id}>
                {f.displayReturnId || f.id} ({f.status})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Navy MeF Return Summary Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            IRS Modernized e-File (MeF) Status Center
          </div>
          <h1 className="text-xl sm:text-2xl font-bold">
            {activeFiling
              ? `Return ${activeFiling.displayReturnId || activeFiling.id}`
              : "No Filings Available"}
          </h1>
          {activeFiling && (
            <p className="text-xs text-slate-200">
              {activeBiz?.legalName} (EIN: {activeBiz?.ein}) · Submission ID:{" "}
              <span className="font-mono">{activeFiling.irsSubmissionId || "Pending"}</span>
            </p>
          )}
        </div>

        {activeFiling && (
          <div className="flex items-center gap-2.5">
            {(activeFiling.status === "TRANSMITTED_TO_IRS" ||
              activeFiling.status === "QUEUED") && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                Sync Status
              </button>
            )}
            <Link
              href={`/file/new?editFilingId=${activeFiling.id}`}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
            >
              Open in Wizard
            </Link>
          </div>
        )}
      </section>

      {/* 4 Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
        {(
          [
            ["TIMELINE", "1. IRS Processing Timeline"],
            ["ACKNOWLEDGMENT", "2. IRS Acknowledgment"],
            ["PAYMENTS", "3. Tax Payments"],
            ["SCHEDULE1", "4. Schedule 1 & History"],
          ] as [ProcessingTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-lg cursor-pointer transition ${
              tab === key
                ? "bg-white text-[#0b1f3a] shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeFiling && tab === "TIMELINE" && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">
            10-Stage IRS MeF Processing Rail
          </h2>
          <div className="space-y-3">
            {MEF_STAGES.map((stageName, idx) => {
              const done = idx < completedStages;
              const failed =
                activeFiling.status === "EDITING_AFTER_REJECT" && idx === 6;
              return (
                <div
                  key={stageName}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-xs ${
                    failed
                      ? "bg-rose-50 border-rose-200 text-rose-800"
                      : done
                        ? "bg-emerald-50/60 border-emerald-200 text-slate-800"
                        : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  {failed ? (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="font-semibold">
                    Stage {idx + 1}: {stageName}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeFiling && tab === "ACKNOWLEDGMENT" && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          {activeFiling.status === "ACCEPTED" ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-800 text-sm">
                <CheckCircle2 className="w-5 h-5" />
                IRS Acknowledgment: ACCEPTED (SAMPLE / DEMO)
              </div>
              <p className="text-xs text-emerald-700">
                Submission ID <span className="font-mono font-bold">{activeFiling.irsSubmissionId}</span> was accepted.
                Your watermarked Schedule 1 is ready for download.
              </p>
            </div>
          ) : activeFiling.status === "EDITING_AFTER_REJECT" ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-800 text-sm">
                <XCircle className="w-5 h-5" />
                IRS Acknowledgment: REJECTED ({activeFiling.rejectionCode})
              </div>
              <p className="text-xs text-rose-700">{activeFiling.rejectionMessage}</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-800 text-sm">
                <Clock className="w-5 h-5" />
                IRS Acknowledgment: PENDING ({activeFiling.status})
              </div>
              <p className="text-xs text-amber-700">
                Awaiting simulated IRS MeF acknowledgment. Use Sync Status or the Admin Console to complete review.
              </p>
            </div>
          )}
        </section>
      )}

      {activeFiling && tab === "PAYMENTS" && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <CreditCard className="w-4 h-4 text-[#1e3a8a]" />
            IRS Tax Payment Method &amp; Service Fee Summary
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="font-bold text-slate-800">IRS Tax Payment (Stream B)</div>
              <div>Method: <strong>{activeFiling.taxPayment?.method || "EFW"}</strong></div>
              <div>Net IRS Tax Due: <strong className="text-emerald-700">${activeFiling.netTaxDue.toFixed(2)}</strong></div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="font-bold text-slate-800">Platform E-File Fee (Stream A)</div>
              <div>Status: <strong>{activeFiling.serviceOrder?.paymentStatus || "UNPAID"}</strong></div>
              <div>Amount: <strong>${(activeFiling.serviceOrder?.finalAmount ?? 0).toFixed(2)}</strong></div>
            </div>
          </div>
        </section>
      )}

      {activeFiling && tab === "SCHEDULE1" && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Schedule 1 &amp; Form 2290 Documents (SAMPLE / DEMO)
              </h2>
              <p className="text-xs text-slate-500">
                Download simulated IRS Form 2290 and watermarked Schedule 1 PDFs
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildPdfHref("form2290", activeFiling, activeBiz)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b1f3a] text-white text-xs font-bold"
              >
                <FileText className="w-3.5 h-3.5" /> Form 2290 PDF
              </a>
              {activeFiling.status === "ACCEPTED" && (
                <a
                  href={buildPdfHref("schedule1", activeFiling, activeBiz)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  <FileText className="w-3.5 h-3.5" /> Schedule 1 (SAMPLE / DEMO)
                </a>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
