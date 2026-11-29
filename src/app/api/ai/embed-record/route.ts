import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { medi_relay_id, content, source_table, source_id, metadata } = await req.json();

    if (!medi_relay_id || !content) {
      return NextResponse.json({ error: "Missing medi_relay_id or content" }, { status: 400 });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured" }, { status: 500 });
    }

    // Call Gemini Embeddings API (text-embedding-004, 768 dimensions)
    const resp = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: {
            parts: [{ text: content }],
          },
        }),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text();
      return NextResponse.json(
        { error: `Gemini Embedding API error: ${errText.slice(0, 150)}` },
        { status: 502 }
      );
    }

    const data = await resp.json();
    const values: number[] = data?.embedding?.values || [];

    if (!values || values.length === 0) {
      return NextResponse.json({ error: "Failed to generate embedding vector" }, { status: 500 });
    }

    // Insert into Supabase patient_record_embeddings table
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data: inserted, error: insertErr } = await supabase
      .from("patient_record_embeddings")
      .insert({
        medi_relay_id,
        source_table: source_table || "custom_record",
        source_id: source_id || null,
        content,
        embedding: values,
        metadata: metadata || {},
      })
      .select()
      .single();

    if (insertErr) {
      // If table doesn't exist yet, we still return success with vector so caller doesn't break
      return NextResponse.json({
        ok: true,
        embedding_generated: true,
        dimensions: values.length,
        saved_to_db: false,
        warning: insertErr.message,
      });
    }

    return NextResponse.json({
      ok: true,
      id: inserted.id,
      dimensions: values.length,
      saved_to_db: true,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error in embed-record";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
