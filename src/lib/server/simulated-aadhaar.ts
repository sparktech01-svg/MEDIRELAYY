import crypto from "crypto";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SimulatedAadhaarRecord } from "@/types";

export function createStatelessSupabaseClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase environment variables are not configured.");
  }

  return createSupabaseClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function normalizeDemoAadhaar(raw: string): {
  valid: boolean;
  reason?: "empty" | "invalid_chars" | "wrong_length";
  error?: string;
  digits: string;
  spaced: string;
  hyphenated: string;
  masked: string;
  hash: string;
} {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: "empty",
      error: "Please enter a 12-digit demo identity number.",
      digits: "",
      spaced: "",
      hyphenated: "",
      masked: "",
      hash: "",
    };
  }

  if (!/^[\d\s-]+$/.test(trimmed)) {
    return {
      valid: false,
      reason: "invalid_chars",
      error: "Invalid identity number. Only 12 numeric digits (with optional spaces or hyphens) are allowed.",
      digits: "",
      spaced: "",
      hyphenated: "",
      masked: "",
      hash: "",
    };
  }

  const digits = trimmed.replace(/[\s-]/g, "");
  if (digits.length !== 12) {
    return {
      valid: false,
      reason: "wrong_length",
      error: "Identity number must contain exactly 12 digits (e.g., 4827 1936 5020).",
      digits,
      spaced: "",
      hyphenated: "",
      masked: "",
      hash: "",
    };
  }

  const spaced = `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  const hyphenated = `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
  const masked = `XXXX XXXX ${digits.slice(8, 12)}`;
  const hash = crypto
    .createHash("sha256")
    .update(`medirelay-sim-aadhaar:${digits}`)
    .digest("hex");

  return { valid: true, digits, spaced, hyphenated, masked, hash };
}

function getTokenSecret(): string {
  return (
    process.env.VERIFICATION_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "medirelay-academic-sim-aadhaar-secret"
  );
}

export interface VerificationTokenPayload {
  hash: string;
  record: SimulatedAadhaarRecord;
  exp: number;
}

export function signVerificationToken(payload: VerificationTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyVerificationToken(token: string): VerificationTokenPayload | null {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as VerificationTokenPayload;
    if (!parsed?.exp || Date.now() > parsed.exp || !parsed.record?.internal_patient_ref || !parsed.hash) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function isDemoIdentityAlreadyRegistered(
  supabase: SupabaseClient,
  internalRef: string,
  aadhaarHash: string,
  record?: Pick<SimulatedAadhaarRecord, "full_name" | "date_of_birth" | "address">
): Promise<boolean> {
  // Primary check using migrated columns (if present)
  const { data: refMatch, error: refErr } = await supabase
    .from("patients")
    .select("id")
    .or(`demo_internal_ref.eq.${internalRef},demo_aadhaar_hash.eq.${aadhaarHash}`)
    .limit(1);

  if (!refErr) {
    return Boolean(refMatch && refMatch.length > 0);
  }

  // Fallback check on existing patients columns when extra columns are not yet migrated
  if (record) {
    const { data: fallbackMatch } = await supabase
      .from("patients")
      .select("id")
      .eq("full_name", record.full_name)
      .eq("date_of_birth", record.date_of_birth)
      .eq("address", record.address)
      .limit(1);

    return Boolean(fallbackMatch && fallbackMatch.length > 0);
  }

  return false;
}

interface RawDatasetRow {
  id: string;
  demo_identity_number: string;
  full_name: string;
  date_of_birth: string;
  gender: string;
  address: string;
  phone_number?: string | null;
}

function mapDatasetRow(row: RawDatasetRow, masked: string): SimulatedAadhaarRecord {
  return {
    id: row.id,
    internal_patient_ref: `DEMO-${String(row.id).slice(0, 8)}`,
    masked_aadhaar: masked,
    full_name: row.full_name,
    date_of_birth: row.date_of_birth,
    gender: row.gender,
    address: row.address,
    phone_number: row.phone_number ?? null,
    city: null,
    state: null,
    pin_code: null,
  };
}

export async function lookupSimulatedAadhaarRecord(
  supabase: SupabaseClient,
  rawInput: string
): Promise<{
  found: boolean;
  already_registered: boolean;
  record?: SimulatedAadhaarRecord;
  hash?: string;
  error?: string;
  status: number;
}> {
  const normalized = normalizeDemoAadhaar(rawInput);
  if (!normalized.valid) {
    return {
      found: false,
      already_registered: false,
      error: normalized.error || "Identity number must contain exactly 12 digits.",
      status: 400,
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  let matchedRecord: SimulatedAadhaarRecord | null = null;
  let authoritativeMiss = false;
  let lastDbError: string | null = null;

  // Channel 1: Direct server-side service role query on `demo_identity_dataset` (when configured)
  if (serviceKey && supabaseUrl) {
    const adminClient = createSupabaseClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await adminClient
      .from("demo_identity_dataset")
      .select("id, demo_identity_number, full_name, date_of_birth, gender, address, phone_number")
      .in("demo_identity_number", [normalized.digits, normalized.spaced, normalized.hyphenated])
      .limit(1)
      .maybeSingle();

    if (error) {
      lastDbError = `Database query failed: ${error.message}`;
    } else if (data) {
      matchedRecord = mapDatasetRow(data as RawDatasetRow, normalized.masked);
    } else {
      authoritativeMiss = true;
    }
  }

  // Channel 2: Secure SECURITY DEFINER RPC `lookup_demo_identity`
  if (!matchedRecord && !authoritativeMiss) {
    const { data: rpcData, error: rpcErr } = await supabase.rpc("lookup_demo_identity", {
      p_identity_number: normalized.digits,
    });

    if (!rpcErr && rpcData) {
      const res = rpcData as {
        found: boolean;
        record?: SimulatedAadhaarRecord;
        error?: string;
      };
      if (res.found && res.record) {
        matchedRecord = {
          ...res.record,
          masked_aadhaar: res.record.masked_aadhaar || normalized.masked,
        };
      } else {
        authoritativeMiss = true;
      }
    } else if (rpcErr && rpcErr.code !== "PGRST202" && !rpcErr.message?.includes("Could not find the function")) {
      lastDbError = `Lookup RPC error: ${rpcErr.message}`;
    }
  }

  // Channel 3: Supabase Edge Function `lookup-demo-identity` (uses Edge Function SUPABASE_SERVICE_ROLE_KEY secret)
  if (!matchedRecord && !authoritativeMiss && supabaseUrl && anonKey) {
    try {
      const edgeResp = await fetch(`${supabaseUrl}/functions/v1/lookup-demo-identity`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        body: JSON.stringify({ identity_number: normalized.digits }),
      });

      if (edgeResp.status === 200) {
        const edgeJson = await edgeResp.json();
        if (edgeJson?.ok && edgeJson?.record) {
          matchedRecord = {
            ...edgeJson.record,
            masked_aadhaar: edgeJson.record.masked_aadhaar || normalized.masked,
          };
        }
      } else if (edgeResp.status === 404) {
        // Distinguish "Edge function not deployed" (Supabase returns 404 NOT_FOUND without ok:false) from "Record not found"
        const edgeJson = await edgeResp.json().catch(() => null);
        if (edgeJson && edgeJson.ok === false && edgeJson.error) {
          authoritativeMiss = true;
        }
      } else if (edgeResp.status >= 500) {
        const edgeJson = await edgeResp.json().catch(() => null);
        lastDbError = edgeJson?.error || `Edge Function failed with status ${edgeResp.status}`;
      }
    } catch (edgeErr) {
      lastDbError = edgeErr instanceof Error ? edgeErr.message : "Network error reaching lookup service.";
    }
  }

  // Channel 4: Direct publishable-key query on `demo_identity_dataset` (detects whether RLS is blocking reads)
  if (!matchedRecord && !authoritativeMiss) {
    const { data: directMatch, error: directErr } = await supabase
      .from("demo_identity_dataset")
      .select("id, demo_identity_number, full_name, date_of_birth, gender, address, phone_number")
      .in("demo_identity_number", [normalized.digits, normalized.spaced, normalized.hyphenated])
      .limit(1)
      .maybeSingle();

    if (directErr) {
      return {
        found: false,
        already_registered: false,
        error: `Database error querying demo_identity_dataset: ${directErr.message}`,
        status: 502,
      };
    }

    if (directMatch) {
      matchedRecord = mapDatasetRow(directMatch as RawDatasetRow, normalized.masked);
    } else {
      // Probe 1 row to verify whether the table is actually readable or blocked by RLS
      const { data: anyRow, error: probeErr } = await supabase
        .from("demo_identity_dataset")
        .select("id")
        .limit(1);

      if (probeErr) {
        return {
          found: false,
          already_registered: false,
          error: `Database error verifying dataset access: ${probeErr.message}`,
          status: 502,
        };
      }

      if (!anyRow || anyRow.length === 0) {
        return {
          found: false,
          already_registered: false,
          error:
            lastDbError ||
            "Access to demo_identity_dataset is blocked by Supabase Row Level Security (RLS). Deploy the lookup-demo-identity Edge Function or run supabase/migrations/20261205_demo_identity_dataset_lookup.sql in Supabase SQL Editor (or set SUPABASE_SERVICE_ROLE_KEY in .env.local).",
          status: 503,
        };
      }

      authoritativeMiss = true;
    }
  }

  if (!matchedRecord) {
    return {
      found: false,
      already_registered: false,
      error: "No matching demo identity record found. Please check the number and try again.",
      status: 404,
    };
  }

  const alreadyRegistered = await isDemoIdentityAlreadyRegistered(
    supabase,
    matchedRecord.internal_patient_ref,
    normalized.hash,
    matchedRecord
  );

  if (alreadyRegistered) {
    return {
      found: true,
      already_registered: true,
      record: matchedRecord,
      hash: normalized.hash,
      error: "This demo identity is already registered with MediRelay. Duplicate registration is not allowed.",
      status: 409,
    };
  }

  return {
    found: true,
    already_registered: false,
    record: matchedRecord,
    hash: normalized.hash,
    status: 200,
  };
}

export async function generateBackendMediRelayId(
  supabase: SupabaseClient,
  offset = 0
): Promise<string> {
  const year = new Date().getFullYear();

  if (offset === 0) {
    const { data: rpcId, error: rpcErr } = await supabase.rpc("generate_medi_relay_id");
    if (!rpcErr && typeof rpcId === "string" && /^MR-\d{4}-\d{4}$/.test(rpcId)) {
      return rpcId;
    }
  }

  const prefix = `MR-${year}-`;
  const { data: existingIds } = await supabase
    .from("patients")
    .select("medi_relay_id")
    .like("medi_relay_id", `${prefix}%`);

  let maxSeq = 0;
  if (existingIds) {
    for (const row of existingIds) {
      const m = String(row.medi_relay_id || "").match(/^MR-\d{4}-(\d+)$/);
      if (m) {
        const val = parseInt(m[1], 10);
        if (!Number.isNaN(val) && val > maxSeq) {
          maxSeq = val;
        }
      }
    }
  }

  const nextSeq = maxSeq + 1 + offset;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}
