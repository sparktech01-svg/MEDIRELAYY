import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

function isMigrationMissingError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    err.code === "42P01" ||
    Boolean(err.message?.includes("list_admission_conversations")) ||
    Boolean(err.message?.includes("create_patient_admission"))
  );
}

export async function GET(req: NextRequest) {
  const portalParam = req.nextUrl.searchParams.get("portal")?.toLowerCase();
  if (portalParam !== "patient" && portalParam !== "hospital") {
    return NextResponse.json(
      { ok: false, error: "Query parameter `portal` must be `patient` or `hospital`." },
      { status: 400 }
    );
  }

  const resolved = await resolvePortalActor(portalParam as PortalRole);
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const { data, error } = await actor.supabase.rpc("list_admission_conversations", {
    p_actor_role: actor.role,
    p_actor_id: actor.actorId,
  });

  if (error) {
    const missing = isMigrationMissingError(error);
    return NextResponse.json(
      {
        ok: false,
        migration_required: missing,
        error: missing
          ? "Run supabase/migrations/20261206_admission_chat.sql in Supabase SQL Editor first."
          : error.message,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    conversations?: unknown[];
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to list admission conversations." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    actor_role: actor.role,
    actor_id: actor.actorId,
    conversations: rpc.conversations || [],
  });
}

export async function POST(req: NextRequest) {
  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const requestedHospitalId = body.hospital_id ? String(body.hospital_id).trim().toUpperCase() : actor.actorId;
  if (requestedHospitalId !== actor.actorId) {
    return NextResponse.json(
      { ok: false, error: "Access denied: cannot register admissions for another hospital." },
      { status: 403 }
    );
  }

  const mediRelayId = String(body.medi_relay_id || "").trim().toUpperCase();
  const admissionCode = body.admission_code ? String(body.admission_code).trim().toUpperCase() : null;
  const admissionDate = body.admission_date ? String(body.admission_date).trim() : null;
  const expectedDischargeDate = body.expected_discharge_date
    ? String(body.expected_discharge_date).trim()
    : null;
  const notes = body.admission_notes ? String(body.admission_notes).trim() : null;
  const staffName = body.admitted_by_staff
    ? String(body.admitted_by_staff).trim()
    : actor.displayName;

  if (!mediRelayId) {
    return NextResponse.json(
      { ok: false, error: "Patient MediRelay ID is required." },
      { status: 400 }
    );
  }

  if (admissionDate && expectedDischargeDate && expectedDischargeDate < admissionDate) {
    return NextResponse.json(
      { ok: false, error: "Expected discharge date cannot be earlier than admission date." },
      { status: 400 }
    );
  }

  const { data, error } = await actor.supabase.rpc("create_patient_admission", {
    p_hospital_id: actor.actorId,
    p_medi_relay_id: mediRelayId,
    p_admission_code: admissionCode || null,
    p_admission_date: admissionDate || new Date().toISOString().slice(0, 10),
    p_expected_discharge_date: expectedDischargeDate || null,
    p_notes: notes,
    p_staff_name: staffName,
  });

  if (error) {
    const missing = isMigrationMissingError(error);
    return NextResponse.json(
      {
        ok: false,
        migration_required: missing,
        error: missing
          ? "Run supabase/migrations/20261206_admission_chat.sql in Supabase SQL Editor first."
          : error.message,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    admission?: Record<string, unknown>;
    conversation?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Failed to register patient admission." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      admission: rpc.admission,
      conversation: rpc.conversation,
    },
    { status: 201 }
  );
}
