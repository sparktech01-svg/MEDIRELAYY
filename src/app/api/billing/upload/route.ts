import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

const MAX_INVOICE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function inferMimeAndExtension(file: File): { valid: boolean; mime: string; ext: string } {
  const nameLower = (file.name || "").toLowerCase();
  const mime = (file.type || "").toLowerCase();

  if (ALLOWED_MIME_TYPES.has(mime)) {
    const ext =
      mime === "application/pdf"
        ? "pdf"
        : mime === "image/png"
        ? "png"
        : mime === "image/webp"
        ? "webp"
        : "jpg";
    return { valid: true, mime, ext };
  }

  if (nameLower.endsWith(".pdf")) return { valid: true, mime: "application/pdf", ext: "pdf" };
  if (nameLower.endsWith(".png")) return { valid: true, mime: "image/png", ext: "png" };
  if (nameLower.endsWith(".jpg") || nameLower.endsWith(".jpeg")) {
    return { valid: true, mime: "image/jpeg", ext: "jpg" };
  }
  if (nameLower.endsWith(".webp")) return { valid: true, mime: "image/webp", ext: "webp" };

  return { valid: false, mime, ext: "" };
}

export async function POST(req: NextRequest) {
  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const rawMri = String(formData.get("medi_relay_id") || "").trim().toUpperCase();
    const billId = formData.get("bill_id") ? String(formData.get("bill_id")).trim() : null;

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "Invoice file is required." }, { status: 400 });
    }
    if (!rawMri) {
      return NextResponse.json(
        { ok: false, error: "Patient MediRelay ID is required for invoice upload." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_INVOICE_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Invoice file size must be between 1 byte and 10 MB." },
        { status: 400 }
      );
    }

    const typeCheck = inferMimeAndExtension(file);
    if (!typeCheck.valid) {
      return NextResponse.json(
        { ok: false, error: "Only PDF, PNG, JPG, or WEBP invoice attachments are allowed." },
        { status: 400 }
      );
    }

    const safeFileName = (file.name || `invoice.${typeCheck.ext}`)
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);

    const uniqueFolder = crypto.randomUUID();
    const storagePath = `${actor.actorId}/${rawMri}/${uniqueFolder}/${safeFileName}`;
    const bytes = await file.arrayBuffer();

    const { error: uploadErr } = await actor.supabase.storage
      .from("medical-invoices")
      .upload(storagePath, bytes, {
        contentType: typeCheck.mime,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { ok: false, error: `Storage upload failed: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const attachmentMeta = {
      file_name: safeFileName,
      file_path: storagePath,
      mime_type: typeCheck.mime,
      file_size: file.size,
    };

    if (billId) {
      const { data: rpcData, error: rpcErr } = await actor.supabase.rpc("attach_bill_invoice", {
        p_bill_id: billId,
        p_hospital_id: actor.actorId,
        p_file_name: safeFileName,
        p_file_path: storagePath,
        p_mime_type: typeCheck.mime,
        p_file_size: file.size,
        p_staff_name: actor.displayName,
      });

      if (rpcErr) {
        return NextResponse.json({ ok: false, error: rpcErr.message }, { status: 500 });
      }
      const rpc = (rpcData || {}) as { ok?: boolean; forbidden?: boolean; error?: string; attachment?: unknown };
      if (!rpc.ok) {
        return NextResponse.json(
          { ok: false, error: rpc.error || "Failed to attach invoice to bill." },
          { status: mapRpcFailureStatus(rpc.error || "", rpc) }
        );
      }
      return NextResponse.json({
        ok: true,
        attachment: rpc.attachment || attachmentMeta,
      });
    }

    return NextResponse.json({
      ok: true,
      attachment: attachmentMeta,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to upload invoice attachment.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
