import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

function isBillingMigrationMissing(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    err.code === "42P01" ||
    Boolean(err.message?.includes("list_medical_bills")) ||
    Boolean(err.message?.includes("create_medical_bill"))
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
  const { data, error } = await actor.supabase.rpc("list_medical_bills", {
    p_actor_role: actor.role,
    p_actor_id: actor.actorId,
  });

  if (error) {
    const missing = isBillingMigrationMissing(error);
    return NextResponse.json(
      {
        ok: false,
        migration_required: missing,
        error: missing
          ? "Run supabase/migrations/20261206_digital_medical_billing.sql in Supabase SQL Editor first."
          : error.message,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    bills?: unknown[];
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to load medical bills." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    actor_role: actor.role,
    actor_id: actor.actorId,
    bills: rpc.bills || [],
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

  const requestedHospitalId = body.hospital_id
    ? String(body.hospital_id).trim().toUpperCase()
    : actor.actorId;
  if (requestedHospitalId !== actor.actorId) {
    return NextResponse.json(
      { ok: false, error: "Access denied: cannot issue bills for another hospital." },
      { status: 403 }
    );
  }

  const mediRelayId = String(body.medi_relay_id || "").trim().toUpperCase();
  const billNumber = body.bill_number ? String(body.bill_number).trim().toUpperCase() : null;
  const billDate = body.bill_date ? String(body.bill_date).trim() : new Date().toISOString().slice(0, 10);
  const billCategory = String(body.bill_category || "Consultation").trim();
  const paymentStatus = String(body.payment_status || "Unpaid").trim();
  const amountPaid = body.amount_paid !== undefined && body.amount_paid !== null ? Number(body.amount_paid) : 0;
  const paymentDate = body.payment_date ? String(body.payment_date).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;
  const staffName = body.created_by_staff ? String(body.created_by_staff).trim() : actor.displayName;
  const items = Array.isArray(body.items) ? body.items : [];
  const attachment = body.attachment && typeof body.attachment === "object" ? body.attachment : null;

  if (!mediRelayId) {
    return NextResponse.json({ ok: false, error: "Patient MediRelay ID is required." }, { status: 400 });
  }

  if (items.length === 0) {
    return NextResponse.json(
      { ok: false, error: "At least one itemized charge is required." },
      { status: 400 }
    );
  }

  const { data, error } = await actor.supabase.rpc("create_medical_bill", {
    p_hospital_id: actor.actorId,
    p_medi_relay_id: mediRelayId,
    p_bill_number: billNumber || null,
    p_bill_date: billDate,
    p_bill_category: billCategory,
    p_payment_status: paymentStatus,
    p_amount_paid: Number.isFinite(amountPaid) ? amountPaid : 0,
    p_payment_date: paymentDate || null,
    p_notes: notes,
    p_staff_name: staffName,
    p_items: items,
    p_attachment: attachment,
  });

  if (error) {
    const missing = isBillingMigrationMissing(error);
    return NextResponse.json(
      {
        ok: false,
        migration_required: missing,
        error: missing
          ? "Run supabase/migrations/20261206_digital_medical_billing.sql in Supabase SQL Editor first."
          : error.message,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    bill?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Failed to create medical bill." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({ ok: true, bill: rpc.bill }, { status: 201 });
}
