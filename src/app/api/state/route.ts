import { NextRequest, NextResponse } from "next/server";
import { get, put } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BLOB_PATHNAME = "synergia-state.json";

declare global {
  var __synergiaServerState: Record<string, unknown> | undefined;
  var __synergiaWriteLock: Promise<void> | undefined;
}

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalThis.__synergiaWriteLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalThis.__synergiaWriteLock = prev.then(() => next);
  return prev.then(async () => {
    try {
      return await fn();
    } finally {
      release();
    }
  });
}

function mergeArrayByKey(
  serverArr: unknown,
  incomingArr: unknown,
  keyField: string
): unknown[] {
  const sList = Array.isArray(serverArr) ? serverArr : [];
  const iList = Array.isArray(incomingArr) ? incomingArr : [];
  const map = new Map<string, unknown>();
  for (const item of sList) {
    if (item && typeof item === "object" && keyField in item) {
      map.set(String((item as Record<string, unknown>)[keyField]).toLowerCase(), item);
    }
  }
  for (const item of iList) {
    if (item && typeof item === "object" && keyField in item) {
      map.set(String((item as Record<string, unknown>)[keyField]).toLowerCase(), item);
    }
  }
  return Array.from(map.values());
}

function mergeConcurrentStates(
  serverState: Record<string, unknown>,
  incomingState: Record<string, unknown>
): Record<string, unknown> {
  const mergedLogs = mergeArrayByKey(
    serverState.auditLogs,
    incomingState.auditLogs,
    "id"
  )
    .sort((a, b) => {
      const ta = String((a as Record<string, unknown>).timestamp ?? "");
      const tb = String((b as Record<string, unknown>).timestamp ?? "");
      return tb.localeCompare(ta);
    })
    .slice(0, 500);

  return {
    ...serverState,
    ...incomingState,
    groupFees: {
      ...((serverState.groupFees as Record<string, unknown>) ?? {}),
      ...((incomingState.groupFees as Record<string, unknown>) ?? {}),
    },
    applications: mergeArrayByKey(serverState.applications, incomingState.applications, "id"),
    forms: mergeArrayByKey(serverState.forms, incomingState.forms, "id"),
    athletes: mergeArrayByKey(serverState.athletes, incomingState.athletes, "athleteId"),
    systemUsers: mergeArrayByKey(serverState.systemUsers, incomingState.systemUsers, "username"),
    payments: mergeArrayByKey(serverState.payments, incomingState.payments, "id"),
    paymentNotifications: mergeArrayByKey(
      serverState.paymentNotifications,
      incomingState.paymentNotifications,
      "id"
    ),
    materialRequests: mergeArrayByKey(
      serverState.materialRequests,
      incomingState.materialRequests,
      "id"
    ),
    events: mergeArrayByKey(serverState.events, incomingState.events, "id"),
    eventNotifications: mergeArrayByKey(
      serverState.eventNotifications,
      incomingState.eventNotifications,
      "id"
    ),
    attendanceRecords: mergeArrayByKey(
      serverState.attendanceRecords,
      incomingState.attendanceRecords,
      "id"
    ),
    specialCredits: mergeArrayByKey(
      serverState.specialCredits,
      incomingState.specialCredits,
      "id"
    ),
    debitExpenses: mergeArrayByKey(
      serverState.debitExpenses,
      incomingState.debitExpenses,
      "id"
    ),
    specialCharges: mergeArrayByKey(
      serverState.specialCharges,
      incomingState.specialCharges,
      "id"
    ),
    zelleRequests: mergeArrayByKey(
      serverState.zelleRequests,
      incomingState.zelleRequests,
      "id"
    ),
    coachCarnets: mergeArrayByKey(
      serverState.coachCarnets,
      incomingState.coachCarnets,
      "id"
    ),
    dropRequests: mergeArrayByKey(
      serverState.dropRequests,
      incomingState.dropRequests,
      "id"
    ),
    yearEndPhotos: mergeArrayByKey(
      serverState.yearEndPhotos,
      incomingState.yearEndPhotos,
      "id"
    ),
    auditLogs: mergedLogs,
  };
}

async function getStoreFilePath(): Promise<string> {
  const localPath = path.join(process.cwd(), ".synergia-state.json");
  try {
    await fs.access(process.cwd(), fs.constants.W_OK);
    return localPath;
  } catch {
    return "/tmp/synergia-state.json";
  }
}

function migrateRenamedUsers(state: Record<string, unknown>): Record<string, unknown> {
  const renameList = (arr: unknown) =>
    Array.isArray(arr)
      ? arr.map((item) => {
          if (
            item &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).username === "string" &&
            String((item as Record<string, unknown>).username).trim().toLowerCase() === "tflores"
          ) {
            return { ...(item as Record<string, unknown>), username: "tsuchmolin" };
          }
          return item;
        })
      : arr;

  return {
    ...state,
    athletes: renameList(state.athletes),
    systemUsers: renameList(state.systemUsers),
  };
}

async function readStoredState(): Promise<Record<string, unknown> | null> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const blobRes = await get(BLOB_PATHNAME, {
        access: "private",
        useCache: false,
      });
      if (blobRes && blobRes.statusCode === 200 && blobRes.stream) {
        const raw = await new Response(blobRes.stream).text();
        if (raw.trim()) {
          const parsed = migrateRenamedUsers(
            JSON.parse(raw) as Record<string, unknown>
          );
          globalThis.__synergiaServerState = parsed;
          return parsed;
        }
      }
      return null;
    } catch {
      // Fallback to local/memory if blob is temporarily unreachable or not yet created
    }
  }

  if (globalThis.__synergiaServerState) {
    return migrateRenamedUsers(globalThis.__synergiaServerState);
  }
  try {
    const filePath = await getStoreFilePath();
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = migrateRenamedUsers(JSON.parse(raw) as Record<string, unknown>);
    globalThis.__synergiaServerState = parsed;
    return parsed;
  } catch {
    return null;
  }
}

async function writeStoredState(data: Record<string, unknown>): Promise<void> {
  globalThis.__synergiaServerState = data;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      await put(BLOB_PATHNAME, JSON.stringify(data), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      return;
    } catch {
      // Fallback to local filesystem if blob write fails
    }
  }
  try {
    const filePath = await getStoreFilePath();
    await fs.writeFile(filePath, JSON.stringify(data), "utf8");
  } catch {
    // Keep in-memory state even if filesystem is read-only
  }
}

export async function GET(req: NextRequest) {
  const state = await readStoredState();
  const clientVersionParam = req.nextUrl.searchParams.get("version");
  const serverVersion =
    state && typeof state._version === "number" ? state._version : 0;

  if (
    state &&
    clientVersionParam !== null &&
    Number(clientVersionParam) === serverVersion &&
    serverVersion > 0
  ) {
    return NextResponse.json(
      { unchanged: true, version: serverVersion },
      { headers: NO_CACHE_HEADERS }
    );
  }

  return NextResponse.json({ state }, { headers: NO_CACHE_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const rawState = ("state" in body ? body.state : body) as Record<
      string,
      unknown
    >;
    if (!rawState || typeof rawState !== "object") {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const baseVersion =
      typeof body.baseVersion === "number" ? body.baseVersion : undefined;

    const savedState = await withWriteLock(async () => {
      const current = await readStoredState();
      const currentVersion =
        current && typeof current._version === "number" ? current._version : 0;

      const resolved = migrateRenamedUsers(
        current &&
        currentVersion > 0 &&
        (baseVersion === undefined || baseVersion < currentVersion)
          ? mergeConcurrentStates(current, rawState)
          : rawState
      );

      const stamped: Record<string, unknown> = {
        ...resolved,
        _version: currentVersion + 1,
        _updatedAt: Date.now(),
      };
      await writeStoredState(stamped);
      return stamped;
    });

    return NextResponse.json(
      { ok: true, state: savedState },
      { headers: NO_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
