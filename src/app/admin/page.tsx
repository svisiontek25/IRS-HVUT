"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  XCircle,
} from "lucide-react";
import { usePoc } from "@/components/PocProvider";
import { IRS_REJECTION_CODES } from "@/lib/adapters/rejection-codes";
import { SimulatorMode } from "@/lib/adapters/types";

type AdminTab = "CREDENTIALS" | "LOGS" | "RULES";

export default function AdminSimulatorPage() {
  const { filings, businesses, auditLogs, simulatorConfig, refresh } = usePoc();
  const [saving, setSaving] = useState(false);
  const [selectedRejectCode, setSelectedRejectCode] = useState("F2290-001");
  const [banner, setBanner] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("CREDENTIALS");

  // Local state for transmitter credentials to avoid per-keystroke API calls
  const [localEfin, setLocalEfin] = useState("");
  const [localEtin, setLocalEtin] = useState("");
  const [localSoftwareId, setLocalSoftwareId] = useState("");
  const [localDelayMs, setLocalDelayMs] = useState(500);

  useEffect(() => {
    if (simulatorConfig) {
      setLocalEfin(simulatorConfig.efin);
      setLocalEtin(simulatorConfig.etin);
      setLocalSoftwareId(simulatorConfig.softwareId);
      setLocalDelayMs(simulatorConfig.simulatedDelayMs);
    }
  }, [simulatorConfig]);

  const pendingFilings = useMemo(
    () =>
      filings.filter(
        (f) => f.status === "TRANSMITTED_TO_IRS" || f.status === "QUEUED",
      ),
    [filings],
  );

  const kpis = useMemo(() => {
    const accepted = filings.filter((f) => f.status === "ACCEPTED").length;
    const pending = pendingFilings.length;
    const rejected = filings.filter((f) => f.status === "EDITING_AFTER_REJECT").length;
    const draftOrPaid = filings.filter(
      (f) => f.status === "DRAFT" || f.status === "VALIDATED" || f.status === "PAID",
    ).length;
    return {
      total: filings.length,
      accepted,
      pending,
      rejected,
      draftOrPaid,
      audits: auditLogs.length,
    };
  }, [filings, pendingFilings.length, auditLogs.length]);

  async function updateConfig(patch: Record<string, unknown>) {
    setSaving(true);
    setBanner(null);
    try {
      await fetch("/api/simulator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      await refresh();
      setBanner("Simulator configuration updated.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCredentials() {
    await updateConfig({
      efin: localEfin.trim(),
      etin: localEtin.trim(),
      softwareId: localSoftwareId.trim(),
      simulatedDelayMs: Math.max(0, Number(localDelayMs) || 0),
    });
  }

  async function resetDemoDb() {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Reset and reseed all demo data? Any unsaved test filings will be cleared.")
    ) {
      return;
    }
    setSaving(true);
    try {
      await fetch("/api/simulator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESET" }),
      });
      await refresh();
      setBanner("Database reset to fresh seeded demo state.");
    } finally {
      setSaving(false);
    }
  }

  async function decideFiling(filingId: string, decision: "ACCEPT" | "REJECT") {
    setSaving(true);
    try {
      await fetch(`/api/filings/${filingId}/simulate-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          rejectionCode: decision === "REJECT" ? selectedRejectCode : undefined,
        }),
      });
      await refresh();
      setBanner(`Filing ${filingId} manually marked as ${decision}.`);
    } finally {
      setSaving(false);
    }
  }

  async function resolveAllPending(decision: "ACCEPT" | "REJECT") {
    for (const f of pendingFilings) {
      await decideFiling(f.id, decision);
    }
  }

  return (
    <div className="space-y-6">
      {/* Strict Simulation Isolation Banner */}
      <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-amber-900">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>DEMO MODE – SIMULATED IRS PROCESSING – NOT AN ACTUAL IRS SUBMISSION</span>
      </div>

      {/* Navy IRS MeF Transmitter Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Admin &amp; IRS MeF Simulator Console
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-200 mt-1 font-mono">
              <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15">
                EFIN: {simulatorConfig?.efin || "990001"}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15">
                ETIN: {simulatorConfig?.etin || "SIM01"}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15">
                SW ID: {simulatorConfig?.softwareId || "HVUT2290-V11"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/irs-processing"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-xs transition"
          >
            <span>Client IRS Processing Portal</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            disabled={saving}
            onClick={resetDemoDb}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-300/30 text-rose-100 text-xs font-semibold cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
          </button>
        </div>
      </section>

      {banner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800">
          {banner}
        </div>
      )}

      {/* 6-Card Simulation KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Returns", value: kpis.total, accent: "border-t-[#0b1f3a] text-slate-900" },
          { label: "Accepted", value: kpis.accepted, accent: "border-t-emerald-500 text-emerald-700" },
          { label: "Pending / Queued", value: kpis.pending, accent: "border-t-amber-500 text-amber-700" },
          { label: "Rejected", value: kpis.rejected, accent: "border-t-rose-500 text-rose-700" },
          { label: "Draft / Paid", value: kpis.draftOrPaid, accent: "border-t-indigo-500 text-indigo-700" },
          { label: "Audit Events", value: kpis.audits, accent: "border-t-slate-500 text-slate-700" },
        ].map((item) => (
          <div
            key={item.label}
            className={`bg-white rounded-2xl border border-slate-200 border-t-4 ${item.accent} p-4 shadow-xs`}
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              {item.label}
            </div>
            <div className="text-2xl font-bold mt-1">{item.value}</div>
          </div>
        ))}
      </section>

      {/* Simulation Configuration Panel */}
      {simulatorConfig && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Sliders className="w-4 h-4 text-[#1e3a8a]" />
              IRS MeF Gateway Behavior Mode
            </div>
            {pendingFilings.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => resolveAllPending("ACCEPT")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Resolve All Pending ({pendingFilings.length})
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(
              [
                ["AUTO_ACCEPT", "Auto-Accept", "Valid filings receive Schedule 1 immediately."],
                ["MANUAL_REVIEW", "Manual Review", "Filings pause in TRANSMITTED_TO_IRS for admin decision."],
                ["AUTO_REJECT", "Force Reject", "Every submission fails with the chosen IRS code."],
                ["GATEWAY_OUTAGE", "Gateway Outage (503)", "Simulates IRS maintenance; filings stay QUEUED."],
              ] as [SimulatorMode, string, string][]
            ).map(([mode, title, desc]) => (
              <button
                key={mode}
                type="button"
                disabled={saving}
                onClick={() => updateConfig({ mode })}
                className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
                  simulatorConfig.mode === mode
                    ? "border-[#0b1f3a] bg-slate-50 ring-2 ring-[#0b1f3a]/15"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="font-bold text-sm text-slate-900">{title}</div>
                <div className="text-xs text-slate-500 mt-1">{desc}</div>
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-1 text-xs">
            <label className="space-y-1.5">
              <span className="font-semibold text-slate-700">Forced Reject Code (when Force Reject active)</span>
              <select
                value={simulatorConfig.forcedRejectCode}
                onChange={(e) => updateConfig({ forcedRejectCode: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white text-sm"
              >
                {Object.keys(IRS_REJECTION_CODES).map((code) => (
                  <option key={code} value={code}>
                    {code} — {IRS_REJECTION_CODES[code].title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>
      )}

      {/* MeF Submission Queue */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900 text-sm">
              Pending MeF Transmission Queue ({pendingFilings.length})
            </h2>
            <p className="text-xs text-slate-500">
              Manually simulate IRS Acknowledgments (Accept or Reject) for queued/transmitted returns
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Reject with Code:</span>
            <select
              value={selectedRejectCode}
              onChange={(e) => setSelectedRejectCode(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
            >
              {Object.keys(IRS_REJECTION_CODES).map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {pendingFilings.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No filings waiting in <code className="font-mono">TRANSMITTED_TO_IRS</code> or{" "}
              <code className="font-mono">QUEUED</code> status. Switch MeF Mode above to{" "}
              <strong>Manual Review</strong> or <strong>Gateway Outage</strong> and submit a return to test manual acknowledgments.
            </div>
          ) : (
            pendingFilings.map((f) => {
              const biz = businesses.find((b) => b.id === f.businessId);
              return (
                <div key={f.id} className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900 text-sm">
                      {f.displayReturnId || f.id} — {biz?.legalName} ({biz?.ein})
                    </div>
                    <div className="text-xs text-slate-500">
                      Status: <strong className="text-amber-700">{f.status}</strong> | Submission ID:{" "}
                      <span className="font-mono">{f.irsSubmissionId}</span> | Net Tax: $
                      {f.netTaxDue.toFixed(2)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => decideFiling(f.id, "ACCEPT")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Accept &amp; Issue Schedule 1
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => decideFiling(f.id, "REJECT")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject ({selectedRejectCode})
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Collapsible 3-Tab Panel: Credentials / Logs / IRS Business Rules */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer transition"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="w-4 h-4 text-[#1e3a8a]" />
            <span>Transmitter Credentials, Immutable Audit Logs &amp; IRS Business Rules</span>
          </div>
          {drawerOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {drawerOpen && (
          <div className="border-t border-slate-200 p-6 space-y-5">
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
              {(
                [
                  ["CREDENTIALS", "Transmitter Credentials"],
                  ["LOGS", `Audit Logs (${auditLogs.length})`],
                  ["RULES", "IRS Business Rules"],
                ] as [AdminTab, string][]
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                    activeTab === tabKey
                      ? "bg-white text-[#0b1f3a] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === "CREDENTIALS" && (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-4 gap-4 text-xs">
                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Simulated EFIN</span>
                    <input
                      value={localEfin}
                      onChange={(e) => setLocalEfin(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Simulated ETIN</span>
                    <input
                      value={localEtin}
                      onChange={(e) => setLocalEtin(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Simulated Software ID</span>
                    <input
                      value={localSoftwareId}
                      onChange={(e) => setLocalSoftwareId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">MeF Stage Delay (ms)</span>
                    <input
                      type="number"
                      min={0}
                      value={localDelayMs}
                      onChange={(e) => setLocalDelayMs(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveCredentials}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b1f3a] hover:bg-[#132d52] text-white text-xs font-bold cursor-pointer transition"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Credentials
                  </button>
                </div>
              </div>
            )}

            {activeTab === "LOGS" && (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div key={log.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>{log.action}</span>
                      <span className="text-slate-400">
                        {new Date(log.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{log.details}</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Actor: {log.actorName} ({log.actorRole}) • {log.entityType} {log.entityId}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "RULES" && (
              <div className="grid md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                {Object.values(IRS_REJECTION_CODES).map((item) => (
                  <div key={item.code} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="font-bold text-slate-900">
                      <span className="font-mono text-rose-700">{item.code}</span> — {item.title}
                    </div>
                    <div className="text-slate-600">{item.irsMessage}</div>
                    <div className="text-[#1e3a8a]">
                      <strong>Resolution:</strong> {item.humanFixGuide}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
