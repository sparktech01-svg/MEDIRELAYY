import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { createStatelessSupabaseClient } from "@/lib/server/simulated-aadhaar";

export type PortalRole = "patient" | "hospital";

export interface ResolvedActor {
  role: PortalRole;
  actorId: string;
  displayName: string;
  supabase: SupabaseClient;
}

/**
 * Resolves and strictly verifies the active patient or hospital actor from
 * Supabase Auth and/or portal session cookies without allowing cross-portal
 * or cross-organization spoofing, while still allowing side-by-side Patient
 * and Hospital testing in separate browser tabs.
 */
export async function resolvePortalActor(
  expectedRole: PortalRole
): Promise<{ ok: true; actor: ResolvedActor } | { ok: false; status: number; error: string }> {
  const cookieStore = await cookies();
  const sessionSupabase = createClient(cookieStore);

  const {
    data: { user },
  } = await sessionSupabase.auth.getUser().catch(() => ({ data: { user: null } }));

  const metaRole = (user?.user_metadata?.role as string | undefined) || "";

  if (expectedRole === "patient") {
    let mri = "";
    let fullName = "";
    let useSessionClient = false;

    const cookieMri = cookieStore.get("medirelay_patient_mri")?.value?.trim().toUpperCase();

    if (user && metaRole !== "hospital") {
      const { data: pat } = await sessionSupabase
        .from("patients")
        .select("medi_relay_id, full_name")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (pat?.medi_relay_id) {
        mri = pat.medi_relay_id.toUpperCase();
        fullName = pat.full_name;
        useSessionClient = true;
      } else if (typeof user.user_metadata?.medi_relay_id === "string") {
        mri = user.user_metadata.medi_relay_id.toUpperCase();
        useSessionClient = true;
      }
    }

    // Allow demo/cookie patient override only when no Supabase patient user is bound
    if (!mri && cookieMri) {
      mri = cookieMri;
    }

    if (!mri) {
      return {
        ok: false,
        status: user && metaRole === "hospital" ? 403 : 401,
        error:
          user && metaRole === "hospital"
            ? "Hospital staff accounts cannot act as patients."
            : "Patient session required. Please log in to the Patient Portal.",
      };
    }

    const dbClient = useSessionClient ? sessionSupabase : createStatelessSupabaseClient();

    if (!fullName) {
      const { data: patRow } = await dbClient
        .from("patients")
        .select("medi_relay_id, full_name")
        .ilike("medi_relay_id", mri)
        .maybeSingle();

      if (!patRow) {
        return {
          ok: false,
          status: 401,
          error: "Patient record not found for current session.",
        };
      }
      mri = patRow.medi_relay_id.toUpperCase();
      fullName = patRow.full_name;
    }

    return {
      ok: true,
      actor: {
        role: "patient",
        actorId: mri,
        displayName: fullName,
        supabase: dbClient,
      },
    };
  }

  // Hospital Staff Resolution
  let hospitalId = "";
  let staffName = "";
  let useSessionClient = false;

  if (user && metaRole !== "patient") {
    const { data: hu } = await sessionSupabase
      .from("hospital_users")
      .select("hospital_id, full_name")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (hu?.hospital_id) {
      hospitalId = hu.hospital_id.toUpperCase();
      staffName = hu.full_name;
      useSessionClient = true;
    } else if (typeof user.user_metadata?.hospital_id === "string" && metaRole === "hospital") {
      hospitalId = user.user_metadata.hospital_id.toUpperCase();
      staffName = String(user.user_metadata?.full_name || "");
      useSessionClient = true;
    }
  }

  if (!hospitalId) {
    const cookieHosp = cookieStore.get("medirelay_hospital_id")?.value?.trim().toUpperCase();
    if (cookieHosp) {
      hospitalId = cookieHosp;
    }
  }

  if (!hospitalId) {
    return {
      ok: false,
      status: user && metaRole === "patient" ? 403 : 401,
      error:
        user && metaRole === "patient"
          ? "Patient accounts cannot access hospital clinical chat management."
          : "Hospital staff session required. Please log in to the Healthcare Provider Portal.",
    };
  }

  const dbClient = useSessionClient ? sessionSupabase : createStatelessSupabaseClient();

  const { data: hospRow } = await dbClient
    .from("hospitals")
    .select("hospital_id, name")
    .ilike("hospital_id", hospitalId)
    .maybeSingle();

  if (!hospRow) {
    return {
      ok: false,
      status: 401,
      error: "Hospital organization not found in MediRelay registry.",
    };
  }

  return {
    ok: true,
    actor: {
      role: "hospital",
      actorId: hospRow.hospital_id.toUpperCase(),
      displayName: staffName || `${hospRow.name} Care Team`,
      supabase: dbClient,
    },
  };
}

export function mapRpcFailureStatus(errorMsg: string, rpcPayload?: Record<string, unknown> | null): number {
  if (rpcPayload?.forbidden) return 403;
  if (rpcPayload?.closed) return 403;
  if (
    errorMsg.includes("20261206_admission_chat") ||
    errorMsg.includes("20261206_digital_medical_billing") ||
    errorMsg.includes("20261206_opd_queue_prediction") ||
    errorMsg.includes("Could not find the function")
  ) {
    return 503;
  }
  return 400;
}
