import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

    // Server-side verification check
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("full_name, role, campus, course, graduation_year, verification_status")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.verification_status !== "verified") {
      return jsonResponse(
        { error: "Only verified users can access AI Career Chat." },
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
    const conversationId = String(body.conversationId ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!conversationId) {
      return jsonResponse({ error: "conversationId is required." }, 400);
    }
    if (!message || message.length > 4000) {
      return jsonResponse(
        { error: "Message must be between 1 and 4000 characters." },
        400,
      );
    }

    // Fetch context: user skills, recent chat history, active companies & published jobs
    const [skillsRes, historyRes, companiesRes, jobsRes] = await Promise.all([
      adminClient
        .from("user_skills")
        .select("skill, proficiency")
        .eq("user_id", user.id),
      adminClient
        .from("chat_messages")
        .select("sender, content")
        .eq("user_id", user.id)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(12),
      adminClient
        .from("companies")
        .select("name, industry, location, campus_areas")
        .eq("partnership_status", "active")
        .limit(15),
      adminClient
        .from("job_postings")
        .select("title, role_type, location, companies(name), job_required_skills(skill)")
        .eq("status", "published")
        .limit(15),
    ]);

    const userSkillsText = (skillsRes.data ?? [])
      .map((s) => (s.proficiency ? `${s.skill} (${s.proficiency})` : s.skill))
      .join(", ");

    const companiesText = (companiesRes.data ?? [])
      .map(
        (c) =>
          `- ${c.name} (${c.industry ?? "General"}, ${c.location ?? "Philippines"})`,
      )
      .join("\n");

    const jobsText = (jobsRes.data ?? [])
      .map((j) => {
        const companyName =
          (j.companies as { name?: string } | null)?.name ?? "Partner";
        const skills = (
          (j.job_required_skills as { skill: string }[] | null) ?? []
        ).map((s) => s.skill);
        return `- ${j.title} at ${companyName} (${j.role_type}) | Skills: ${skills.join(", ") || "N/A"}`;
      })
      .join("\n");

    const systemContext = `You are CareerMatch AI, a helpful and encouraging career advisor for San Sebastian College students and alumni.
User Profile:
- Name: ${profile.full_name}
- Role: ${profile.role}
- Campus: ${profile.campus}
- Course: ${profile.course ?? "Not specified"}
- Graduation Year: ${profile.graduation_year ?? "Not specified"}
- Skills: ${userSkillsText || "None listed yet"}

Active Partner Companies:
${companiesText || "None listed yet"}

Published Job & Internship Postings:
${jobsText || "None listed yet"}

Guidelines:
- Give practical, concise career advice, resume tips, interview prep, and guidance about the listed companies/jobs above.
- Only reference companies and jobs from the lists above when recommending CareerMatch listings; do not invent fake listings.
- Keep responses clear, structured, and encouraging.`;

    const contents = [
      ...(historyRes.data ?? []).map((m) => ({
        role: m.sender === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      {
        role: "user",
        parts: [{ text: message }],
      },
    ];

    const geminiRes = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemContext }],
          },
          contents,
          generationConfig: {
            temperature: 0.6,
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
    const assistantReply =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      "I'm sorry, I couldn't generate a response right now. Please try again.";

    // Log rate limit + persist both messages
    await adminClient.from("ai_rate_limits").insert({
      user_id: user.id,
      endpoint: "career-chat",
    });

    const { data: insertedRows, error: insertError } = await adminClient
      .from("chat_messages")
      .insert([
        {
          user_id: user.id,
          conversation_id: conversationId,
          sender: "user",
          content: message,
        },
        {
          user_id: user.id,
          conversation_id: conversationId,
          sender: "assistant",
          content: assistantReply.slice(0, 12000),
        },
      ])
      .select();

    if (insertError) {
      return jsonResponse({ error: insertError.message }, 500);
    }

    return jsonResponse({
      userMessage: insertedRows?.[0] ?? null,
      assistantMessage: insertedRows?.[1] ?? null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected server error." },
      500,
    );
  }
});
