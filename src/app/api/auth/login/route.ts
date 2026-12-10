import { NextResponse } from "next/server";
import { z } from "zod";
import { addAuditLog, createUser, listUsers } from "@/lib/hvut/db";
import {
  attachSessionCookie,
  hashPassword,
  sanitizeUser,
  verifyPassword,
} from "@/lib/hvut/security";

const LoginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please enter your email and password." },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const found = listUsers().find(
      (u) => u.email.trim().toLowerCase() === email.trim().toLowerCase(),
    );

    if (!found) {
      return NextResponse.json(
        { error: "Invalid email or password. Please try again or Register." },
        { status: 401 },
      );
    }

    const passwordMatches = verifyPassword(password, found.password);

    if (!passwordMatches) {
      return NextResponse.json(
        { error: "Invalid email or password. Please check your credentials." },
        { status: 401 },
      );
    }

    // Upgrade legacy plaintext passwords to salted scrypt hashes on login
    if (found.password && !found.password.startsWith("scrypt:")) {
      createUser({ ...found, password: hashPassword(password) });
    }

    addAuditLog({
      actorRole: found.role,
      actorName: found.name,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: found.id,
      details: `Signed in via email ${found.email}`,
    });

    const res = NextResponse.json({ user: sanitizeUser(found) });
    return attachSessionCookie(res, found);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Login failed" },
      { status: 500 },
    );
  }
}

