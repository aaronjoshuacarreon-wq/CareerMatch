import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration is incomplete." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header." }, 401);
    }

    // Verify caller identity using their JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !caller) {
      return jsonResponse({ error: "Unauthorized." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerProfile, error: profileError } = await adminClient
      .from("profiles")
      .select("role, verification_status")
      .eq("id", caller.id)
      .single();

    if (
      profileError ||
      callerProfile?.role !== "super_admin" ||
      callerProfile?.verification_status !== "verified"
    ) {
      return jsonResponse({ error: "Super Admin access is required." }, 403);
    }

    const payload = await req.json();
    const email = String(payload.email ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    const fullName = String(payload.fullName ?? "").trim();
    const campus = String(payload.campus ?? "").trim();

    if (!email || !email.includes("@")) {
      return jsonResponse({ error: "A valid personal email is required." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters." }, 400);
    }
    if (!fullName || fullName.length > 120) {
      return jsonResponse({ error: "Full name is required (max 120 chars)." }, 400);
    }
    if (!campus || campus.length > 120) {
      return jsonResponse({ error: "Campus is required (max 120 chars)." }, 400);
    }

    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          campus,
          account_type: "alumni",
          privacy_consent: true,
        },
      });

    if (createError || !created.user) {
      return jsonResponse(
        { error: createError?.message ?? "Could not create admin user." },
        400,
      );
    }

    const { error: updateError } = await adminClient
      .from("profiles")
      .update({
        role: "admin",
        verification_status: "verified",
        rejection_reason: null,
      })
      .eq("id", created.user.id);

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 500);
    }

    return jsonResponse({
      userId: created.user.id,
      email,
      fullName,
      campus,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected server error." },
      500,
    );
  }
});
