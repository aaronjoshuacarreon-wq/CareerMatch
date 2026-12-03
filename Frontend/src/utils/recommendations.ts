import type { JobPostingWithDetails } from "../services/jobs";
import { parsePreferences, type UserSkillRow } from "../services/profile";
import type { ProfileRow } from "../services/verification";

export type RecommendedJob = {
  job: JobPostingWithDetails;
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
};

function defaultRoleTypeForProfile(role: ProfileRow["role"]): string {
  if (role === "internship_student") return "internship";
  if (role === "graduating_student") return "graduate";
  return "job";
}

/**
 * Computes a 0–100 personalized match score using the user's saved skills,
 * role alignment, campus area preferences, and industry preferences.
 */
export function rankJobsForUser(
  jobs: JobPostingWithDetails[],
  profile: ProfileRow,
  userSkills: UserSkillRow[],
): RecommendedJob[] {
  const prefs = parsePreferences(profile.preferences);
  const userSkillSet = new Set(
    userSkills.map((s) => s.skill.trim().toLowerCase()),
  );
  const targetRoleType =
    prefs.preferred_role_type || defaultRoleTypeForProfile(profile.role);
  const preferredAreas = new Set(
    (prefs.preferred_campus_areas?.length
      ? prefs.preferred_campus_areas
      : [profile.campus]
    ).map((a) => a.toLowerCase()),
  );
  const preferredIndustries = new Set(
    (prefs.preferred_industries ?? []).map((i) => i.toLowerCase()),
  );

  return jobs
    .map((job) => {
      const matchedSkills: string[] = [];
      const missingSkills: string[] = [];
      const reasons: string[] = [];

      for (const req of job.required_skills) {
        const lower = req.toLowerCase();
        const hasMatch =
          userSkillSet.has(lower) ||
          Array.from(userSkillSet).some(
            (us) => us.includes(lower) || lower.includes(us),
          );
        if (hasMatch) matchedSkills.push(req);
        else missingSkills.push(req);
      }

      let score = 0;

      // 1. Skills match (up to 60 points)
      if (job.required_skills.length > 0) {
        const ratio = matchedSkills.length / job.required_skills.length;
        score += Math.round(ratio * 60);
        if (matchedSkills.length > 0) {
          reasons.push(
            `Matches ${matchedSkills.length}/${job.required_skills.length} required skills`,
          );
        }
      } else {
        score += 30;
      }

      // 2. Role type alignment (20 points)
      if (job.role_type === targetRoleType) {
        score += 20;
        reasons.push(`Fits your ${job.role_type} goal`);
      } else if (
        targetRoleType === "graduate" &&
        job.role_type === "job"
      ) {
        score += 10;
      }

      // 3. Campus area alignment (10 points)
      const areaMatch = job.campus_areas.some((area) =>
        preferredAreas.has(area.toLowerCase()),
      );
      if (areaMatch) {
        score += 10;
        reasons.push("Matches your preferred campus area");
      }

      // 4. Industry alignment (10 points)
      if (
        job.company?.industry &&
        preferredIndustries.has(job.company.industry.toLowerCase())
      ) {
        score += 10;
        reasons.push(`In your preferred ${job.company.industry} industry`);
      }

      return {
        job,
        score: Math.min(100, score),
        matchedSkills,
        missingSkills,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score);
}
