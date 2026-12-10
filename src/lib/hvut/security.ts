import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { TaxPaymentInstruction, User, UserRole } from "../adapters/types";

export const SESSION_COOKIE_NAME = "irs_hvut_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  return (
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "irs-hvut-dev-session-secret-change-in-prod"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored?: string): boolean {
  if (!stored) return false;
  if (stored.startsWith("scrypt:")) {
    const parts = stored.split(":");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  // Legacy plaintext transition check (no universal fallback)
  return stored === password;
}

export function sanitizeUser(user: User): User {
  const { password: _removed, ...safe } = user;
  void _removed;
  return safe;
}

export function signSessionToken(userId: string, role: UserRole): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      role,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    }),
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
): { userId: string; role: UserRole } | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: string;
      role?: UserRole;
      exp?: number;
    };
    if (!parsed.uid || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { userId: parsed.uid, role: parsed.role };
  } catch {
    return null;
  }
}

export function getSessionFromRequest(
  request: Request,
): { userId: string; role: UserRole } | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!match) return null;
  const value = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
  return verifySessionToken(value);
}

export function attachSessionCookie(res: NextResponse, user: User): NextResponse {
  const token = signSessionToken(user.id, user.role);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export function maskTaxPayment(
  payment: TaxPaymentInstruction | undefined,
): TaxPaymentInstruction | undefined {
  if (!payment) return undefined;
  const routingDigits = (payment.bankRoutingNumber || "").replace(/\D/g, "");
  const accountDigits = (payment.bankAccountNumber || "").replace(/\D/g, "");
  return {
    ...payment,
    bankRoutingLast4: payment.bankRoutingLast4 || (routingDigits ? routingDigits.slice(-4) : undefined),
    bankAccountLast4: payment.bankAccountLast4 || (accountDigits ? accountDigits.slice(-4) : undefined),
    bankRoutingNumber: undefined,
    bankAccountNumber: undefined,
  };
}
