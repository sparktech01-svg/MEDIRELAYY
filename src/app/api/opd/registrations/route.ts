import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";
import { OPD_PREDICTOR_MODEL_VERSION, recalculateDoctorQueue } from "@/lib/server/opd-predictor";

export const dynamic = "force-dynamic";

function isOpdMigrationMissing(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    err.code === "42P01" ||
    Boolean(err.message?.includes("get_patient_opd_registrations")) ||
    Boolean(err.message?.includes("get_hospital_opd_dashboard")) ||
    Boolean(err.message?.includes("register_opd_token_atomic"))
  );
}

export async function GET(req: NextRequest) {
  const portalParam = req.nextUrl.searchParams.get("portal")?.toLowerCase();
  const queueDate = req.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);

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

  if (actor.role === "patient") {
    const { data, error } = await actor.supabase.rpc("get_patient_opd_registrations", {
      p_medi_relay_id: actor.actorId,
      p_queue_date: queueDate,
    });

    if (error) {
      const missing = isOpdMigrationMissing(error);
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

    const rpc = (data || {}) as {
      ok?: boolean;
      forbidden?: boolean;
      error?: string;
      registrations?: unknown[];
    };

    if (!rpc.ok) {
      return NextResponse.json(
        { ok: false, error: rpc.error || "Unable to fetch patient OPD tokens." },
        { status: mapRpcFailureStatus(rpc.error || "", rpc) }
      );
    }

    return NextResponse.json({
      ok: true,
      model_version: OPD_PREDICTOR_MODEL_VERSION,
      registrations: rpc.registrations || [],
    });
  }

  const { data, error } = await actor.supabase.rpc("get_hospital_opd_dashboard", {
    p_hospital_id: actor.actorId,
    p_queue_date: queueDate,
  });

  if (error) {
    const missing = isOpdMigrationMissing(error);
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

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    queue_date?: string;
    registrations?: unknown[];
    history_stats?: unknown[];
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to load hospital OPD queues." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    model_version: OPD_PREDICTOR_MODEL_VERSION,
    queue_date: rpc.queue_date,
    registrations: rpc.registrations || [],
    history_stats: rpc.history_stats || [],
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const portalParam = String(body?.portal || "").toLowerCase();

  if (portalParam !== "patient" && portalParam !== "hospital") {
    return NextResponse.json(
      { ok: false, error: "`portal` must be `patient` or `hospital`." },
      { status: 400 }
    );
  }

  const resolved = await resolvePortalActor(portalParam as PortalRole);
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const hospitalId = String(
    actor.role === "hospital" ? actor.actorId : body?.hospital_id || ""
  )
    .trim()
    .toUpperCase();
  const doctorId = String(body?.doctor_id || "").trim();
  const mediRelayId = String(
    actor.role === "patient" ? actor.actorId : body?.medi_relay_id || ""
  )
    .trim()
    .toUpperCase();
  const priorityType = String(body?.priority_type || "normal").trim().toLowerCase();
  const chiefComplaint = body?.chief_complaint ? String(body.chief_complaint).trim() : null;
  const queueDate = body?.queue_date
    ? String(body.queue_date).trim()
    : new Date().toISOString().slice(0, 10);

  if (!hospitalId || !doctorId || !mediRelayId) {
    return NextResponse.json(
      { ok: false, error: "Hospital, Doctor, and Patient MediRelay ID are required." },
      { status: 400 }
    );
  }

  const { data, error } = await actor.supabase.rpc("register_opd_token_atomic", {
    p_actor_role: actor.role,
    p_actor_id: actor.actorId,
    p_hospital_id: hospitalId,
    p_doctor_id: doctorId,
    p_medi_relay_id: mediRelayId,
    p_priority_type: priorityType,
    p_chief_complaint: chiefComplaint,
    p_queue_date: queueDate,
  });

  if (error) {
    const missing = isOpdMigrationMissing(error);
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

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    registration?: { id: string; doctor_id: string; queue_date: string };
  };

  if (!rpc.ok || !rpc.registration) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to register OPD token." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  const prediction = await recalculateDoctorQueue({
    supabase: actor.supabase,
    doctorId: rpc.registration.doctor_id,
    queueDate: rpc.registration.queue_date,
    triggerReason: "registration",
    triggeredRegistrationId: rpc.registration.id,
  });

  return NextResponse.json(
    {
      ok: true,
      registration: rpc.registration,
      prediction,
    },
    { status: 201 }
  );
}
