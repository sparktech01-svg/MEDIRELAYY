import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!identifier || !password) {
      return NextResponse.json(
        { ok: false, error: "MediRelay ID (or email) and password are required." },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const isMediRelayId = /^MR-/i.test(identifier);

    // Resolve patient by MediRelay ID or email
    const { data: patient, error: lookupError } = isMediRelayId
      ? await supabase
          .from("patients")
          .select("id, medi_relay_id, email, full_name, auth_user_id")
          .ilike("medi_relay_id", identifier.toUpperCase())
          .maybeSingle()
      : await supabase
          .from("patients")
          .select("id, medi_relay_id, email, full_name, auth_user_id")
          .eq("email", identifier.toLowerCase())
          .maybeSingle();

    if (lookupError || !patient || !patient.email) {
      return NextResponse.json(
        { ok: false, error: "Invalid MediRelay ID/email or password." },
        { status: 401 }
      );
    }

    // Authenticate using existing Supabase Auth password verification
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: patient.email.toLowerCase(),
      password,
    });

    if (authError) {
      // Preserve existing fallback ONLY for pre-seeded demo accounts (@demo.health without auth_user_id)
      const isSeededDemoAccount =
        patient.email.endsWith("@demo.health") && !patient.auth_user_id && password === "Patient@123";

      if (isSeededDemoAccount) {
        const response = NextResponse.json({
          ok: true,
          medi_relay_id: patient.medi_relay_id,
          full_name: patient.full_name,
          mode: "demo_fallback",
        });
        response.cookies.set("medirelay_patient_mri", patient.medi_relay_id, {
          path: "/",
          maxAge: 86400,
          sameSite: "lax",
        });
        return response;
      }

      if (authError.status === 429) {
        return NextResponse.json(
          { ok: false, error: "Supabase sign-in rate limit reached. Please wait a moment before trying again." },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { ok: false, error: "Invalid MediRelay ID/email or password." },
        { status: 401 }
      );
    }

    const mri = patient.medi_relay_id || authData.user?.user_metadata?.medi_relay_id;
    const response = NextResponse.json({
      ok: true,
      medi_relay_id: mri,
      full_name: patient.full_name,
      mode: "supabase_auth",
    });

    if (mri) {
      response.cookies.set("medirelay_patient_mri", mri, {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });
    }

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to sign in.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
