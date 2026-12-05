import { NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createStatelessSupabaseClient();
    const { data, error } = await supabase.rpc("get_opd_directory");

    if (error) {
      const missing =
        error.code === "PGRST202" ||
        error.code === "42883" ||
        Boolean(error.message?.includes("get_opd_directory"));
      return NextResponse.json(
        {
          ok: false,
          migration_required: missing,
          error: missing
            ? "Run supabase/migrations/20261206_opd_queue_prediction.sql in Supabase SQL Editor first."
            : error.message,
        },
        { status: missing ? 503 : 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      hospitals: data?.hospitals || [],
      departments: data?.departments || [],
      doctors: data?.doctors || [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load OPD directory.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
