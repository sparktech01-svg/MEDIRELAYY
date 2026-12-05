import { NextRequest, NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";
import { fetchAndSyncFromHmsEndpoint, maskApiKey } from "@/lib/server/hms-sync";

export const dynamic = "force-dynamic";

function sanitizeIntegrationRow(row: Record<string, unknown>) {
  const { api_key, ...rest } = row;
  return {
    ...rest,
    api_key_masked:
      (rest.api_key_masked as string | null) ||
      (typeof api_key === "string" ? maskApiKey(api_key) : null),
  };
}

export async function GET(req: NextRequest) {
  try {
    const hospitalId = (req.nextUrl.searchParams.get("hospital_id") || "HOSP-001").trim().toUpperCase();
    const supabase = createStatelessSupabaseClient();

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
      integrations: (integrationsRes.data || []).map((row) =>
        sanitizeIntegrationRow(row as Record<string, unknown>)
      ),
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
    const apiKey = String(body?.api_key || "").trim();

    if (!sourceName || !integrationType || !endpointUrl) {
      return NextResponse.json(
        { ok: false, error: "Source Name, Integration Type, and Endpoint URL are required." },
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

    // Actually fetch & sync records from the external HMS API endpoint
    let syncResult;
    try {
      syncResult = await fetchAndSyncFromHmsEndpoint({
        supabase,
        hospitalId,
        endpointUrl,
        apiKey,
        origin: req.nextUrl.origin,
      });
    } catch (syncErr: unknown) {
      const msg = syncErr instanceof Error ? syncErr.message : "Failed to fetch from HMS endpoint.";
      return NextResponse.json({ ok: false, error: msg }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const maskedKey = maskApiKey(apiKey);

    let insertRes = await supabase
      .from("hospital_integrations")
      .insert({
        hospital_id: hospitalId,
        source_name: sourceName,
        integration_type: integrationType,
        endpoint_url: endpointUrl,
        api_key: apiKey || null,
        api_key_masked: maskedKey,
        synced_patient_ids: syncResult.syncedPatientIds,
        status: "connected",
        records_synced: syncResult.syncedRecordsCount,
        last_sync_at: nowIso,
      })
      .select("*")
      .single();

    // Fallback if 20261205_hospital_integrations_api_key.sql hasn't been applied yet
    if (insertRes.error && insertRes.error.message?.includes("column")) {
      insertRes = await supabase
        .from("hospital_integrations")
        .insert({
          hospital_id: hospitalId,
          source_name: sourceName,
          integration_type: integrationType,
          endpoint_url: endpointUrl,
          status: "connected",
          records_synced: syncResult.syncedRecordsCount,
          last_sync_at: nowIso,
        })
        .select("*")
        .single();
    }

    if (insertRes.error) {
      return NextResponse.json(
        {
          ok: false,
          table_missing:
            insertRes.error.code === "42P01" || insertRes.error.code === "PGRST205",
          error: insertRes.error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        integration: sanitizeIntegrationRow(insertRes.data as Record<string, unknown>),
        sync_result: syncResult,
      },
      { status: 201 }
    );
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
    const overrideApiKey = body?.api_key ? String(body.api_key).trim() : null;

    if (!id) {
      return NextResponse.json({ ok: false, error: "Integration id is required." }, { status: 400 });
    }

    const supabase = createStatelessSupabaseClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("hospital_integrations")
      .select("*")
      .eq("id", id)
      .eq("hospital_id", hospitalId)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ ok: false, error: "Integration connector not found." }, { status: 404 });
    }

    const endpointUrl = existing.endpoint_url || "/api/demo-hms/records";
    const apiKeyToUse = overrideApiKey || existing.api_key || "";

    let syncResult;
    try {
      syncResult = await fetchAndSyncFromHmsEndpoint({
        supabase,
        hospitalId,
        endpointUrl,
        apiKey: apiKeyToUse,
        origin: req.nextUrl.origin,
      });
    } catch (syncErr: unknown) {
      const msg = syncErr instanceof Error ? syncErr.message : "Sync failed.";
      await supabase
        .from("hospital_integrations")
        .update({ status: "error" })
        .eq("id", id)
        .eq("hospital_id", hospitalId);
      return NextResponse.json({ ok: false, error: msg }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("hospital_integrations")
      .update({
        status: "connected",
        records_synced: syncResult.syncedRecordsCount,
        last_sync_at: nowIso,
      })
      .eq("id", id)
      .eq("hospital_id", hospitalId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      integration: sanitizeIntegrationRow(data as Record<string, unknown>),
      sync_result: syncResult,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to refresh synchronization.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
