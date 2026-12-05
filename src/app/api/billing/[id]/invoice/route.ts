import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const portalParam = req.nextUrl.searchParams.get("portal")?.toLowerCase();
  const attachmentId = req.nextUrl.searchParams.get("attachmentId")?.trim() || null;
  const download = req.nextUrl.searchParams.get("download") === "1";
  const mode = req.nextUrl.searchParams.get("mode")?.toLowerCase();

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
    bill?: {
      attachments?: Array<{
        id: string;
        file_name: string;
        file_path: string;
        mime_type: string;
      }>;
    };
  };

  if (!rpc.ok || !rpc.bill) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Access denied." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  const attachments = rpc.bill.attachments || [];
  const target = attachmentId
    ? attachments.find((a) => a.id === attachmentId)
    : attachments[0];

  if (!target) {
    return NextResponse.json(
      { ok: false, error: "Invoice attachment not found for this bill." },
      { status: 404 }
    );
  }

  if (mode === "signed_url") {
    const { data: signed, error: signErr } = await actor.supabase.storage
      .from("medical-invoices")
      .createSignedUrl(target.file_path, 120, {
        download: download ? target.file_name : false,
      });

    if (signErr || !signed?.signedUrl) {
      return NextResponse.json(
        { ok: false, error: signErr?.message || "Failed to generate signed invoice URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      signed_url: signed.signedUrl,
      file_name: target.file_name,
      mime_type: target.mime_type,
      expires_in: 120,
    });
  }

  const { data: fileBlob, error: dlErr } = await actor.supabase.storage
    .from("medical-invoices")
    .download(target.file_path);

  if (dlErr || !fileBlob) {
    return NextResponse.json(
      { ok: false, error: dlErr?.message || "Unable to retrieve private invoice file." },
      { status: 500 }
    );
  }

  const buf = await fileBlob.arrayBuffer();
  const disposition = download ? "attachment" : "inline";

  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": target.mime_type || "application/octet-stream",
      "Content-Disposition": `${disposition}; filename="${target.file_name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
