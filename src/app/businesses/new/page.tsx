"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Building2, HelpCircle, Home, UserPlus } from "lucide-react";
import { usePoc } from "@/components/PocProvider";
import { BusinessType } from "@/lib/adapters/types";
import { deriveNameControl } from "@/lib/hvut/tax-engine";

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY",
  "LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND",
  "OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
];

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/25 focus:border-[#1e3a8a]";

function AddBusinessInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editBusinessId = searchParams.get("editBusinessId");
  const isOnboarding = searchParams.get("onboarding") === "1";

  const { users, businesses, activeUserId, setActiveBusinessId, refresh } = usePoc();
  const activeUser = users.find((u) => u.id === activeUserId);

  const [legalName, setLegalName] = useState("");
  const [nameControl, setNameControl] = useState("");
  const [ein, setEin] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("LLC");
  const [addressLine1, setAddressLine1] = useState("");
  const [roomSuite, setRoomSuite] = useState("");
  const [country, setCountry] = useState("US");
  const [state, setState] = useState("TX");
  const [city, setCity] = useState("");
  const [otherCity, setOtherCity] = useState(false);
  const [zip, setZip] = useState("");
  const [cellNumber, setCellNumber] = useState("");

  // Point of Contact
  const [pocName, setPocName] = useState("");
  const [pocEmail, setPocEmail] = useState("");
  const [pocPhone, setPocPhone] = useState("");

  // Signing Authority
  const [signingAuthorityName, setSigningAuthorityName] = useState("");
  const [signingAuthorityTitle, setSigningAuthorityTitle] = useState("Owner/President");
  const [signingAuthorityEmail, setSigningAuthorityEmail] = useState("");
  const [signingAuthorityPhone, setSigningAuthorityPhone] = useState("");

  // Third Party Designee
  const [showDesignee, setShowDesignee] = useState(false);
  const [designeeName, setDesigneeName] = useState("");
  const [designeePhone, setDesigneePhone] = useState("");
  const [designeePin, setDesigneePin] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (editBusinessId) {
      const found = businesses.find((b) => b.id === editBusinessId);
      if (found) {
        setLegalName(found.legalName);
        setNameControl(found.nameControl);
        setEin(found.ein);
        setBusinessType(found.businessType || "LLC");
        setAddressLine1(found.addressLine1);
        setRoomSuite(found.roomSuite || "");
        setCountry(found.country || "US");
        setState(found.state);
        setCity(found.city);
        setOtherCity(Boolean(found.otherCity));
        setZip(found.zip);
        setCellNumber(found.cellNumber || "");
        setPocName(found.pocName || found.signingAuthorityName);
        setPocEmail(found.pocEmail || "");
        setPocPhone(found.pocPhone || found.phone);
        setSigningAuthorityName(found.signingAuthorityName);
        setSigningAuthorityTitle(found.signingAuthorityTitle);
        setSigningAuthorityEmail(found.signingAuthorityEmail || "");
        setSigningAuthorityPhone(found.phone);
        if (found.thirdPartyDesignee?.name) {
          setShowDesignee(true);
          setDesigneeName(found.thirdPartyDesignee.name);
          setDesigneePhone(found.thirdPartyDesignee.phone);
          setDesigneePin(found.thirdPartyDesignee.pin);
        }
        return;
      }
    }
    if (activeUser && !pocName) {
      setPocName(activeUser.firstName ? `${activeUser.firstName} ${activeUser.lastName}` : activeUser.name);
      setPocEmail(activeUser.email);
      setPocPhone(activeUser.phone || "");
    }
  }, [editBusinessId, businesses, activeUser, pocName]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editBusinessId || undefined,
          ownerUserId: activeUserId,
          ein,
          legalName,
          nameControl: nameControl || deriveNameControl(legalName),
          businessType,
          addressLine1,
          roomSuite: roomSuite || undefined,
          country,
          state,
          city,
          otherCity,
          zip,
          cellNumber: cellNumber || undefined,
          pocName,
          pocEmail,
          pocPhone,
          signingAuthorityName,
          signingAuthorityTitle,
          signingAuthorityEmail,
          phone: signingAuthorityPhone || pocPhone,
          thirdPartyDesignee: showDesignee && designeeName.trim()
            ? { name: designeeName, phone: designeePhone, pin: designeePin }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save business.");
        return;
      }
      await refresh();
      setActiveBusinessId(data.business.id);
      router.push(editBusinessId ? "/dashboard" : "/file/new");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/dashboard" className="text-[#0b1f3a] font-semibold hover:underline inline-flex items-center gap-1">
          <Home className="w-3.5 h-3.5" /> Dashboard
        </Link>
        <span>/</span>
        <span className="text-slate-700 font-medium">
          {editBusinessId ? "Edit Business Entity" : "Add Business Information"}
        </span>
      </div>

      {/* Navy Gradient Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <Building2 className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {editBusinessId ? "Edit Business Entity" : "Add Business Information"}
            </h1>
            <p className="text-xs text-slate-200 mt-0.5">
              IRS CP-575 Taxpayer Profile, Signing Authority &amp; Third-Party Designee
            </p>
          </div>
        </div>

        {!editBusinessId && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-white font-semibold">
              1. Business Info
            </span>
            <span className="text-slate-400">-&gt;</span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              2. File Form 2290
            </span>
            <span className="text-slate-400">-&gt;</span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {isOnboarding ? "3. Dashboard" : "3. Schedule 1"}
            </span>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
      >
        <div className="p-6 space-y-6">
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Section 1: Business Information */}
            <div className="lg:col-span-6 bg-slate-50/50 border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">Business Information</h2>
                <span className="text-[11px] text-slate-500">IRS EIN Record</span>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <label className="col-span-8 space-y-1">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                    Business Name <span className="text-rose-600">*</span>
                    <span title="Must match the legal name on IRS CP-575 / EIN letter">
                      <HelpCircle className="w-3.5 h-3.5 text-[#1e3a8a]" />
                    </span>
                  </span>
                  <input
                    required
                    placeholder="Business Name"
                    value={legalName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLegalName(val);
                      setNameControl(deriveNameControl(val));
                    }}
                    className={inputCls}
                  />
                </label>

                <label className="col-span-4 space-y-1">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                    Name Control
                    <span title="First 4 alphanumeric characters of legal name (enter BAD1 to test IRS reject)">
                      <HelpCircle className="w-3.5 h-3.5 text-[#1e3a8a]" />
                    </span>
                  </span>
                  <input
                    maxLength={4}
                    placeholder="CTRL"
                    value={nameControl}
                    onChange={(e) => setNameControl(e.target.value.toUpperCase())}
                    className={`${inputCls} uppercase font-mono`}
                  />
                </label>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <label className="col-span-6 space-y-1">
                  <span className="font-semibold text-slate-700">
                    EIN <span className="text-rose-600">*</span>{" "}
                    <span className="text-[10px] text-rose-600 font-normal">
                      (No SSN)
                    </span>
                  </span>
                  <input
                    required
                    placeholder="XX-XXXXXXX"
                    value={ein}
                    onChange={(e) => setEin(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </label>

                <label className="col-span-6 space-y-1">
                  <span className="font-semibold text-slate-700">
                    Business Type <span className="text-rose-600">*</span>
                  </span>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                    className={inputCls}
                  >
                    <option value="LLC">Limited Liability Company (LLC)</option>
                    <option value="CORPORATION">Corporation</option>
                    <option value="PARTNERSHIP">Partnership</option>
                    <option value="SOLE_PROPRIETOR">Sole Proprietorship</option>
                    <option value="NON_PROFIT">Non-Profit / Exempt</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <label className="col-span-8 space-y-1">
                  <span className="font-semibold text-slate-700">
                    Address Line 1 <span className="text-rose-600">*</span>
                  </span>
                  <input
                    required
                    placeholder="Street Address"
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    className={inputCls}
                  />
                </label>
                <label className="col-span-4 space-y-1">
                  <span className="font-semibold text-slate-700">Suite / Apt</span>
                  <input
                    placeholder="Optional"
                    value={roomSuite}
                    onChange={(e) => setRoomSuite(e.target.value)}
                    className={inputCls}
                  />
                </label>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <label className="col-span-6 space-y-1">
                  <span className="font-semibold text-slate-700">
                    Country <span className="text-rose-600">*</span>
                  </span>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className={inputCls}
                  >
                    <option value="US">US</option>
                    <option value="CA">Canada</option>
                    <option value="MX">Mexico</option>
                  </select>
                </label>

                <label className="col-span-6 space-y-1">
                  <span className="font-semibold text-slate-700">
                    State <span className="text-rose-600">*</span>
                  </span>
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className={inputCls}
                  >
                    {US_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-8 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">
                      City <span className="text-rose-600">*</span>
                    </span>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={otherCity}
                        onChange={(e) => setOtherCity(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      Other City
                    </label>
                  </div>
                  <input
                    required
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <label className="col-span-4 space-y-1">
                  <span className="font-semibold text-slate-700">
                    Zip <span className="text-rose-600">*</span>
                  </span>
                  <input
                    required
                    placeholder="Zip"
                    value={zip}
                    onChange={(e) => setZip(e.target.value)}
                    className={inputCls}
                  />
                </label>
              </div>

              <label className="block sm:w-1/2 space-y-1">
                <span className="font-semibold text-slate-700">Cell Number</span>
                <input
                  placeholder="Optional SMS updates"
                  value={cellNumber}
                  onChange={(e) => setCellNumber(e.target.value)}
                  className={inputCls}
                />
              </label>
            </div>

            {/* Right Column: Point of Contact & Signing Authority */}
            <div className="lg:col-span-6 space-y-6">
              {/* Section 2: Point of Contact */}
              <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                    Point of Contact
                    <HelpCircle className="w-3.5 h-3.5 text-[#1e3a8a]" />
                  </h2>
                  <span className="text-[11px] text-slate-500">Notifications</span>
                </div>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Name</span>
                  <input
                    placeholder="Point of Contact Name"
                    value={pocName}
                    onChange={(e) => setPocName(e.target.value)}
                    className={inputCls}
                  />
                </label>

                <div className="grid grid-cols-12 gap-3">
                  <label className="col-span-7 space-y-1">
                    <span className="font-semibold text-slate-700">E-Mail ID</span>
                    <input
                      type="email"
                      placeholder="Email"
                      value={pocEmail}
                      onChange={(e) => setPocEmail(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <label className="col-span-5 space-y-1">
                    <span className="font-semibold text-slate-700">
                      Phone <span className="text-rose-600">*</span>
                    </span>
                    <input
                      required
                      placeholder="Phone Number"
                      value={pocPhone}
                      onChange={(e) => setPocPhone(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                </div>
              </div>

              {/* Section 3: Signing Authority */}
              <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                    Signing Authority
                    <HelpCircle className="w-3.5 h-3.5 text-[#1e3a8a]" />
                  </h2>
                  <span className="text-[11px] text-slate-500">Form 2290 Jurat</span>
                </div>

                <div className="grid grid-cols-12 gap-3">
                  <label className="col-span-7 space-y-1">
                    <span className="font-semibold text-slate-700">
                      Name <span className="text-rose-600">*</span>
                    </span>
                    <input
                      required
                      placeholder="Signing Authority Name"
                      value={signingAuthorityName}
                      onChange={(e) => setSigningAuthorityName(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <label className="col-span-5 space-y-1">
                    <span className="font-semibold text-slate-700">
                      Title <span className="text-rose-600">*</span>
                    </span>
                    <input
                      required
                      placeholder="Owner/President"
                      value={signingAuthorityTitle}
                      onChange={(e) => setSigningAuthorityTitle(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-12 gap-3">
                  <label className="col-span-7 space-y-1">
                    <span className="font-semibold text-slate-700">
                      E-Mail ID <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="email"
                      required
                      placeholder="Email"
                      value={signingAuthorityEmail}
                      onChange={(e) => setSigningAuthorityEmail(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <label className="col-span-5 space-y-1">
                    <span className="font-semibold text-slate-700">
                      Phone <span className="text-rose-600">*</span>
                    </span>
                    <input
                      required
                      placeholder="Phone Number"
                      value={signingAuthorityPhone}
                      onChange={(e) => setSigningAuthorityPhone(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Expandable Third Party Designee Card */}
          <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <span>Third Party Designee</span>
                <HelpCircle className="w-4 h-4 text-[#1e3a8a]" />
              </div>
              <button
                type="button"
                onClick={() => setShowDesignee((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#1e3a8a]" />
                {showDesignee ? "Hide Designee" : "Add Designee"}
              </button>
            </div>

            {showDesignee && (
              <div className="grid sm:grid-cols-3 gap-3 pt-2 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Designee&apos;s Name</span>
                  <input
                    placeholder="Designee Name"
                    value={designeeName}
                    onChange={(e) => setDesigneeName(e.target.value)}
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Phone No.</span>
                  <input
                    placeholder="Phone Number"
                    value={designeePhone}
                    onChange={(e) => setDesigneePhone(e.target.value)}
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">5-Digit PIN</span>
                  <input
                    maxLength={5}
                    placeholder="12345"
                    value={designeePin}
                    onChange={(e) => setDesigneePin(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3">
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60 transition"
          >
            {submitting ? "Saving..." : "Save & Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AddBusinessPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Business Form...</div>}>
      <AddBusinessInner />
    </Suspense>
  );
}
