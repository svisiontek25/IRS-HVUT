"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

function UpdatePasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase client is not configured.");
      setChecking(false);
      return;
    }

    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const hasHashRecovery =
      hash.includes("type=recovery") || hash.includes("access_token=");
    const hasRecoverySignal = Boolean(code) || hasHashRecovery;

    let active = true;

    async function initRecovery() {
      if (!supabase) return;

      if (!hasRecoverySignal) {
        if (active) {
          setReady(false);
          setChecking(false);
        }
        return;
      }

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (error) {
          setErrorMsg(error.message);
          setReady(false);
          setChecking(false);
          return;
        }
        setReady(true);
        setChecking(false);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session) {
        setReady(true);
      }
      setChecking(false);
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (hasRecoverySignal && Boolean(session))) {
        setReady(true);
        setChecking(false);
      }
    });

    void initRecovery();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [code]);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase client is not configured.");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }

      // Sync the updated password hash into our app's users table
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (accessToken) {
        await fetch("/api/auth/update-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accessToken,
            newPassword: password,
            email: data.user?.email,
          }),
        });
      }

      await supabase.auth.signOut();

      setSuccess(true);
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update password.");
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
            IRS-HVUT Password Reset
          </div>
          <h1 className="text-xl font-bold tracking-tight">Set a New Password</h1>
          <p className="text-xs text-slate-200">
            Choose a strong new password for your IRS-HVUT account.
          </p>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {success ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-xs text-emerald-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Password updated successfully!</span>
              </div>
              <p>Redirecting you to Sign In...</p>
              <Link href="/login" className="inline-block font-bold text-[#0b1f3a] underline">
                Go to Sign In now -&gt;
              </Link>
            </div>
          ) : checking ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-600">
              Verifying your password recovery link...
            </div>
          ) : !ready ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-900 space-y-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Email Reset Link Required</p>
                  <p className="text-amber-800 leading-relaxed">
                    You cannot change your password by opening this page directly. Please use the
                    recovery link sent to your email address, or request a new password reset link.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href="/forgot-password"
                  className="inline-flex items-center gap-1.5 bg-[#0b1f3a] hover:bg-[#1e3a8a] text-white font-bold px-3.5 py-2 rounded-lg transition"
                >
                  <span>Request Reset Link</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 transition"
                >
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleUpdate} className="space-y-4 text-sm">

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  New Password <span className="text-rose-600">*</span>
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#1e3a8a] focus:ring-2 focus:ring-[#1e3a8a]/20 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Confirm New Password <span className="text-rose-600">*</span>
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#1e3a8a] focus:ring-2 focus:ring-[#1e3a8a]/20 transition"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting || !ready}
                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs shadow-xs cursor-pointer disabled:opacity-50 transition"
              >
                <span>{submitting ? "Updating Password..." : "Update Password"}</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <UpdatePasswordInner />
    </Suspense>
  );
}
