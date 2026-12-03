import type { Database } from "../types/database.types";
import { getSupabaseClient } from "./supabase";

export type ResumeRow = Database["public"]["Tables"]["resumes"]["Row"];
export type ResumeAnalysisRow =
  Database["public"]["Tables"]["resume_analyses"]["Row"];

const ALLOWED_RESUME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

export async function uploadResume(
  userId: string,
  file: File,
): Promise<ResumeRow> {
  const isDocxExt = file.name.toLowerCase().endsWith(".docx");
  const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
  const mime =
    file.type ||
    (isPdfExt
      ? "application/pdf"
      : isDocxExt
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "");

  if (!ALLOWED_RESUME_TYPES.has(mime)) {
    throw new Error("Only PDF or DOCX resume files are allowed.");
  }
  if (file.size === 0 || file.size > MAX_RESUME_BYTES) {
    throw new Error("Resume file must be between 1 byte and 10 MB.");
  }

  const supabase = getSupabaseClient();
  const safeName = sanitizeFilename(file.name || "resume.pdf");
  const storagePath = `${userId}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from("resumes")
    .upload(storagePath, file, {
      contentType: mime,
      upsert: false,
    });

  if (uploadError) throw new Error(uploadError.message);

  const { data, error: insertError } = await supabase
    .from("resumes")
    .insert({
      user_id: userId,
      storage_path: storagePath,
      file_name: file.name,
    })
    .select()
    .single();

  if (insertError) {
    await supabase.storage.from("resumes").remove([storagePath]);
    throw new Error(insertError.message);
  }

  return data;
}

export async function getMyResumes(userId: string): Promise<ResumeRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("resumes")
    .select("*")
    .eq("user_id", userId)
    .order("uploaded_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getMyResumeAnalyses(
  userId: string,
): Promise<ResumeAnalysisRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("resume_analyses")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export type AnalyzeResumeResult = {
  analysis: ResumeAnalysisRow;
  extracted_skills: string[];
};

export async function analyzeResume(
  resumeId: string,
  jobPostingId: string | null,
): Promise<AnalyzeResumeResult> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke("analyze-resume", {
    body: { resumeId, jobPostingId },
  });

  if (error) {
    let detailed = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        const body = await ctx.json();
        if (body?.error) detailed = String(body.error);
      }
    } catch {
      // keep default error message
    }
    throw new Error(
      detailed.includes("Failed to send a request")
        ? "The analyze-resume Edge Function is not deployed yet. Deploy it with `supabase functions deploy analyze-resume` and set `GEMINI_API_KEY`."
        : detailed,
    );
  }

  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String(data.error));
  }

  return data as AnalyzeResumeResult;
}
