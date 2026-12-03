import type {
  ApplicationStatus,
  Database,
  JobStatus,
} from "../types/database.types";
import type { CompanyRow } from "./companies";
import { getSupabaseClient } from "./supabase";

export type JobPostingRow = Database["public"]["Tables"]["job_postings"]["Row"];
export type ApplicationRow = Database["public"]["Tables"]["applications"]["Row"];

export type JobPostingWithDetails = JobPostingRow & {
  company: Pick<
    CompanyRow,
    "id" | "name" | "industry" | "location" | "logo_url" | "partnership_status"
  > | null;
  required_skills: string[];
};

export type JobPostingInput = {
  company_id: string;
  title: string;
  description: string;
  role_type: "internship" | "graduate" | "job";
  location: string | null;
  campus_areas: string[];
  slots: number | null;
  deadline: string | null;
  status: JobStatus;
};

export type ApplicationWithJob = ApplicationRow & {
  job: JobPostingWithDetails | null;
  applicant?: {
    id: string;
    full_name: string;
    campus: string;
    role: string;
  } | null;
};

function normalizeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed.slice(0, 100));
    }
  }
  return result;
}

export async function getJobPostings(): Promise<JobPostingWithDetails[]> {
  const supabase = getSupabaseClient();
  const [jobsRes, companiesRes, skillsRes] = await Promise.all([
    supabase
      .from("job_postings")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("companies")
      .select("id, name, industry, location, logo_url, partnership_status"),
    supabase.from("job_required_skills").select("job_posting_id, skill"),
  ]);

  if (jobsRes.error) throw new Error(jobsRes.error.message);
  if (companiesRes.error) throw new Error(companiesRes.error.message);
  if (skillsRes.error) throw new Error(skillsRes.error.message);

  const companyMap = new Map(
    (companiesRes.data ?? []).map((c) => [c.id, c]),
  );
  const skillsMap = new Map<string, string[]>();
  for (const row of skillsRes.data ?? []) {
    const list = skillsMap.get(row.job_posting_id) ?? [];
    list.push(row.skill);
    skillsMap.set(row.job_posting_id, list);
  }

  return (jobsRes.data ?? []).map((job) => ({
    ...job,
    company: companyMap.get(job.company_id) ?? null,
    required_skills: skillsMap.get(job.id) ?? [],
  }));
}

export async function createJobPosting(
  input: JobPostingInput,
  skills: string[],
  createdBy: string,
): Promise<JobPostingRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("job_postings")
    .insert({
      ...input,
      created_by: createdBy,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const cleanSkills = normalizeSkills(skills);
  if (cleanSkills.length > 0) {
    const { error: skillsError } = await supabase
      .from("job_required_skills")
      .insert(
        cleanSkills.map((skill) => ({
          job_posting_id: data.id,
          skill,
        })),
      );
    if (skillsError) throw new Error(skillsError.message);
  }

  return data;
}

export async function updateJobPosting(
  id: string,
  input: JobPostingInput,
  skills: string[],
): Promise<JobPostingRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("job_postings")
    .update(input)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  const { error: deleteSkillsError } = await supabase
    .from("job_required_skills")
    .delete()
    .eq("job_posting_id", id);

  if (deleteSkillsError) throw new Error(deleteSkillsError.message);

  const cleanSkills = normalizeSkills(skills);
  if (cleanSkills.length > 0) {
    const { error: insertSkillsError } = await supabase
      .from("job_required_skills")
      .insert(
        cleanSkills.map((skill) => ({
          job_posting_id: id,
          skill,
        })),
      );
    if (insertSkillsError) throw new Error(insertSkillsError.message);
  }

  return data;
}

export async function deleteJobPosting(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("job_postings").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error(
        "Cannot delete this job posting because students/alumni have already applied. Set its status to Closed instead.",
      );
    }
    throw new Error(error.message);
  }
}

export async function getSavedJobIds(userId: string): Promise<Set<string>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("saved_jobs")
    .select("job_posting_id")
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.job_posting_id));
}

export async function toggleSaveJob(
  userId: string,
  jobPostingId: string,
  currentlySaved: boolean,
): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (currentlySaved) {
    const { error } = await supabase
      .from("saved_jobs")
      .delete()
      .eq("user_id", userId)
      .eq("job_posting_id", jobPostingId);
    if (error) throw new Error(error.message);
    return false;
  }

  const { error } = await supabase.from("saved_jobs").insert({
    user_id: userId,
    job_posting_id: jobPostingId,
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function getMyApplications(
  userId: string,
): Promise<ApplicationWithJob[]> {
  const supabase = getSupabaseClient();
  const [appsRes, jobs] = await Promise.all([
    supabase
      .from("applications")
      .select("*")
      .eq("user_id", userId)
      .order("applied_at", { ascending: false }),
    getJobPostings(),
  ]);

  if (appsRes.error) throw new Error(appsRes.error.message);
  const jobMap = new Map(jobs.map((j) => [j.id, j]));

  return (appsRes.data ?? []).map((app) => ({
    ...app,
    job: jobMap.get(app.job_posting_id) ?? null,
  }));
}

export async function applyToJob(
  userId: string,
  jobPostingId: string,
  coverLetter: string,
): Promise<ApplicationRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("applications")
    .insert({
      user_id: userId,
      job_posting_id: jobPostingId,
      cover_letter: coverLetter.trim() || null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("You have already applied to this posting.");
    }
    throw new Error(error.message);
  }
  return data;
}

export async function getAllApplicationsForAdmin(): Promise<
  ApplicationWithJob[]
> {
  const supabase = getSupabaseClient();
  const [appsRes, jobs, profilesRes] = await Promise.all([
    supabase
      .from("applications")
      .select("*")
      .order("applied_at", { ascending: false }),
    getJobPostings(),
    supabase.from("profiles").select("id, full_name, campus, role"),
  ]);

  if (appsRes.error) throw new Error(appsRes.error.message);
  if (profilesRes.error) throw new Error(profilesRes.error.message);

  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p]),
  );

  return (appsRes.data ?? []).map((app) => ({
    ...app,
    job: jobMap.get(app.job_posting_id) ?? null,
    applicant: profileMap.get(app.user_id) ?? null,
  }));
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("applications")
    .update({ status })
    .eq("id", applicationId);

  if (error) throw new Error(error.message);
}
