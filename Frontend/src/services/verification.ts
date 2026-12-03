import type { Database } from "../types/database.types";
import { savePendingVerificationFile } from "../utils/pendingUpload";
import { getRequiredDocumentType } from "../utils/roles";
import { getSupabaseClient } from "./supabase";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type VerificationDocRow =
  Database["public"]["Tables"]["verification_documents"]["Row"];

export type VerificationQueueItem = {
  profile: ProfileRow;
  latestDocument: VerificationDocRow | null;
  documents: VerificationDocRow[];
};

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

/**
 * Validates and uploads a student/alumni verification document to the private
 * `verification-documents` bucket under `{userId}/...`, then records it in
 * `public.verification_documents`.
 */
export async function uploadVerificationDocument(
  userId: string,
  role: ProfileRow["role"],
  file: File,
): Promise<VerificationDocRow> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Only PDF, JPG, or PNG files are allowed.");
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File size must be between 1 byte and 10 MB.");
  }

  const supabase = getSupabaseClient();
  const documentType = getRequiredDocumentType(role);
  const safeName = sanitizeFilename(file.name || "document");
  const storagePath = `${userId}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from("verification-documents")
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data, error: insertError } = await supabase
    .from("verification_documents")
    .insert({
      user_id: userId,
      document_type: documentType,
      storage_path: storagePath,
    })
    .select()
    .single();

  if (insertError) {
    // Clean up orphaned storage object if DB insert fails.
    await supabase.storage.from("verification-documents").remove([storagePath]);
    throw new Error(insertError.message);
  }

  return data;
}

export async function getMyVerificationDocuments(
  userId: string,
): Promise<VerificationDocRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("verification_documents")
    .select("*")
    .eq("user_id", userId)
    .order("submitted_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Super Admin: loads all student/alumni profiles alongside their latest
 * uploaded verification document.
 */
export async function getVerificationQueue(): Promise<VerificationQueueItem[]> {
  const supabase = getSupabaseClient();

  const [profilesRes, docsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .in("role", ["internship_student", "graduating_student", "alumni"])
      .order("created_at", { ascending: false }),
    supabase
      .from("verification_documents")
      .select("*")
      .order("submitted_at", { ascending: false }),
  ]);

  if (profilesRes.error) throw new Error(profilesRes.error.message);
  if (docsRes.error) throw new Error(docsRes.error.message);

  const docsByUser = new Map<string, VerificationDocRow[]>();
  for (const doc of docsRes.data ?? []) {
    const list = docsByUser.get(doc.user_id) ?? [];
    list.push(doc);
    docsByUser.set(doc.user_id, list);
  }

  return (profilesRes.data ?? []).map((profile) => {
    const documents = docsByUser.get(profile.id) ?? [];
    return {
      profile,
      latestDocument: documents[0] ?? null,
      documents,
    };
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Attempts immediate upload via `upload-signup-document` Edge Function when
 * email confirmation leaves `session` null; falls back to IndexedDB queue if
 * the Edge Function is not deployed yet.
 */
export async function queueOrUploadSignupDocument(
  userId: string,
  file: File,
): Promise<"uploaded" | "queued"> {
  try {
    const supabase = getSupabaseClient();
    const fileBase64 = arrayBufferToBase64(await file.arrayBuffer());
    const { data, error } = await supabase.functions.invoke(
      "upload-signup-document",
      {
        body: {
          userId,
          fileName: file.name || "document",
          mimeType: file.type,
          fileBase64,
        },
      },
    );
    if (!error && data && typeof data === "object" && "ok" in data && data.ok) {
      return "uploaded";
    }
  } catch {
    // Fall back to IndexedDB auto-upload on first login
  }
  await savePendingVerificationFile(userId, file);
  return "queued";
}

/**
 * Generates a short-lived (5-minute) signed URL for a private verification document.
 */
export async function getSignedVerificationUrl(
  storagePath: string,
): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from("verification-documents")
    .createSignedUrl(storagePath, 300);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Could not generate document link.");
  }

  return data.signedUrl;
}

/**
 * Super Admin: approves or rejects a student/alumni account via the
 * `review_verification` RPC (updates profile status, document review info,
 * and inserts an in-app notification atomically).
 */
export async function reviewVerification(
  userId: string,
  approved: boolean,
  reason?: string,
): Promise<void> {
  const trimmedReason = reason?.trim() ?? "";
  if (!approved && !trimmedReason) {
    throw new Error("Please provide a reason when rejecting a verification.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("review_verification", {
    p_user_id: userId,
    p_approved: approved,
    p_reason: approved ? null : trimmedReason,
  });

  if (error) throw new Error(error.message);
}
