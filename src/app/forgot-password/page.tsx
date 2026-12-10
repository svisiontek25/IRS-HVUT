"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSent(false);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg(
        "Supabase client is not configured. Please ensure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: "https://irs.svisiontek.com/update-password",
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setSent(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send reset email.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-8">
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-br from-[#0b1f3a] via-[#132d52] to-[#1e3a8a] text-white p-6 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            IRS-HVUT Account Recovery
          </div>
          <h1 className="text-xl font-bold tracking-tight">Forgot Your Password?</h1>
          <p className="text-xs text-slate-200">
            Enter your registered email address and we&apos;ll send you a secure password reset link.
          </p>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {sent && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Reset link sent!</strong> Check your inbox (and spam folder) for an email
                from IRS-HVUT / Supabase with a link to set your new password.
              </div>
            </div>
          )}

          <form onSubmit={handleReset} className="space-y-4 text-sm">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">
                Email Address <span className="text-rose-600">*</span>
              </span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1e3a8a] focus:ring-2 focus:ring-[#1e3a8a]/20 transition"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs shadow-xs cursor-pointer disabled:opacity-60 transition"
            >
              <span>{submitting ? "Sending Reset Link..." : "Send Password Reset Link"}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 text-xs flex items-center justify-between">
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-[#0b1f3a] font-semibold hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
            </Link>
            <Link href="/register" className="text-slate-600 hover:text-slate-900 font-medium">
              Create Free Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
