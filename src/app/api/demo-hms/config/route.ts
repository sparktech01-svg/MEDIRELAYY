import { NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";
import type { DemoHmsConnectorConfig } from "@/lib/data/demo-hms-dataset";

export const dynamic = "force-dynamic";

interface DemoConfigRpcResult {
  ok?: boolean;
  error?: string;
  connector?: DemoHmsConnectorConfig;
}

export async function GET() {
  try {
    const supabase = createStatelessSupabaseClient();
    const { data, error } = await supabase.rpc("get_demo_hms_connector_config");

    if (error) {
      const migrationMissing =
        error.code === "PGRST202" ||
        error.code === "42883" ||
        error.message?.includes("get_demo_hms_connector_config");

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

    const rpc = (data || {}) as DemoConfigRpcResult;
    if (!rpc.ok || !rpc.connector) {
      return NextResponse.json(
        {
          ok: false,
          error: rpc.error || "No active demo HMS connector configured in Supabase.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      connector: rpc.connector,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load HMS connector config from Supabase.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
