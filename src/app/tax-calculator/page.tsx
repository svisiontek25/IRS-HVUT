"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, Home, Info, ShieldCheck, Truck } from "lucide-react";
import { usePoc } from "@/components/PocProvider";
import {
  TAX_PERIOD_MONTHS,
  WEIGHT_CATEGORIES,
  calculateSoldVehicleCredit,
  calculateVehicleTax,
  getFilingDeadline,
  getRemainingMonths,
} from "@/lib/hvut/tax-engine";
import { WeightCategory } from "@/lib/adapters/types";

type CalcMode = "ESTIMATOR" | "CREDIT";

export default function TaxCalculatorPage() {
  const { isAuthenticated } = usePoc();
  const [mode, setMode] = useState<CalcMode>("ESTIMATOR");
  const [taxYear, setTaxYear] = useState("2026-2027");
  const [firstUsedMonth, setFirstUsedMonth] = useState(7);
  const [category, setCategory] = useState<WeightCategory>("V");
  const [isLogging, setIsLogging] = useState(false);
  const [vehicleCount, setVehicleCount] = useState(1);
  const [dispositionDate, setDispositionDate] = useState("2026-11-15");

  const unitTax = useMemo(
    () => calculateVehicleTax(category, isLogging, firstUsedMonth),
    [category, isLogging, firstUsedMonth],
  );
  const totalTax = useMemo(
    () => Number((unitTax * Math.max(1, vehicleCount)).toFixed(2)),
    [unitTax, vehicleCount],
  );
  const deadline = useMemo(
    () => getFilingDeadline(taxYear, firstUsedMonth),
    [taxYear, firstUsedMonth],
  );

  const creditSummary = useMemo(() => {
    const parts = dispositionDate.split("-");
    const dispMonth = parts.length >= 2 ? Number.parseInt(parts[1], 10) : 11;
    const paidMonths = getRemainingMonths(firstUsedMonth);
    const remainingAfterSale = Math.max(0, getRemainingMonths(dispMonth) - 1);
    const unusedMonths = Math.max(0, Math.min(paidMonths, remainingAfterSale));
    const monthsUsed = Math.max(0, paidMonths - unusedMonths);
    const creditPerVehicle = calculateSoldVehicleCredit(
      category,
      isLogging,
      dispositionDate,
      firstUsedMonth,
    );
    const partialUsedTax = Number(Math.max(0, unitTax - creditPerVehicle).toFixed(2));
    const totalCredit = Number((creditPerVehicle * Math.max(1, vehicleCount)).toFixed(2));
    const isJuneDisposition = dispMonth === 6;
    return {
      paidMonths,
      monthsUsed,
      unusedMonths,
      creditPerVehicle,
      partialUsedTax,
      totalCredit,
      isJuneDisposition,
    };
  }, [category, isLogging, dispositionDate, firstUsedMonth, unitTax, vehicleCount]);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link
          href={isAuthenticated ? "/dashboard" : "/"}
          className="text-[#0b1f3a] font-semibold hover:underline inline-flex items-center gap-1"
        >
          <Home className="w-3.5 h-3.5" /> {isAuthenticated ? "Dashboard" : "Home"}
        </Link>
        <span>/</span>
        <span className="text-slate-700 font-medium">HVUT Tax &amp; Credit Calculator</span>
      </div>

      {/* Navy Gradient Header + Mode Toggle */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <Calculator className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              IRS Form 2290 HVUT Tax &amp; Credit Calculator
            </h1>
            <p className="text-xs text-slate-200 mt-0.5">
              Official IRS prorated tax schedule (Categories A–W) &amp; Line 5 sold/destroyed credit estimator
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 bg-white/10 p-1 rounded-xl border border-white/15 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("ESTIMATOR")}
            className={`px-3.5 py-2 rounded-lg cursor-pointer transition ${
              mode === "ESTIMATOR"
                ? "bg-white text-[#0b1f3a] shadow-xs"
                : "text-slate-200 hover:text-white"
            }`}
          >
            HVUT Tax Estimator
          </button>
          <button
            type="button"
            onClick={() => setMode("CREDIT")}
            className={`px-3.5 py-2 rounded-lg cursor-pointer transition ${
              mode === "CREDIT"
                ? "bg-white text-[#0b1f3a] shadow-xs"
                : "text-slate-200 hover:text-white"
            }`}
          >
            Sold / Destroyed / Stolen Credit
          </button>
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Inputs Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 text-xs">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Tax Year</span>
              <select
                value={taxYear}
                onChange={(e) => setTaxYear(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]"
              >
                <option value="2026-2027">2026-2027 (Jul 2026 - Jun 2027)</option>
                <option value="2025-2026">2025-2026 (Jul 2025 - Jun 2026)</option>
                <option value="2024-2025">2024-2025 (Jul 2024 - Jun 2025)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Month of First Use</span>
              <select
                value={firstUsedMonth}
                onChange={(e) => setFirstUsedMonth(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]"
              >
                {TAX_PERIOD_MONTHS.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.name} ({m.remainingMonths} months)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Taxable Gross Weight Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as WeightCategory)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]"
              >
                {WEIGHT_CATEGORIES.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Number of Vehicles</span>
              <input
                type="number"
                min={1}
                value={vehicleCount}
                onChange={(e) => setVehicleCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]"
              />
            </label>
          </div>

          {mode === "CREDIT" && (
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">
                Date Vehicle Was Sold, Destroyed, or Stolen
              </span>
              <input
                type="date"
                value={dispositionDate}
                onChange={(e) => setDispositionDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]"
              />
            </label>
          )}

          {/* Selectable Logging Vehicle Toggle Card */}
          <label
            className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
              isLogging
                ? "bg-emerald-50/70 border-emerald-400"
                : "bg-slate-50 border-slate-200 hover:border-slate-300"
            }`}
          >
            <input
              type="checkbox"
              checked={isLogging}
              onChange={(e) => setIsLogging(e.target.checked)}
              className="mt-0.5 accent-emerald-600 w-4 h-4"
            />
            <div className="space-y-0.5">
              <div className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-emerald-700" />
                Logging Vehicle (25% Reduced IRS Tax Rate)
              </div>
              <p className="text-slate-600">
                Check this if the vehicle is used exclusively to haul harvested forest products from the forest to a mill or railhead.
              </p>
            </div>
          </label>

          {/* IRS Line 5 Credit Rules Info Box */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-3 text-slate-600">
            <Info className="w-4 h-4 text-[#1e3a8a] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-800">IRS Form 2290 Line 5 Credit Rules</div>
              <p>
                Credits apply only to full calendar months remaining <strong>after</strong> the month of sale, destruction, or theft. Vehicles disposed of in June (the final month of the tax period) have 0 remaining full months and are ineligible for a prorated credit.
              </p>
            </div>
          </div>
        </div>

        {/* Highlighted Summary Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-br from-[#0b1f3a] to-[#1e3a8a] text-white p-6 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              {mode === "ESTIMATOR"
                ? "Estimated IRS Tax Due"
                : "IRS Line 5 Eligible Credit"}
            </div>
            <div className="text-3xl font-bold text-emerald-400">
              $
              {mode === "ESTIMATOR"
                ? totalTax.toFixed(2)
                : creditSummary.totalCredit.toFixed(2)}
            </div>
            <div className="text-xs text-slate-300">
              {taxYear} · Category {category} ({isLogging ? "Logging" : "Standard"})
            </div>
          </div>

          <div className="p-6 space-y-3 text-xs">
            {mode === "ESTIMATOR" ? (
              <>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Tax Per Vehicle</span>
                  <span className="font-bold text-slate-900">${unitTax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Vehicles Count</span>
                  <span className="font-bold text-slate-900">{vehicleCount}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">IRS Filing Due Date</span>
                  <span className="font-bold text-slate-900">{deadline}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Months Used</span>
                  <span className="font-bold text-slate-900">
                    {creditSummary.monthsUsed} of {creditSummary.paidMonths} months
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Unused Full Months Remaining</span>
                  <span className="font-bold text-emerald-700">
                    {creditSummary.unusedMonths} months
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Line 1 — Tax Previously Paid</span>
                  <span className="font-bold text-slate-900">${unitTax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">Line 2 — Partial-Period Tax Used</span>
                  <span className="font-bold text-slate-900">
                    ${creditSummary.partialUsedTax.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">IRS Line 5 Eligible Credit (Per Vehicle)</span>
                  <span className="font-bold text-emerald-700">
                    ${creditSummary.creditPerVehicle.toFixed(2)}
                  </span>
                </div>
                {creditSummary.isJuneDisposition && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                    Dispositions in June leave 0 full months remaining in the tax period and are ineligible for a prorated Line 5 credit.
                  </div>
                )}
              </>
            )}

            <div className="pt-3">
              <Link
                href={isAuthenticated ? "/file/new" : "/login"}
                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-xs shadow-sm transition"
              >
                <span>Start Form 2290 E-Filing Now</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
