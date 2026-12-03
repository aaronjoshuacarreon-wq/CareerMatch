import type { Database } from "../types/database.types";
import { getSupabaseClient } from "./supabase";
import type { ProfileRow } from "./verification";

export type UserSkillRow = Database["public"]["Tables"]["user_skills"]["Row"];

export type ProfilePreferences = {
  preferred_campus_areas?: string[];
  preferred_industries?: string[];
  preferred_role_type?: "internship" | "graduate" | "job" | "";
  bio?: string;
};

export function parsePreferences(
  raw: Record<string, unknown> | null | undefined,
): ProfilePreferences {
  if (!raw || typeof raw !== "object") return {};
  return {
    preferred_campus_areas: Array.isArray(raw.preferred_campus_areas)
      ? raw.preferred_campus_areas.filter((v): v is string => typeof v === "string")
      : [],
    preferred_industries: Array.isArray(raw.preferred_industries)
      ? raw.preferred_industries.filter((v): v is string => typeof v === "string")
      : [],
    preferred_role_type:
      raw.preferred_role_type === "internship" ||
      raw.preferred_role_type === "graduate" ||
      raw.preferred_role_type === "job"
        ? raw.preferred_role_type
        : "",
    bio: typeof raw.bio === "string" ? raw.bio : "",
  };
}

export async function updateMyProfile(
  userId: string,
  updates: {
    full_name: string;
    campus: string;
    course: string | null;
    graduation_year: number | null;
    preferences: ProfilePreferences;
  },
): Promise<ProfileRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: updates.full_name,
      campus: updates.campus,
      course: updates.course,
      graduation_year: updates.graduation_year,
      preferences: updates.preferences as Record<string, unknown>,
    })
    .eq("id", userId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function getMySkills(userId: string): Promise<UserSkillRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("user_skills")
    .select("*")
    .eq("user_id", userId)
    .order("skill", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addUserSkill(
  userId: string,
  skill: string,
  proficiency: string,
): Promise<UserSkillRow> {
  const trimmed = skill.trim().slice(0, 100);
  if (!trimmed) throw new Error("Skill name cannot be empty.");

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("user_skills")
    .upsert(
      {
        user_id: userId,
        skill: trimmed,
        proficiency: proficiency || null,
      },
      { onConflict: "user_id,skill" },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function removeUserSkill(
  userId: string,
  skill: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("user_skills")
    .delete()
    .eq("user_id", userId)
    .eq("skill", skill);

  if (error) throw new Error(error.message);
}
