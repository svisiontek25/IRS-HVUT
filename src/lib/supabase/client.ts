import { createClient, SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

function resolveSupabaseUrl(): string {
  return (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  );
}

function resolveSupabaseKey(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    ""
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(resolveSupabaseUrl() && resolveSupabaseKey());
}

export function getSupabaseBucket(): string {
  return (
    process.env.SUPABASE_STORAGE_BUCKET?.trim() ||
    process.env.NEXT_SUPABASE_STORAGE_BUCKET?.trim() ||
    "irs-hvut-documents"
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (adminClient) return adminClient;

  adminClient = createClient(resolveSupabaseUrl(), resolveSupabaseKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return adminClient;
}

export function mirrorUpsertToSupabase(
  table: string,
  row: Record<string, unknown>,
  onConflict = "id",
): void {
  const client = getSupabaseAdmin();
  if (!client) return;

  void Promise.resolve(
    client.from(table).upsert(row, { onConflict }),
  ).then(({ error }) => {
    if (error) {
      console.error(`[Supabase] Upsert failed on ${table}:`, error.message);
    }
  });
}

export function mirrorDeleteToSupabase(table: string, id: string): void {
  const client = getSupabaseAdmin();
  if (!client) return;

  void Promise.resolve(client.from(table).delete().eq("id", id)).then(({ error }) => {
    if (error) {
      console.error(`[Supabase] Delete failed on ${table}:`, error.message);
    }
  });
}

export async function fetchTableFromSupabase<
  T extends Record<string, string | number | null> = Record<string, string | number | null>,
>(
  table: string,
): Promise<T[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const { data, error } = await client.from(table).select("*");
  if (error) {
    console.error(`[Supabase] Select failed on ${table}:`, error.message);
    return [];
  }
  return (data ?? []) as T[];
}

export async function uploadFilingPdfToSupabase(
  filingId: string,
  kind: "form2290" | "schedule1" | "voucher",
  pdfBytes: Uint8Array,
): Promise<string | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;

  const bucket = getSupabaseBucket();
  const objectPath = `filings/${filingId}/${kind}.pdf`;
  const { error } = await client.storage.from(bucket).upload(objectPath, pdfBytes, {
    contentType: "application/pdf",
    upsert: true,
  });

  if (error) {
    console.error(`[Supabase Storage] Upload failed (${objectPath}):`, error.message);
    return null;
  }
  return objectPath;
}

export async function pingSupabaseHealth(): Promise<{
  configured: boolean;
  ok: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, ok: true };
  }
  const client = getSupabaseAdmin()!;
  const { error } = await client.from("users").select("id").limit(1);
  if (error) {
    return { configured: true, ok: false, error: error.message };
  }
  return { configured: true, ok: true };
}
