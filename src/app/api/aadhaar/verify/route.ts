import { NextRequest, NextResponse } from "next/server";
import {
  createStatelessSupabaseClient,
  lookupSimulatedAadhaarRecord,
  signVerificationToken,
} from "@/lib/server/simulated-aadhaar";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const demoAadhaarId = typeof body?.demo_aadhaar_id === "string" ? body.demo_aadhaar_id : "";

    if (!demoAadhaarId.trim()) {
      return NextResponse.json(
        { ok: false, error: "Please enter a 12-digit demo identity number." },
        { status: 400 }
      );
    }

    const supabase = createStatelessSupabaseClient();
    const result = await lookupSimulatedAadhaarRecord(supabase, demoAadhaarId);

    if (!result.found || !result.record || !result.hash) {
      return NextResponse.json(
        {
          ok: false,
          error:
            result.error ||
            "No matching demo identity record found. Please check the number and try again.",
        },
        { status: result.status }
      );
    }

    if (result.already_registered) {
      return NextResponse.json(
        {
          ok: false,
          already_registered: true,
          error: result.error,
        },
        { status: 409 }
      );
    }

    const verificationToken = signVerificationToken({
      hash: result.hash,
      record: result.record,
      exp: Date.now() + 30 * 60 * 1000,
    });

    return NextResponse.json({
      ok: true,
      message: "Simulated Aadhaar verification successful.",
      record: result.record,
      verification_token: verificationToken,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Database or network error while verifying demo identity.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
