import { NextRequest, NextResponse } from "next/server";
import { DEMO_HMS_API_KEY, DEMO_HMS_DATASET } from "@/lib/data/demo-hms-dataset";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const headerKey =
    req.headers.get("x-hms-api-key") ||
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";

  if (!headerKey || headerKey.trim() !== DEMO_HMS_API_KEY) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized: Missing or invalid HMS API key. Pass x-hms-api-key header.",
      },
      { status: 401 }
    );
  }

  const filterMri = req.nextUrl.searchParams.get("medi_relay_id")?.trim().toUpperCase();
  const patients = filterMri
    ? DEMO_HMS_DATASET.patients.filter((p) => p.medi_relay_id === filterMri)
    : DEMO_HMS_DATASET.patients;

  return NextResponse.json({
    ok: true,
    source_system: DEMO_HMS_DATASET.source_system,
    schema_version: DEMO_HMS_DATASET.schema_version,
    exported_at: new Date().toISOString(),
    patient_count: patients.length,
    patients,
  });
}
