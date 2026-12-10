import { NextResponse } from "next/server";
import {
  createUser,
  getSimulatorConfig,
  hydrateFromSupabaseIfNeeded,
  listAuditLogs,
  listBusinesses,
  listFilings,
  listNotifications,
  listUsers,
  listVehicles,
  saveFiling,
  upsertBusiness,
  upsertVehicle,
} from "@/lib/hvut/db";
import { BusinessEntity, ReturnFiling, User, Vehicle } from "@/lib/adapters/types";
import { getSessionFromRequest, sanitizeUser } from "@/lib/hvut/security";

export const dynamic = "force-dynamic";

function buildBootstrapPayload(session: ReturnType<typeof getSessionFromRequest>) {
  if (!session) {
    return {
      users: [],
      businesses: [],
      vehicles: [],
      filings: [],
      notifications: [],
      auditLogs: [],
      simulatorConfig: getSimulatorConfig(),
    };
  }

  const allUsers = listUsers().map(sanitizeUser);
  const allBusinesses = listBusinesses();
  const allVehicles = listVehicles();
  const allFilings = listFilings();
  const allNotifications = listNotifications();

  if (session.role === "ADMIN" || session.role === "CPA") {
    return {
      users: allUsers,
      businesses: allBusinesses,
      vehicles: allVehicles,
      filings: allFilings,
      notifications: allNotifications,
      auditLogs: listAuditLogs(),
      simulatorConfig: getSimulatorConfig(),
    };
  }

  const ownedBusinesses = allBusinesses.filter((b) => b.ownerUserId === session.userId);
  const ownedBizIds = new Set(ownedBusinesses.map((b) => b.id));
  const ownedFilings = allFilings.filter((f) => ownedBizIds.has(f.businessId));
  const ownedFilingIds = new Set(ownedFilings.map((f) => f.id));

  return {
    users: allUsers.filter((u) => u.id === session.userId),
    businesses: ownedBusinesses,
    vehicles: allVehicles.filter((v) => ownedBizIds.has(v.businessId)),
    filings: ownedFilings,
    notifications: allNotifications.filter((n) => !n.filingId || ownedFilingIds.has(n.filingId)),
    auditLogs: [],
    simulatorConfig: getSimulatorConfig(),
  };
}

export async function GET(request: Request) {
  await hydrateFromSupabaseIfNeeded();
  const session = getSessionFromRequest(request);
  return NextResponse.json(buildBootstrapPayload(session));
}

export async function POST(request: Request) {
  await hydrateFromSupabaseIfNeeded();
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(buildBootstrapPayload(null));
  }
  try {
    const body = (await request.json().catch(() => ({}))) as {
      users?: User[];
      businesses?: BusinessEntity[];
      vehicles?: Vehicle[];
      filings?: ReturnFiling[];
    };

    const existingUserIds = new Set(listUsers().map((u) => u.id));
    for (const u of body.users ?? []) {
      if (u?.id === session.userId && u.email && !existingUserIds.has(u.id)) {
        createUser(u);
        existingUserIds.add(u.id);
      }
    }

    const existingBizIds = new Set(listBusinesses().map((b) => b.id));
    for (const b of body.businesses ?? []) {
      if (
        b?.id &&
        b.ein &&
        b.legalName &&
        !existingBizIds.has(b.id) &&
        (session.role === "ADMIN" || b.ownerUserId === session.userId)
      ) {
        upsertBusiness(b);
        existingBizIds.add(b.id);
      }
    }

    const allowedBizIds = new Set(
      listBusinesses()
        .filter((b) => session.role === "ADMIN" || b.ownerUserId === session.userId)
        .map((b) => b.id),
    );

    const existingVehicleIds = new Set(listVehicles().map((v) => v.id));
    for (const v of body.vehicles ?? []) {
      if (v?.id && v.vin && !existingVehicleIds.has(v.id) && allowedBizIds.has(v.businessId)) {
        upsertVehicle(v);
        existingVehicleIds.add(v.id);
      }
    }

    const existingFilingIds = new Set(listFilings().map((f) => f.id));
    for (const f of body.filings ?? []) {
      if (f?.id && f.businessId && !existingFilingIds.has(f.id) && allowedBizIds.has(f.businessId)) {
        saveFiling(f);
        existingFilingIds.add(f.id);
      }
    }

    return NextResponse.json(buildBootstrapPayload(session));
  } catch {
    return NextResponse.json(buildBootstrapPayload(session));
  }
}
