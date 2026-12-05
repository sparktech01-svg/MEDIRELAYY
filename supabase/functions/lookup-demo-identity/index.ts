// Supabase Edge Function: lookup-demo-identity
// Securely queries `demo_identity_dataset` server-side using SUPABASE_SERVICE_ROLE_KEY
// stored in Supabase Edge Function secrets (never exposed to frontend).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => null);
    const raw = typeof body?.identity_number === "string" ? body.identity_number.trim() : "";

    if (!raw || !/^[\d\s-]+$/.test(raw)) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Invalid identity number. Enter 12 numeric digits (with optional spaces or hyphens).",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const digits = raw.replace(/[\s-]/g, "");
    if (digits.length !== 12) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Identity number must contain exactly 12 digits.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "Supabase Edge Function secrets are not configured." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const spaced = `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
    const hyphenated = `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;

    const { data, error } = await supabase
      .from("demo_identity_dataset")
      .select("id, demo_identity_number, full_name, date_of_birth, gender, address, phone_number")
      .in("demo_identity_number", [digits, spaced, hyphenated])
      .limit(1)
      .maybeSingle();

    if (error) {
      return new Response(
        JSON.stringify({ ok: false, error: `Database lookup error: ${error.message}` }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!data) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "No matching demo identity record found. Please check the number and try again.",
        }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message: "Simulated Aadhaar verification successful.",
        record: {
          id: data.id,
          internal_patient_ref: `DEMO-${String(data.id).slice(0, 8)}`,
          masked_aadhaar: `XXXX XXXX ${digits.slice(8, 12)}`,
          full_name: data.full_name,
          date_of_birth: data.date_of_birth,
          gender: data.gender,
          address: data.address,
          phone_number: data.phone_number,
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected lookup error.";
    return new Response(
      JSON.stringify({ ok: false, error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
