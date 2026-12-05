import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ ok: false, error: "Admission ID is required." }, { status: 400 });
  }

  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const body = await req.json().catch(() => ({}));
  const actualDischargeDate = body?.actual_discharge_date
    ? String(body.actual_discharge_date).trim()
    : new Date().toISOString().slice(0, 10);

  const { data, error } = await actor.supabase.rpc("discharge_patient_admission", {
    p_admission_id: id,
    p_hospital_id: actor.actorId,
    p_actual_discharge_date: actualDischargeDate,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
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
      { ok: false, error: rpc.error || "Failed to mark patient discharged." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    admission: rpc.admission,
    conversation: rpc.conversation,
  });
}
