import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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
  const { data, error } = await actor.supabase.rpc("get_medical_bill_detail", {
    p_bill_id: id,
    p_actor_role: actor.role,
    p_actor_id: actor.actorId,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    bill?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to fetch bill details." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({ ok: true, bill: rpc.bill });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const paymentStatus = String(body.payment_status || "").trim();
  const amountPaid =
    body.amount_paid !== undefined && body.amount_paid !== null ? Number(body.amount_paid) : null;
  const paymentDate = body.payment_date ? String(body.payment_date).trim() : null;
  const paymentReference = body.payment_reference ? String(body.payment_reference).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;
  const staffName = body.staff_name ? String(body.staff_name).trim() : actor.displayName;

  if (!paymentStatus) {
    return NextResponse.json({ ok: false, error: "Payment status is required." }, { status: 400 });
  }

  const { data, error } = await actor.supabase.rpc("update_medical_bill_payment", {
    p_bill_id: id,
    p_hospital_id: actor.actorId,
    p_payment_status: paymentStatus,
    p_amount_paid: amountPaid !== null && Number.isFinite(amountPaid) ? amountPaid : null,
    p_payment_date: paymentDate || null,
    p_payment_reference: paymentReference,
    p_notes: notes,
    p_staff_name: staffName,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    bill?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Failed to update payment status." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({ ok: true, bill: rpc.bill });
}
