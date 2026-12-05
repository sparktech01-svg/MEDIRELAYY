import { NextRequest, NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const hospitalId = (req.nextUrl.searchParams.get("hospital_id") || "HOSP-001").trim().toUpperCase();
    const supabase = createStatelessSupabaseClient();

    // Fetch real clinical record counts belonging strictly to this hospital
    const [
      { count: consults },
      { count: labs },
      { count: rx },
      { count: imaging },
      integrationsRes,
    ] = await Promise.all([
      supabase.from("consultations").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("lab_reports").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("prescriptions").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("imaging_reports").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase
        .from("hospital_integrations")
        .select("*")
        .eq("hospital_id", hospitalId)
        .order("created_at", { ascending: false }),
    ]);

    const totalHospitalRecords = (consults || 0) + (labs || 0) + (rx || 0) + (imaging || 0);

    // If table doesn't exist yet before migration is run, return empty unconfigured list (never fake connected)
    if (integrationsRes.error) {
      return NextResponse.json({
        ok: true,
        hospital_id: hospitalId,
        table_ready: false,
        integrations: [],
        total_hospital_records: totalHospitalRecords,
      });
    }

    return NextResponse.json({
      ok: true,
      hospital_id: hospitalId,
      table_ready: true,
      integrations: integrationsRes.data || [],
      total_hospital_records: totalHospitalRecords,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load integrations.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const hospitalId = String(body?.hospital_id || "HOSP-001").trim().toUpperCase();
    const sourceName = String(body?.source_name || "").trim();
    const integrationType = String(body?.integration_type || "").trim();
    const endpointUrl = String(body?.endpoint_url || "").trim();

    if (!sourceName || !integrationType || !endpointUrl) {
      return NextResponse.json(
        { ok: false, error: "Source Name, Integration Type, and Endpoint URL are required." },
        { status: 400 }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(endpointUrl);
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        throw new Error("Invalid protocol");
      }
    } catch {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid HTTP or HTTPS connector endpoint URL." },
        { status: 400 }
      );
    }

    const supabase = createStatelessSupabaseClient();

    // Verify hospital exists in registry
    const { data: hospital } = await supabase
      .from("hospitals")
      .select("hospital_id")
      .eq("hospital_id", hospitalId)
      .maybeSingle();

    if (!hospital) {
      return NextResponse.json({ ok: false, error: "Hospital ID not found." }, { status: 404 });
    }

    const [{ count: cCount }, { count: lCount }] = await Promise.all([
      supabase.from("consultations").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("lab_reports").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
    ]);

    const syncedCount = (cCount || 0) + (lCount || 0);
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from("hospital_integrations")
      .insert({
        hospital_id: hospitalId,
        source_name: sourceName,
        integration_type: integrationType,
        endpoint_url: parsedUrl.toString(),
        status: "connected",
        records_synced: syncedCount,
        last_sync_at: nowIso,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          table_missing: error.code === "42P01" || error.code === "PGRST205",
          error: error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, integration: data }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to configure connector.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const id = String(body?.id || "").trim();
    const hospitalId = String(body?.hospital_id || "HOSP-001").trim().toUpperCase();

    if (!id) {
      return NextResponse.json({ ok: false, error: "Integration id is required." }, { status: 400 });
    }

    const supabase = createStatelessSupabaseClient();

    const [{ count: cCount }, { count: lCount }, { count: pCount }, { count: iCount }] = await Promise.all([
      supabase.from("consultations").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("lab_reports").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("prescriptions").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
      supabase.from("imaging_reports").select("*", { count: "exact", head: true }).eq("hospital_id", hospitalId),
    ]);

    const totalSynced = (cCount || 0) + (lCount || 0) + (pCount || 0) + (iCount || 0);
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from("hospital_integrations")
      .update({
        status: "connected",
        records_synced: totalSynced,
        last_sync_at: nowIso,
      })
      .eq("id", id)
      .eq("hospital_id", hospitalId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, integration: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to refresh synchronization.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
