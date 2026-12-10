import { NextResponse } from "next/server";
import { z } from "zod";
import { addAuditLog, createUser, listUsers } from "@/lib/hvut/db";
import { hashPassword } from "@/lib/hvut/security";
import { getSupabaseAdmin } from "@/lib/supabase/client";

const UpdatePasswordSchema = z.object({
  accessToken: z.string().min(10, "Valid recovery session token is required"),
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = UpdatePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "Supabase is not configured on the server." },
        { status: 503 },
      );
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(
      parsed.data.accessToken,
    );
    if (authErr || !authData.user?.email) {
      return NextResponse.json(
        { error: "Invalid or expired recovery token." },
        { status: 401 },
      );
    }

    const email = authData.user.email.trim().toLowerCase();
    const found = listUsers().find((u) => u.email.trim().toLowerCase() === email);
    if (found) {
      createUser({ ...found, password: hashPassword(parsed.data.newPassword) });
      addAuditLog({
        actorRole: found.role,
        actorName: found.name,
        action: "PASSWORD_RESET",
        entityType: "User",
        entityId: found.id,
        details: `Password reset completed via Supabase recovery for ${email}`,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update password" },
      { status: 500 },
    );
  }
}
