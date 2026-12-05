import { NextRequest, NextResponse } from "next/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";
import { fetchAndSyncFromHmsEndpoint, maskApiKey } from "@/lib/server/hms-sync";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const address = String(body.address || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();
    const pinCode = String(body.pin_code || "").trim();
    const password = String(body.password || "");

    // Optional HMS Integration during registration
    const connectHms = Boolean(body.connect_hms);
    const sourceName = String(body.source_name || `${name} HMS`).trim();
    const integrationType = String(body.integration_type || "REST API Integration").trim();
    const endpointUrl = String(body.endpoint_url || "").trim();
    const apiKey = String(body.api_key || "").trim();

    if (name.length < 3) {
      return NextResponse.json({ ok: false, error: "Hospital name must be at least 3 characters." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ ok: false, error: "Please enter a valid hospital email address." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ ok: false, error: "Password must be at least 8 characters." }, { status: 400 });
    }
    if (!state || !city) {
      return NextResponse.json({ ok: false, error: "State and District are required." }, { status: 400 });
    }

    const supabase = createStatelessSupabaseClient();

    // Generate next unique HOSP-XXX ID
    const { data: existingHospitals } = await supabase
      .from("hospitals")
      .select("hospital_id");

    let maxNum = 2;
    if (existingHospitals && existingHospitals.length > 0) {
      for (const h of existingHospitals) {
        const m = String(h.hospital_id || "").match(/HOSP-(\d+)/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
    }
    const nextNum = maxNum + 1;
    const hospitalId = `HOSP-${String(nextNum).padStart(3, "0")}`;

    // Insert hospital record
    const { data: hospital, error: hospErr } = await supabase
      .from("hospitals")
      .insert({
        hospital_id: hospitalId,
        name,
        address: address || `${city}, ${state}`,
        city,
        state,
        pin_code: pinCode || null,
        phone: phone || null,
        email,
      })
      .select("*")
      .single();

    if (hospErr || !hospital) {
      return NextResponse.json(
        { ok: false, error: hospErr?.message || "Failed to register hospital." },
        { status: 500 }
      );
    }

    // Best-effort Supabase Auth signup (graceful on 429 rate limits)
    await supabase.auth
      .signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
            hospital_id: hospitalId,
            role: "hospital",
          },
        },
      })
      .catch(() => null);

    let syncResult = null;
    let integrationRow = null;
    let integrationWarning: string | null = null;

    // If HMS endpoint provided during registration, connect & sync immediately
    if (connectHms && endpointUrl) {
      try {
        syncResult = await fetchAndSyncFromHmsEndpoint({
          supabase,
          hospitalId,
          endpointUrl,
          apiKey,
          origin: req.nextUrl.origin,
        });

        const nowIso = new Date().toISOString();
        let ins = await supabase
          .from("hospital_integrations")
          .insert({
            hospital_id: hospitalId,
            source_name: sourceName,
            integration_type: integrationType,
            endpoint_url: endpointUrl,
            api_key: apiKey || null,
            api_key_masked: maskApiKey(apiKey),
            synced_patient_ids: syncResult.syncedPatientIds,
            status: "connected",
            records_synced: syncResult.syncedRecordsCount,
            last_sync_at: nowIso,
          })
          .select("*")
          .single();

        if (ins.error && ins.error.message?.includes("column")) {
          ins = await supabase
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

        if (!ins.error) {
          integrationRow = ins.data;
        }
      } catch (syncErr: unknown) {
        integrationWarning =
          syncErr instanceof Error
            ? syncErr.message
            : "Hospital registered, but HMS sync failed. You can retry from Data Integration.";
      }
    }

    return NextResponse.json(
      {
        ok: true,
        hospital,
        sync_result: syncResult,
        integration: integrationRow,
        integration_warning: integrationWarning,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Hospital registration failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
