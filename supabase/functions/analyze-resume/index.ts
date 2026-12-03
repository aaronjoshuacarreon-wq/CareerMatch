import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import JSZip from "https://esm.sh/jszip@3.10.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const MAX_REQUESTS_PER_HOUR = 20;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) {
    throw new Error("Could not read text from DOCX file.");
  }
  return docXml
    .replace(/<w:p[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY") ?? "";

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase server config is incomplete." }, 500);
    }
    if (!geminiApiKey) {
      return jsonResponse(
        { error: "GEMINI_API_KEY secret is not configured in Supabase Edge Functions." },
        500,
      );
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header." }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: "Unauthorized." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Server-side verification check (never trust UI alone)
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("verification_status, role, course")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.verification_status !== "verified") {
      return jsonResponse(
        { error: "Only verified users can access the AI Resume Analyzer." },
        403,
      );
    }

    // Rate-limit check (rolling 1-hour window)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: rateError } = await adminClient
      .from("ai_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", oneHourAgo);

    if (rateError) {
      return jsonResponse({ error: "Rate limit check failed." }, 500);
    }
    if ((recentCount ?? 0) >= MAX_REQUESTS_PER_HOUR) {
      return jsonResponse(
        {
          error:
            "Hourly AI request limit reached (20 requests/hour). Please try again later.",
        },
        429,
      );
    }

    const body = await req.json();
    const resumeId = String(body.resumeId ?? "").trim();
    const jobPostingId = body.jobPostingId ? String(body.jobPostingId).trim() : null;

    if (!resumeId) {
      return jsonResponse({ error: "resumeId is required." }, 400);
    }

    // Verify resume ownership
    const { data: resume, error: resumeError } = await adminClient
      .from("resumes")
      .select("*")
      .eq("id", resumeId)
      .eq("user_id", user.id)
      .single();

    if (resumeError || !resume) {
      return jsonResponse({ error: "Resume not found." }, 404);
    }

    // Download file from private storage bucket
    const { data: fileBlob, error: downloadError } = await adminClient.storage
      .from("resumes")
      .download(resume.storage_path);

    if (downloadError || !fileBlob) {
      return jsonResponse({ error: "Could not download resume file." }, 500);
    }

    // Load target job posting (or top published jobs for general comparison)
    let jobContextText = "";
    if (jobPostingId) {
      const [jobRes, skillsRes] = await Promise.all([
        adminClient
          .from("job_postings")
          .select("id, title, description, role_type, companies(name, industry)")
          .eq("id", jobPostingId)
          .eq("status", "published")
          .single(),
        adminClient
          .from("job_required_skills")
          .select("skill")
          .eq("job_posting_id", jobPostingId),
      ]);

      if (jobRes.error || !jobRes.data) {
        return jsonResponse({ error: "Target job posting not found." }, 404);
      }

      const requiredSkills = (skillsRes.data ?? []).map((s) => s.skill);
      jobContextText = `Target Job: ${jobRes.data.title} (${jobRes.data.role_type})
Company: ${(jobRes.data.companies as { name?: string } | null)?.name ?? "Partner Company"}
Required Skills: ${requiredSkills.join(", ") || "Not explicitly listed"}
Description: ${jobRes.data.description}`;
    } else {
      const { data: publishedJobs } = await adminClient
        .from("job_postings")
        .select("id, title, role_type, job_required_skills(skill)")
        .eq("status", "published")
        .limit(10);

      jobContextText = (publishedJobs ?? [])
        .map((j) => {
          const skills = (
            (j.job_required_skills as { skill: string }[] | null) ?? []
          ).map((s) => s.skill);
          return `- ${j.title} (${j.role_type}): skills [${skills.join(", ")}]`;
        })
        .join("\n");

      if (!jobContextText) {
        jobContextText = "No published jobs yet; evaluate general career readiness.";
      }
    }

    const fileBytes = new Uint8Array(await fileBlob.arrayBuffer());
    const isPdf = resume.file_name.toLowerCase().endsWith(".pdf");

    const promptText = `You are a career advisor for San Sebastian College students and alumni.
Analyze the attached resume and compare it against the job requirements below.

${jobContextText}

Return ONLY valid JSON matching this exact schema:
{
  "extracted_skills": ["skill1", "skill2"],
  "match_percentage": 0,
  "matching_skills": ["skill1"],
  "missing_skills": ["skill2"],
  "suggestions": ["actionable suggestion 1", "actionable suggestion 2"]
}
Rules:
- match_percentage must be a number between 0 and 100.
- Keep skills concise (1-4 words each).
- Provide 3 to 5 specific, actionable suggestions to improve the resume or bridge missing skills.`;

    const parts: Record<string, unknown>[] = [{ text: promptText }];
    if (isPdf) {
      parts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: encodeBase64(fileBytes),
        },
      });
    } else {
      const docxText = await extractDocxText(fileBytes);
      parts.push({
        text: `RESUME CONTENT:\n${docxText.slice(0, 25000)}`,
      });
    }

    const geminiRes = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return jsonResponse(
        { error: `AI service error: ${errText.slice(0, 300)}` },
        502,
      );
    }

    const geminiJson = await geminiRes.json();
    const rawText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(rawText);

    const matchPercentage = Math.max(
      0,
      Math.min(100, Number(parsed.match_percentage ?? 0)),
    );
    const matchingSkills = Array.isArray(parsed.matching_skills)
      ? parsed.matching_skills.map(String)
      : [];
    const missingSkills = Array.isArray(parsed.missing_skills)
      ? parsed.missing_skills.map(String)
      : [];
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.map(String)
      : [];
    const extractedSkills = Array.isArray(parsed.extracted_skills)
      ? parsed.extracted_skills.map(String)
      : [];

    // Log rate-limit usage & save analysis
    await adminClient.from("ai_rate_limits").insert({
      user_id: user.id,
      endpoint: "analyze-resume",
    });

    const { data: savedAnalysis, error: saveError } = await adminClient
      .from("resume_analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        job_posting_id: jobPostingId,
        match_percentage: matchPercentage,
        matching_skills: matchingSkills,
        missing_skills: missingSkills,
        suggestions,
      })
      .select()
      .single();

    if (saveError) {
      return jsonResponse({ error: saveError.message }, 500);
    }

    return jsonResponse({
      analysis: savedAnalysis,
      extracted_skills: extractedSkills,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected server error." },
      500,
    );
  }
});
