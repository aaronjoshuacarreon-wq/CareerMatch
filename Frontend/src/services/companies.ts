import type { CompanyStatus, Database } from "../types/database.types";
import { getSupabaseClient } from "./supabase";

export type CompanyRow = Database["public"]["Tables"]["companies"]["Row"];

export type CompanyInput = {
  name: string;
  logo_url: string | null;
  description: string | null;
  location: string | null;
  campus_areas: string[];
  industry: string | null;
  contact_email: string | null;
  partnership_status: CompanyStatus;
};

export type AdminStats = {
  totalCompanies: number;
  activeCompanies: number;
  totalJobs: number;
  publishedJobs: number;
  totalApplications: number;
};

export async function getCompanies(): Promise<CompanyRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("companies")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createCompany(
  input: CompanyInput,
  createdBy: string,
): Promise<CompanyRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({
      ...input,
      created_by: createdBy,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateCompany(
  id: string,
  input: CompanyInput,
): Promise<CompanyRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("companies")
    .update(input)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteCompany(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("companies").delete().eq("id", id);

  if (error) {
    if (error.code === "23503") {
      throw new Error(
        "Cannot delete this company because it has job postings. Set its partnership status to Inactive instead.",
      );
    }
    throw new Error(error.message);
  }
}

export async function getAdminStats(): Promise<AdminStats> {
  const supabase = getSupabaseClient();
  const [companiesRes, jobsRes, appsRes] = await Promise.all([
    supabase.from("companies").select("partnership_status"),
    supabase.from("job_postings").select("status"),
    supabase.from("applications").select("id", { count: "exact", head: true }),
  ]);

  if (companiesRes.error) throw new Error(companiesRes.error.message);
  if (jobsRes.error) throw new Error(jobsRes.error.message);
  if (appsRes.error) throw new Error(appsRes.error.message);

  const companies = companiesRes.data ?? [];
  const jobs = jobsRes.data ?? [];

  return {
    totalCompanies: companies.length,
    activeCompanies: companies.filter((c) => c.partnership_status === "active")
      .length,
    totalJobs: jobs.length,
    publishedJobs: jobs.filter((j) => j.status === "published").length,
    totalApplications: appsRes.count ?? 0,
  };
}
