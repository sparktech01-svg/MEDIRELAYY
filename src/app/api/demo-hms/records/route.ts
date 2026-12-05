import { NextRequest, NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";
import type { DemoHmsPatientPayload } from "@/lib/data/demo-hms-dataset";

export const dynamic = "force-dynamic";

interface HmsRpcResult {
  ok?: boolean;
  unauthorized?: boolean;
  error?: string;
  source_code?: string;
  source_system?: string;
  schema_version?: string;
  patient_count?: number;
  patients?: DemoHmsPatientPayload[];
}

export async function GET(req: NextRequest) {
  const headerKey =
    req.headers.get("x-hms-api-key") ||
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";

  if (!headerKey.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized: Missing HMS API key. Pass x-hms-api-key header.",
      },
      { status: 401 }
    );
  }

  const filterMri = req.nextUrl.searchParams.get("medi_relay_id")?.trim().toUpperCase() || null;

  try {
    const supabase = createStatelessSupabaseClient();
    const { data, error } = await supabase.rpc("fetch_hms_dataset_by_api_key", {
      p_api_key: headerKey.trim(),
      p_medi_relay_id: filterMri,
    });

    if (error) {
      const migrationMissing =
        error.code === "PGRST202" ||
        error.code === "42883" ||
        error.message?.includes("fetch_hms_dataset_by_api_key");

      return NextResponse.json(
        {
          ok: false,
          migration_required: migrationMissing,
          error: migrationMissing
            ? "Run supabase/migrations/20261206_supabase_hms_and_api_integration_datasets.sql in Supabase SQL Editor first."
            : error.message,
        },
        { status: migrationMissing ? 503 : 500 }
      );
    }

    const rpc = (data || {}) as HmsRpcResult;

    if (!rpc.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: rpc.error || "Unauthorized: Invalid HMS API key.",
        },
        { status: rpc.unauthorized ? 401 : 400 }
      );
    }

    const patients = Array.isArray(rpc.patients) ? rpc.patients : [];

    return NextResponse.json({
      ok: true,
      source_code: rpc.source_code,
      source_system: rpc.source_system,
      schema_version: rpc.schema_version,
      exported_at: new Date().toISOString(),
      patient_count: patients.length,
      patients,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to query HMS dataset from Supabase.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
