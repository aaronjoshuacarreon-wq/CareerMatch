import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ALLOWED_MIME = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_BYTES = 10 * 1024 * 1024;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Server config is incomplete." }, 500);
    }

    const body = await req.json();
    const userId = String(body.userId ?? "").trim();
    const fileName = String(body.fileName ?? "document").trim();
    const mimeType = String(body.mimeType ?? "").trim();
    const fileBase64 = String(body.fileBase64 ?? "");

    if (!userId || !fileBase64) {
      return jsonResponse({ error: "userId and fileBase64 are required." }, 400);
    }
    if (!ALLOWED_MIME.has(mimeType)) {
      return jsonResponse({ error: "Only PDF, JPG, or PNG files are allowed." }, 400);
    }

    const bytes = decodeBase64(fileBase64);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
      return jsonResponse({ error: "File size must be <= 10 MB." }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Only allow for newly created pending student/alumni accounts with no existing doc yet
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("id, role, verification_status")
      .eq("id", userId)
      .single();

    if (
      profileError ||
      !profile ||
      profile.verification_status !== "pending" ||
      !["internship_student", "graduating_student", "alumni"].includes(profile.role)
    ) {
      return jsonResponse({ error: "Account is not eligible for signup upload." }, 403);
    }

    const { count } = await adminClient
      .from("verification_documents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);

    if ((count ?? 0) > 0) {
      return jsonResponse({ error: "A signup document already exists." }, 409);
    }

    const documentType =
      profile.role === "alumni" ? "transcript_of_records" : "study_load";
    const storagePath = `${userId}/${Date.now()}-${sanitizeFilename(fileName)}`;

    const { error: uploadError } = await adminClient.storage
      .from("verification-documents")
      .upload(storagePath, bytes, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError) {
      return jsonResponse({ error: uploadError.message }, 500);
    }

    const { error: insertError } = await adminClient
      .from("verification_documents")
      .insert({
        user_id: userId,
        document_type: documentType,
        storage_path: storagePath,
      });

    if (insertError) {
      await adminClient.storage.from("verification-documents").remove([storagePath]);
      return jsonResponse({ error: insertError.message }, 500);
    }

    return jsonResponse({ ok: true, storagePath });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected error." },
      500,
    );
  }
});
