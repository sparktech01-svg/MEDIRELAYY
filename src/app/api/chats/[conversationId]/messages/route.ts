import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor, type PortalRole } from "@/lib/server/admission-auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await context.params;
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
  const { data, error } = await actor.supabase.rpc("get_admission_chat_messages", {
    p_conversation_id: conversationId,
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
    conversation?: Record<string, unknown>;
    messages?: unknown[];
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to load messages." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    conversation: rpc.conversation,
    messages: rpc.messages || [],
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await context.params;
  const body = await req.json().catch(() => null);
  const portalParam = String(body?.portal || req.nextUrl.searchParams.get("portal") || "").toLowerCase();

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
  const messageText = String(body?.message_text || "").trim();
  const senderName = body?.sender_name ? String(body.sender_name).trim() : actor.displayName;

  if (!messageText) {
    return NextResponse.json({ ok: false, error: "Message text cannot be empty." }, { status: 400 });
  }

  const { data, error } = await actor.supabase.rpc("send_admission_chat_message", {
    p_conversation_id: conversationId,
    p_sender_role: actor.role,
    p_sender_actor_id: actor.actorId,
    p_sender_name: senderName,
    p_message_text: messageText,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    closed?: boolean;
    error?: string;
    message?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      {
        ok: false,
        closed: Boolean(rpc.closed),
        error: rpc.error || "Unable to send message.",
      },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  return NextResponse.json({
    ok: true,
    message: rpc.message,
  });
}
