import { NextResponse } from "next/server";
import { pingSupabaseHealth } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await pingSupabaseHealth();
  return NextResponse.json(
    {
      status: supabase.ok ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      supabase,
    },
    { status: supabase.ok ? 200 : 503 },
  );
}
