import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  AuditLog,
  BusinessEntity,
  FilingStatus,
  FormType,
  NotificationLog,
  ReturnFiling,
  SimulatorConfig,
  User,
  UserRole,
  Vehicle,
} from "../adapters/types";
import {
  fetchTableFromSupabase,
  isSupabaseConfigured,
  mirrorDeleteToSupabase,
  mirrorUpsertToSupabase,
} from "../supabase/client";

function resolveDataDir(): string {
  if (process.env.HVUT_DATA_DIR) {
    if (!fs.existsSync(process.env.HVUT_DATA_DIR)) {
      fs.mkdirSync(process.env.HVUT_DATA_DIR, { recursive: true });
    }
    return process.env.HVUT_DATA_DIR;
  }
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "irs-hvut-data");
  }
  const localDir = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    return path.join(os.tmpdir(), "irs-hvut-data");
  }
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, "hvut-poc.db");

let dbInstance: DatabaseSync | null = null;

export function makeDisplayReturnId(formType: FormType, taxYear: string): string {
  const yr = (taxYear.split("-")[0] || "2026").slice(-2);
  const prefix =
    formType === "2290_ORIG"
      ? `F${yr}`
      : formType === "2290_AMEND"
        ? `A${yr}`
        : formType === "2290_VIN_CORR"
          ? `V${yr}`
          : `C${yr}`;
  const now = new Date();
  const mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${mmdd}-${suffix}`;
}

function ensureColumn(db: DatabaseSync, table: string, column: string, def: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    // Fallback to default journal mode on read-only or ephemeral /tmp filesystems
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      metadata_json TEXT
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL,
      ein TEXT NOT NULL,
      legal_name TEXT NOT NULL,
      name_control TEXT NOT NULL,
      dba TEXT,
      address_line1 TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      zip TEXT NOT NULL,
      signing_authority_name TEXT NOT NULL,
      signing_authority_title TEXT NOT NULL,
      phone TEXT NOT NULL,
      metadata_json TEXT
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      vin TEXT NOT NULL,
      unit_number TEXT,
      default_weight_category TEXT NOT NULL,
      is_logging INTEGER NOT NULL DEFAULT 0,
      is_agricultural INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      metadata_json TEXT
    );

    CREATE TABLE IF NOT EXISTS filings (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      form_type TEXT NOT NULL,
      tax_year TEXT NOT NULL,
      first_used_month INTEGER NOT NULL,
      address_change INTEGER NOT NULL DEFAULT 0,
      final_return INTEGER NOT NULL DEFAULT 0,
      amended_reason TEXT,
      status TEXT NOT NULL,
      irs_submission_id TEXT,
      mef_xml TEXT,
      rejection_code TEXT,
      rejection_message TEXT,
      pin_signature TEXT,
      total_tax_due REAL NOT NULL,
      total_credits REAL NOT NULL,
      net_tax_due REAL NOT NULL,
      created_at TEXT NOT NULL,
      submitted_at TEXT,
      accepted_at TEXT,
      payload_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      filing_id TEXT,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      attachment_url TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_role TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulator_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      mode TEXT NOT NULL,
      simulated_delay_ms INTEGER NOT NULL,
      forced_reject_code TEXT NOT NULL,
      efin TEXT NOT NULL,
      etin TEXT NOT NULL,
      software_id TEXT NOT NULL
    );
  `);

  ensureColumn(db, "users", "metadata_json", "TEXT");
  ensureColumn(db, "businesses", "metadata_json", "TEXT");
  ensureColumn(db, "vehicles", "metadata_json", "TEXT");

  dbInstance = db;
  seedIfEmpty(db);
  purgeSeededDummyData(db);
  return db;
}

function purgeSeededDummyData(db: DatabaseSync) {
  const dummyBizIds = [
    "biz-mike",
    "biz-basra",
    "biz-summit",
    "biz-logging",
    "biz-ag",
    "biz-cpa-1",
    "biz-cpa-2",
  ];
  const dummyUserIds = ["usr-owner", "usr-fleet", "usr-cpa", "usr-admin"];
  const bizPlaceholders = dummyBizIds.map(() => "?").join(",");
  const userPlaceholders = dummyUserIds.map(() => "?").join(",");

  db.prepare(
    `DELETE FROM notifications WHERE id = 'NOTIF-SEED-1' OR filing_id IN (SELECT id FROM filings WHERE business_id IN (${bizPlaceholders}))`,
  ).run(...dummyBizIds);
  db.prepare(
    `DELETE FROM filings WHERE business_id IN (${bizPlaceholders}) OR id IN ('FIL-2025-1001', 'FIL-2026-1106', 'FIL-2026-2001')`,
  ).run(...dummyBizIds);
  db.prepare(`DELETE FROM vehicles WHERE business_id IN (${bizPlaceholders})`).run(...dummyBizIds);
  db.prepare(`DELETE FROM businesses WHERE id IN (${bizPlaceholders}) OR owner_user_id IN (${userPlaceholders})`).run(
    ...dummyBizIds,
    ...dummyUserIds,
  );
  db.prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`).run(...dummyUserIds);
}

function seedIfEmpty(db: DatabaseSync) {
  const cfgRow = db.prepare("SELECT COUNT(*) as cnt FROM simulator_config").get() as { cnt: number };
  if (cfgRow.cnt === 0) {
    db.prepare(
      "INSERT INTO simulator_config (id, mode, simulated_delay_ms, forced_reject_code, efin, etin, software_id) VALUES (1, ?, ?, ?, ?, ?, ?)",
    ).run("AUTO_ACCEPT", 500, "F2290-001", "990001", "SIM01", "HVUT2290-V11");
  }
}

function saveFilingInternal(db: DatabaseSync, filing: ReturnFiling) {
  const payloadJson = JSON.stringify({
    displayReturnId: filing.displayReturnId,
    eFileMethod: filing.eFileMethod,
    thirdPartyAssigned: filing.thirdPartyAssigned,
    consentToDisclosure: filing.consentToDisclosure,
    priorYearSuspendedAllUnderLimit: filing.priorYearSuspendedAllUnderLimit,
    packageType: filing.packageType,
    additionalEmails: filing.additionalEmails,
    stampedPdfUrl: filing.stampedPdfUrl,
    submissionStatusDetails: filing.submissionStatusDetails,
    lines: filing.lines,
    serviceOrder: filing.serviceOrder,
    taxPayment: filing.taxPayment,
  });

  db.prepare(
    `INSERT OR REPLACE INTO filings (
      id, business_id, form_type, tax_year, first_used_month, address_change, final_return,
      amended_reason, status, irs_submission_id, mef_xml, rejection_code, rejection_message,
      pin_signature, total_tax_due, total_credits, net_tax_due, created_at, submitted_at, accepted_at, payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    filing.id,
    filing.businessId,
    filing.formType,
    filing.taxYear,
    filing.firstUsedMonth,
    filing.addressChange ? 1 : 0,
    filing.finalReturn ? 1 : 0,
    filing.amendedReason ?? null,
    filing.status,
    filing.irsSubmissionId ?? null,
    filing.mefXml ?? null,
    filing.rejectionCode ?? null,
    filing.rejectionMessage ?? null,
    filing.pinSignature ?? null,
    filing.totalTaxDue,
    filing.totalCredits,
    filing.netTaxDue,
    filing.createdAt,
    filing.submittedAt ?? null,
    filing.acceptedAt ?? null,
    payloadJson,
  );

  mirrorUpsertToSupabase("filings", {
    id: filing.id,
    business_id: filing.businessId,
    form_type: filing.formType,
    tax_year: filing.taxYear,
    first_used_month: filing.firstUsedMonth,
    address_change: filing.addressChange ? 1 : 0,
    final_return: filing.finalReturn ? 1 : 0,
    amended_reason: filing.amendedReason ?? null,
    status: filing.status,
    irs_submission_id: filing.irsSubmissionId ?? null,
    mef_xml: filing.mefXml ?? null,
    rejection_code: filing.rejectionCode ?? null,
    rejection_message: filing.rejectionMessage ?? null,
    pin_signature: filing.pinSignature ?? null,
    total_tax_due: filing.totalTaxDue,
    total_credits: filing.totalCredits,
    net_tax_due: filing.netTaxDue,
    created_at: filing.createdAt,
    submitted_at: filing.submittedAt ?? null,
    accepted_at: filing.acceptedAt ?? null,
    payload_json: payloadJson,
  });
}

function rowToFiling(row: Record<string, unknown>): ReturnFiling {
  const payload = JSON.parse(String(row.payload_json || "{}")) as {
    displayReturnId?: string;
    eFileMethod?: boolean;
    thirdPartyAssigned?: boolean;
    consentToDisclosure?: boolean;
    priorYearSuspendedAllUnderLimit?: boolean;
    packageType?: ReturnFiling["packageType"];
    additionalEmails?: string;
    stampedPdfUrl?: string;
    submissionStatusDetails?: string;
    lines?: ReturnFiling["lines"];
    serviceOrder?: ReturnFiling["serviceOrder"];
    taxPayment?: ReturnFiling["taxPayment"];
  };
  return {
    id: String(row.id),
    displayReturnId: payload.displayReturnId,
    businessId: String(row.business_id),
    formType: row.form_type as ReturnFiling["formType"],
    taxYear: String(row.tax_year),
    firstUsedMonth: Number(row.first_used_month),
    addressChange: Boolean(row.address_change),
    finalReturn: Boolean(row.final_return),
    eFileMethod: payload.eFileMethod ?? true,
    thirdPartyAssigned: payload.thirdPartyAssigned ?? false,
    consentToDisclosure: payload.consentToDisclosure ?? true,
    priorYearSuspendedAllUnderLimit: payload.priorYearSuspendedAllUnderLimit ?? false,
    packageType: payload.packageType,
    additionalEmails: payload.additionalEmails,
    amendedReason: row.amended_reason
      ? (String(row.amended_reason) as ReturnFiling["amendedReason"])
      : undefined,
    status: row.status as FilingStatus,
    irsSubmissionId: row.irs_submission_id ? String(row.irs_submission_id) : undefined,
    mefXml: row.mef_xml ? String(row.mef_xml) : undefined,
    rejectionCode: row.rejection_code ? String(row.rejection_code) : undefined,
    rejectionMessage: row.rejection_message ? String(row.rejection_message) : undefined,
    pinSignature: row.pin_signature ? String(row.pin_signature) : undefined,
    stampedPdfUrl: payload.stampedPdfUrl,
    submissionStatusDetails: payload.submissionStatusDetails,
    totalTaxDue: Number(row.total_tax_due),
    totalCredits: Number(row.total_credits),
    netTaxDue: Number(row.net_tax_due),
    createdAt: String(row.created_at),
    submittedAt: row.submitted_at ? String(row.submitted_at) : undefined,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : undefined,
    lines: payload.lines ?? [],
    serviceOrder: payload.serviceOrder,
    taxPayment: payload.taxPayment,
  };
}

function rowToUser(r: Record<string, unknown>): User {
  const meta = JSON.parse(String(r.metadata_json || "{}")) as Partial<User>;
  return {
    id: String(r.id),
    email: String(r.email),
    name: String(r.name),
    firstName: meta.firstName,
    lastName: meta.lastName,
    phone: meta.phone,
    password: meta.password,
    role: r.role as UserRole,
    mfaEnabled: Boolean(r.mfa_enabled),
    createdAt: String(r.created_at),
  };
}

function rowToBusiness(r: Record<string, unknown>): BusinessEntity {
  const meta = JSON.parse(String(r.metadata_json || "{}")) as Partial<BusinessEntity>;
  return {
    id: String(r.id),
    ownerUserId: String(r.owner_user_id),
    ein: String(r.ein),
    legalName: String(r.legal_name),
    nameControl: String(r.name_control),
    dba: r.dba ? String(r.dba) : undefined,
    businessType: meta.businessType ?? "LLC",
    addressLine1: String(r.address_line1),
    roomSuite: meta.roomSuite,
    city: String(r.city),
    otherCity: meta.otherCity,
    state: String(r.state),
    country: meta.country ?? "US",
    zip: String(r.zip),
    cellNumber: meta.cellNumber,
    pocName: meta.pocName,
    pocEmail: meta.pocEmail,
    pocPhone: meta.pocPhone,
    signingAuthorityName: String(r.signing_authority_name),
    signingAuthorityTitle: String(r.signing_authority_title),
    signingAuthorityEmail: meta.signingAuthorityEmail,
    phone: String(r.phone),
    thirdPartyDesignee: meta.thirdPartyDesignee,
  };
}

export function listUsers(): User[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM users").all() as Record<string, unknown>[];
  return rows.map(rowToUser);
}

export function createUser(user: User): User {
  const db = getDb();
  const metaJson = JSON.stringify({
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    password: user.password,
  });
  db.prepare(
    `INSERT OR REPLACE INTO users (id, email, name, role, mfa_enabled, created_at, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    user.id,
    user.email,
    user.name,
    user.role,
    user.mfaEnabled ? 1 : 0,
    user.createdAt,
    metaJson,
  );
  mirrorUpsertToSupabase("users", {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mfa_enabled: user.mfaEnabled ? 1 : 0,
    created_at: user.createdAt,
    metadata_json: metaJson,
  });
  return user;
}

export function listBusinesses(ownerUserId?: string): BusinessEntity[] {
  const db = getDb();
  const rows = (
    ownerUserId
      ? db.prepare("SELECT * FROM businesses WHERE owner_user_id = ?").all(ownerUserId)
      : db.prepare("SELECT * FROM businesses").all()
  ) as Record<string, unknown>[];
  return rows.map(rowToBusiness);
}

export function getBusinessById(id: string): BusinessEntity | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM businesses WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToBusiness(row) : null;
}

export function upsertBusiness(biz: BusinessEntity): BusinessEntity {
  const db = getDb();
  const metaJson = JSON.stringify({
    businessType: biz.businessType,
    country: biz.country,
    roomSuite: biz.roomSuite,
    otherCity: biz.otherCity,
    cellNumber: biz.cellNumber,
    pocName: biz.pocName,
    pocEmail: biz.pocEmail,
    pocPhone: biz.pocPhone,
    signingAuthorityEmail: biz.signingAuthorityEmail,
    thirdPartyDesignee: biz.thirdPartyDesignee,
  });
  db.prepare(
    `INSERT OR REPLACE INTO businesses (
      id, owner_user_id, ein, legal_name, name_control, dba, address_line1, city, state, zip,
      signing_authority_name, signing_authority_title, phone, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    biz.id,
    biz.ownerUserId,
    biz.ein,
    biz.legalName,
    biz.nameControl,
    biz.dba ?? null,
    biz.addressLine1,
    biz.city,
    biz.state,
    biz.zip,
    biz.signingAuthorityName,
    biz.signingAuthorityTitle,
    biz.phone,
    metaJson,
  );
  mirrorUpsertToSupabase("businesses", {
    id: biz.id,
    owner_user_id: biz.ownerUserId,
    ein: biz.ein,
    legal_name: biz.legalName,
    name_control: biz.nameControl,
    dba: biz.dba ?? null,
    address_line1: biz.addressLine1,
    city: biz.city,
    state: biz.state,
    zip: biz.zip,
    signing_authority_name: biz.signingAuthorityName,
    signing_authority_title: biz.signingAuthorityTitle,
    phone: biz.phone,
    metadata_json: metaJson,
  });
  return biz;
}

export function listVehicles(businessId?: string): Vehicle[] {
  const db = getDb();
  const rows = (
    businessId
      ? db.prepare("SELECT * FROM vehicles WHERE business_id = ?").all(businessId)
      : db.prepare("SELECT * FROM vehicles").all()
  ) as Record<string, unknown>[];

  return rows.map((r) => {
    const meta = r.metadata_json ? JSON.parse(String(r.metadata_json)) : {};
    return {
      id: String(r.id),
      businessId: String(r.business_id),
      vin: String(r.vin).toUpperCase(),
      originalVin: meta.originalVin ? String(meta.originalVin).toUpperCase() : undefined,
      vinHistory: Array.isArray(meta.vinHistory) ? meta.vinHistory : undefined,
      unitNumber: r.unit_number ? String(r.unit_number) : undefined,
      defaultWeightCategory: String(r.default_weight_category) as Vehicle["defaultWeightCategory"],
      isLogging: Boolean(r.is_logging),
      isAgricultural: Boolean(r.is_agricultural),
      status: String(r.status) as Vehicle["status"],
    };
  });
}

export function findVehicleByAnyVin(businessId: string, vin: string): Vehicle | undefined {
  const norm = vin.trim().toUpperCase();
  if (!norm) return undefined;
  const bizVehicles = listVehicles(businessId);
  return (
    bizVehicles.find((v) => v.vin.toUpperCase() === norm) ||
    bizVehicles.find((v) => v.originalVin?.toUpperCase() === norm) ||
    bizVehicles.find((v) =>
      v.vinHistory?.some(
        (h) => h.previousVin.toUpperCase() === norm || h.newVin.toUpperCase() === norm,
      ),
    )
  );
}

export function upsertVehicle(veh: Vehicle): Vehicle {
  const db = getDb();
  const normVin = veh.vin.trim().toUpperCase();
  const existing = findVehicleByAnyVin(veh.businessId, normVin);
  const targetId = existing ? existing.id : veh.id;
  const originalVin = veh.originalVin || existing?.originalVin;
  const vinHistory = veh.vinHistory || existing?.vinHistory;
  const activeVin = existing?.vinHistory?.length ? existing.vin : normVin;

  const metaJson = JSON.stringify({
    originalVin,
    vinHistory,
  });
  const unitVal = veh.unitNumber ?? existing?.unitNumber ?? null;
  const catVal = veh.defaultWeightCategory || existing?.defaultWeightCategory || "V";
  const logVal = (veh.isLogging ?? existing?.isLogging) ? 1 : 0;
  const agVal = (veh.isAgricultural ?? existing?.isAgricultural) ? 1 : 0;
  const statusVal = veh.status || existing?.status || "ACTIVE";

  db.prepare(
    `INSERT OR REPLACE INTO vehicles (id, business_id, vin, unit_number, default_weight_category, is_logging, is_agricultural, status, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    targetId,
    veh.businessId,
    activeVin,
    unitVal,
    catVal,
    logVal,
    agVal,
    statusVal,
    metaJson,
  );
  mirrorUpsertToSupabase("vehicles", {
    id: targetId,
    business_id: veh.businessId,
    vin: activeVin,
    unit_number: unitVal,
    default_weight_category: catVal,
    is_logging: logVal,
    is_agricultural: agVal,
    status: statusVal,
    metadata_json: metaJson,
  });
  return {
    ...veh,
    id: targetId,
    vin: activeVin,
    originalVin,
    vinHistory,
  };
}

export function applyVinCorrectionToVehicle(params: {
  businessId: string;
  previousVin: string;
  correctedVin: string;
  unitNumber?: string;
  weightCategory?: Vehicle["defaultWeightCategory"];
  isLogging?: boolean;
  isAgricultural?: boolean;
  filingId: string;
}): Vehicle {
  const db = getDb();
  const prevNorm = params.previousVin.trim().toUpperCase();
  const corrNorm = params.correctedVin.trim().toUpperCase();

  db.exec("BEGIN IMMEDIATE");
  try {
    const bizVehicles = listVehicles(params.businessId);
    const existing =
      bizVehicles.find((v) => v.vin.toUpperCase() === prevNorm) ||
      bizVehicles.find((v) => v.originalVin?.toUpperCase() === prevNorm) ||
      bizVehicles.find((v) =>
        v.vinHistory?.some(
          (h) => h.previousVin.toUpperCase() === prevNorm || h.newVin.toUpperCase() === prevNorm,
        ),
      );

    // If a duplicate record was somehow created for corrNorm, remove it before updating existing
    let deletedDupId: string | undefined;
    if (existing) {
      const dup = bizVehicles.find(
        (v) => v.id !== existing.id && v.vin.toUpperCase() === corrNorm,
      );
      if (dup) {
        db.prepare("DELETE FROM vehicles WHERE id = ?").run(dup.id);
        deletedDupId = dup.id;
      }
    }

    const targetId = existing ? existing.id : `veh-${params.businessId}-${corrNorm}`;
    const originalVin = existing?.originalVin || prevNorm;
    const history = [...(existing?.vinHistory || [])];
    const alreadyRecorded = history.some(
      (h) => h.filingId === params.filingId && h.newVin.toUpperCase() === corrNorm,
    );
    if (!alreadyRecorded) {
      history.push({
        previousVin: prevNorm,
        newVin: corrNorm,
        correctedAt: new Date().toISOString(),
        filingId: params.filingId,
      });
    }

    const updated: Vehicle = {
      id: targetId,
      businessId: params.businessId,
      vin: corrNorm,
      originalVin,
      vinHistory: history,
      unitNumber: params.unitNumber ?? existing?.unitNumber,
      defaultWeightCategory: params.weightCategory ?? existing?.defaultWeightCategory ?? "V",
      isLogging: params.isLogging ?? existing?.isLogging ?? false,
      isAgricultural: params.isAgricultural ?? existing?.isAgricultural ?? false,
      status: existing?.status ?? "ACTIVE",
    };

    const updatedMetaJson = JSON.stringify({
      originalVin: updated.originalVin,
      vinHistory: updated.vinHistory,
    });
    db.prepare(
      `INSERT OR REPLACE INTO vehicles (id, business_id, vin, unit_number, default_weight_category, is_logging, is_agricultural, status, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      updated.id,
      updated.businessId,
      updated.vin,
      updated.unitNumber ?? null,
      updated.defaultWeightCategory,
      updated.isLogging ? 1 : 0,
      updated.isAgricultural ? 1 : 0,
      updated.status,
      updatedMetaJson,
    );

    db.exec("COMMIT");
    if (deletedDupId) {
      mirrorDeleteToSupabase("vehicles", deletedDupId);
    }
    mirrorUpsertToSupabase("vehicles", {
      id: updated.id,
      business_id: updated.businessId,
      vin: updated.vin,
      unit_number: updated.unitNumber ?? null,
      default_weight_category: updated.defaultWeightCategory,
      is_logging: updated.isLogging ? 1 : 0,
      is_agricultural: updated.isAgricultural ? 1 : 0,
      status: updated.status,
      metadata_json: updatedMetaJson,
    });
    return updated;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listFilings(businessId?: string): ReturnFiling[] {
  const db = getDb();
  const rows = (
    businessId
      ? db.prepare("SELECT * FROM filings WHERE business_id = ? ORDER BY created_at DESC").all(businessId)
      : db.prepare("SELECT * FROM filings ORDER BY created_at DESC").all()
  ) as Record<string, unknown>[];
  return rows.map(rowToFiling);
}

export function getFilingById(id: string): ReturnFiling | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM filings WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToFiling(row) : null;
}

export function saveFiling(filing: ReturnFiling): ReturnFiling {
  const db = getDb();
  saveFilingInternal(db, filing);
  return filing;
}

export function getAcceptedVinsForBusinessTaxYear(
  businessId: string,
  taxYear: string,
  excludeFilingId?: string,
): string[] {
  const filings = listFilings(businessId).filter(
    (f) => f.taxYear === taxYear && f.status === "ACCEPTED" && f.id !== excludeFilingId,
  );
  const vins = new Set<string>();
  for (const f of filings) {
    for (const line of f.lines) {
      if (line.lineType === "TAXABLE" || line.lineType === "SUSPENDED") {
        vins.add(line.vin.toUpperCase());
      }
    }
  }
  return Array.from(vins);
}

export function getSimulatorConfig(): SimulatorConfig {
  const db = getDb();
  const row = db.prepare("SELECT * FROM simulator_config WHERE id = 1").get() as Record<string, unknown>;
  return {
    mode: row.mode as SimulatorConfig["mode"],
    simulatedDelayMs: Number(row.simulated_delay_ms),
    forcedRejectCode: String(row.forced_reject_code),
    efin: String(row.efin),
    etin: String(row.etin),
    softwareId: String(row.software_id),
  };
}

export function updateSimulatorConfig(partial: Partial<SimulatorConfig>): SimulatorConfig {
  const db = getDb();
  const current = getSimulatorConfig();
  const next: SimulatorConfig = {
    mode: partial.mode ?? current.mode,
    simulatedDelayMs: partial.simulatedDelayMs ?? current.simulatedDelayMs,
    forcedRejectCode: partial.forcedRejectCode ?? current.forcedRejectCode,
    efin: partial.efin ?? current.efin,
    etin: partial.etin ?? current.etin,
    softwareId: partial.softwareId ?? current.softwareId,
  };
  db.prepare(
    `UPDATE simulator_config
     SET mode = ?, simulated_delay_ms = ?, forced_reject_code = ?, efin = ?, etin = ?, software_id = ?
     WHERE id = 1`,
  ).run(next.mode, next.simulatedDelayMs, next.forcedRejectCode, next.efin, next.etin, next.softwareId);
  return next;
}

export function listNotifications(): NotificationLog[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50").all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    filingId: r.filing_id ? String(r.filing_id) : undefined,
    channel: r.channel as NotificationLog["channel"],
    recipient: String(r.recipient),
    subject: String(r.subject),
    body: String(r.body),
    attachmentUrl: r.attachment_url ? String(r.attachment_url) : undefined,
    read: Boolean(r.read),
    createdAt: String(r.created_at),
  }));
}

export function addNotification(
  entry: Omit<NotificationLog, "id" | "read" | "createdAt">,
): NotificationLog {
  const db = getDb();
  const notif: NotificationLog = {
    ...entry,
    id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO notifications (id, filing_id, channel, recipient, subject, body, attachment_url, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    notif.id,
    notif.filingId ?? null,
    notif.channel,
    notif.recipient,
    notif.subject,
    notif.body,
    notif.attachmentUrl ?? null,
    0,
    notif.createdAt,
  );
  mirrorUpsertToSupabase("notifications", {
    id: notif.id,
    filing_id: notif.filingId ?? "",
    channel: notif.channel,
    recipient: notif.recipient,
    subject: notif.subject,
    body: notif.body,
    attachment_url: notif.attachmentUrl ?? null,
    read: 0,
    created_at: notif.createdAt,
  });
  return notif;
}

export function markAllNotificationsRead() {
  const db = getDb();
  db.prepare("UPDATE notifications SET read = 1").run();
}

export function listAuditLogs(): AuditLog[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100").all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    actorRole: r.actor_role as UserRole,
    actorName: String(r.actor_name),
    action: String(r.action),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    details: String(r.details),
    createdAt: String(r.created_at),
  }));
}

export function addAuditLog(entry: Omit<AuditLog, "id" | "createdAt">) {
  const db = getDb();
  const id = `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_role, actor_name, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, entry.actorRole, entry.actorName, entry.action, entry.entityType, entry.entityId, entry.details, createdAt);
  mirrorUpsertToSupabase("audit_logs", {
    id,
    actor_role: entry.actorRole,
    actor_name: entry.actorName,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    details: entry.details,
    created_at: createdAt,
  });
}

let supabaseHydrated = false;

export async function hydrateFromSupabaseIfNeeded(): Promise<void> {
  if (supabaseHydrated || !isSupabaseConfigured()) return;
  supabaseHydrated = true;

  try {
    const db = getDb();
    const [users, businesses, vehicles, filings, notifications, auditLogs] = await Promise.all([
      fetchTableFromSupabase("users"),
      fetchTableFromSupabase("businesses"),
      fetchTableFromSupabase("vehicles"),
      fetchTableFromSupabase("filings"),
      fetchTableFromSupabase("notifications"),
      fetchTableFromSupabase("audit_logs"),
    ]);

    for (const u of users) {
      db.prepare(
        `INSERT OR REPLACE INTO users (id, email, name, role, mfa_enabled, created_at, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(u.id, u.email, u.name, u.role, u.mfa_enabled ?? 0, u.created_at, u.metadata_json ?? null);
    }
    for (const b of businesses) {
      db.prepare(
        `INSERT OR REPLACE INTO businesses (
          id, owner_user_id, ein, legal_name, name_control, dba, address_line1, city, state, zip,
          signing_authority_name, signing_authority_title, phone, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        b.id,
        b.owner_user_id,
        b.ein,
        b.legal_name,
        b.name_control,
        b.dba ?? null,
        b.address_line1,
        b.city,
        b.state,
        b.zip,
        b.signing_authority_name,
        b.signing_authority_title,
        b.phone,
        b.metadata_json ?? null,
      );
    }
    for (const v of vehicles) {
      db.prepare(
        `INSERT OR REPLACE INTO vehicles (
          id, business_id, vin, unit_number, default_weight_category, is_logging, is_agricultural, status, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        v.id,
        v.business_id,
        v.vin,
        v.unit_number ?? null,
        v.default_weight_category,
        v.is_logging ?? 0,
        v.is_agricultural ?? 0,
        v.status ?? "ACTIVE",
        v.metadata_json ?? null,
      );
    }
    for (const f of filings) {
      db.prepare(
        `INSERT OR REPLACE INTO filings (
          id, business_id, form_type, tax_year, first_used_month, address_change, final_return,
          amended_reason, status, irs_submission_id, mef_xml, rejection_code, rejection_message,
          pin_signature, total_tax_due, total_credits, net_tax_due, created_at, submitted_at,
          accepted_at, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        f.id,
        f.business_id,
        f.form_type,
        f.tax_year,
        f.first_used_month,
        f.address_change ?? 0,
        f.final_return ?? 0,
        f.amended_reason ?? null,
        f.status,
        f.irs_submission_id ?? null,
        f.mef_xml ?? null,
        f.rejection_code ?? null,
        f.rejection_message ?? null,
        f.pin_signature ?? null,
        f.total_tax_due ?? 0,
        f.total_credits ?? 0,
        f.net_tax_due ?? 0,
        f.created_at,
        f.submitted_at ?? null,
        f.accepted_at ?? null,
        f.payload_json ?? "{}",
      );
    }
    for (const n of notifications) {
      db.prepare(
        `INSERT OR REPLACE INTO notifications (id, filing_id, channel, recipient, subject, body, attachment_url, read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        n.id,
        n.filing_id ?? "",
        n.channel,
        n.recipient,
        n.subject,
        n.body,
        n.attachment_url ?? null,
        n.read ?? 0,
        n.created_at,
      );
    }
    for (const a of auditLogs) {
      db.prepare(
        `INSERT OR REPLACE INTO audit_logs (id, actor_role, actor_name, action, entity_type, entity_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(a.id, a.actor_role, a.actor_name, a.action, a.entity_type, a.entity_id, a.details, a.created_at);
    }
  } catch (err) {
    console.error("[Supabase] Hydration failed:", err);
  }
}

export function resetAndReseedDatabase() {
  const db = getDb();
  db.exec(`
    DELETE FROM notifications;
    DELETE FROM audit_logs;
    DELETE FROM filings;
    DELETE FROM vehicles;
    DELETE FROM businesses;
    DELETE FROM users;
    DELETE FROM simulator_config;
  `);
  seedIfEmpty(db);
}
