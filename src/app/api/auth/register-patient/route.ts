import { NextRequest, NextResponse } from "next/server";
import {
  createStatelessSupabaseClient,
  generateBackendMediRelayId,
  isDemoIdentityAlreadyRegistered,
  verifyVerificationToken,
} from "@/lib/server/simulated-aadhaar";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
    }

    const {
      verification_token,
      email,
      mobile_number,
      password,
      confirm_password,
      blood_group,
      emergency_contact_name,
      emergency_contact_relation,
      emergency_contact_number,
      emergency_info,
    } = body as Record<string, string | undefined>;

    // 1. Verify server-signed simulated Aadhaar verification token
    const verified = verifyVerificationToken(verification_token || "");
    if (!verified) {
      return NextResponse.json(
        {
          ok: false,
          error: "Simulated Aadhaar verification is missing or expired. Please click Fetch Details again.",
        },
        { status: 400 }
      );
    }

    // 2. Backend validation of user-provided fields
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanMobile = (mobile_number || "").trim();
    const cleanPassword = password || "";
    const cleanConfirmPassword = confirm_password || "";

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid 10-digit Indian mobile number (starts with 6-9)." },
        { status: 400 }
      );
    }

    if (cleanPassword.length < 8) {
      return NextResponse.json(
        { ok: false, error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (cleanPassword !== cleanConfirmPassword) {
      return NextResponse.json(
        { ok: false, error: "Password and Confirm Password do not match." },
        { status: 400 }
      );
    }

    const supabase = createStatelessSupabaseClient();
    const verifiedRecord = verified.record;

    // 3. Prevent duplicate demo identity registration
    const alreadyRegistered = await isDemoIdentityAlreadyRegistered(
      supabase,
      verifiedRecord.internal_patient_ref,
      verified.hash,
      verifiedRecord
    );

    if (alreadyRegistered) {
      return NextResponse.json(
        {
          ok: false,
          already_registered: true,
          error: "This demo identity is already registered with MediRelay. Duplicate registration is prevented.",
        },
        { status: 409 }
      );
    }

    // 4. Prevent duplicate email registration
    const { data: existingEmailPatient } = await supabase
      .from("patients")
      .select("id")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existingEmailPatient) {
      return NextResponse.json(
        { ok: false, error: "An account with this email address is already registered." },
        { status: 409 }
      );
    }

    // 5. Generate unique backend MediRelay ID (e.g., MR-2026-0001) & create Auth user
    let mri = await generateBackendMediRelayId(supabase, 0);

    const { data: authRes, error: authError } = await supabase.auth.signUp({
      email: cleanEmail,
      password: cleanPassword,
      options: {
        data: {
          full_name: verifiedRecord.full_name,
          medi_relay_id: mri,
          role: "patient",
          demo_internal_ref: verifiedRecord.internal_patient_ref,
        },
      },
    });

    if (authError) {
      if (authError.status === 429) {
        return NextResponse.json(
          {
            ok: false,
            error: "Authentication service rate limit reached. Please wait a moment and try again.",
          },
          { status: 429 }
        );
      }
      if (authError.message?.toLowerCase().includes("already registered")) {
        return NextResponse.json(
          { ok: false, error: "An account with this email address is already registered." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { ok: false, error: authError.message || "Failed to create patient authentication account." },
        { status: 400 }
      );
    }

    const basePayload = {
      auth_user_id: authRes?.user?.id || null,
      full_name: verifiedRecord.full_name,
      date_of_birth: verifiedRecord.date_of_birth,
      gender: verifiedRecord.gender,
      mobile_number: cleanMobile,
      email: cleanEmail,
      address: verifiedRecord.address,
      city: verifiedRecord.city || null,
      state: verifiedRecord.state || null,
      pin_code: verifiedRecord.pin_code || null,
      blood_group: blood_group || "O+",
      emergency_contact_name: (emergency_contact_name || "").trim() || null,
      emergency_contact_relation: (emergency_contact_relation || "").trim() || "Family",
      emergency_contact_number: (emergency_contact_number || "").trim() || null,
      emergency_info: (emergency_info || "").trim() || null,
      known_allergies: "None",
    };

    const extendedPayload = {
      ...basePayload,
      demo_internal_ref: verifiedRecord.internal_patient_ref,
      demo_aadhaar_hash: verified.hash,
      demo_aadhaar_masked: verifiedRecord.masked_aadhaar,
      aadhaar_verified: true,
      verification_method: "simulated_aadhaar",
      verified_at: new Date().toISOString(),
    };

    // 6. Insert patient record with collision-safe retry loop on medi_relay_id
    let inserted = false;
    let useExtendedColumns = true;
    let lastErrorMessage = "Failed to save patient record.";

    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt > 0) {
        mri = await generateBackendMediRelayId(supabase, attempt);
      }

      const row = useExtendedColumns
        ? { medi_relay_id: mri, ...extendedPayload }
        : { medi_relay_id: mri, ...basePayload };

      const { error: insertErr } = await supabase.from("patients").insert(row);

      if (!insertErr) {
        inserted = true;
        break;
      }

      lastErrorMessage = insertErr.message;

      // Fallback when migration columns are not yet added to Supabase patients table
      if (
        useExtendedColumns &&
        (insertErr.code === "PGRST204" ||
          insertErr.code === "42703" ||
          insertErr.message?.includes("demo_internal_ref"))
      ) {
        useExtendedColumns = false;
        attempt--; // retry same MRI without extended columns
        continue;
      }

      if (insertErr.code === "23505") {
        if (insertErr.message?.includes("medi_relay_id")) {
          continue; // retry with next generated MediRelay ID
        }
        if (
          insertErr.message?.includes("demo_internal_ref") ||
          insertErr.message?.includes("demo_aadhaar_hash")
        ) {
          return NextResponse.json(
            {
              ok: false,
              already_registered: true,
              error: "This demo identity is already registered with MediRelay.",
            },
            { status: 409 }
          );
        }
        if (insertErr.message?.includes("email")) {
          return NextResponse.json(
            { ok: false, error: "An account with this email address is already registered." },
            { status: 409 }
          );
        }
      }

      break;
    }

    if (!inserted) {
      return NextResponse.json({ ok: false, error: lastErrorMessage }, { status: 500 });
    }

    // Keep auth metadata in sync if MRI changed during collision retry
    if (authRes?.user?.user_metadata?.medi_relay_id !== mri) {
      // Best-effort metadata sync if session exists
      try {
        await supabase.auth.updateUser({ data: { medi_relay_id: mri } });
      } catch {
        // Non-fatal; patients table holds canonical medi_relay_id
      }
    }

    return NextResponse.json(
      {
        ok: true,
        medi_relay_id: mri,
        full_name: verifiedRecord.full_name,
        masked_aadhaar: verifiedRecord.masked_aadhaar,
        internal_patient_ref: verifiedRecord.internal_patient_ref,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to complete patient registration.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
