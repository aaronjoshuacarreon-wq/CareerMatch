import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  applyToJob,
  getJobPostings,
  getMyApplications,
  getSavedJobIds,
  type JobPostingWithDetails,
  toggleSaveJob,
} from "../../services/jobs";
import {
  addUserSkill,
  getMySkills,
  parsePreferences,
  type ProfilePreferences,
  removeUserSkill,
  updateMyProfile,
  type UserSkillRow,
} from "../../services/profile";
import type { ProfileRow } from "../../services/verification";
import { rankJobsForUser } from "../../utils/recommendations";

type ProfileAndMatchesPageProps = {
  profile: ProfileRow;
  onProfileUpdated: (updated: ProfileRow) => void;
};

const CAMPUS_AREA_OPTIONS = [
  "Manila",
  "Cavite",
  "Makati",
  "BGC / Taguig",
  "Quezon City",
  "Remote",
];

export function ProfileAndMatchesPage({
  profile,
  onProfileUpdated,
}: ProfileAndMatchesPageProps) {
  const initialPrefs = parsePreferences(profile.preferences);

  const [fullName, setFullName] = useState(profile.full_name);
  const [campus, setCampus] = useState(profile.campus);
  const [course, setCourse] = useState(profile.course ?? "");
  const [graduationYear, setGraduationYear] = useState(
    profile.graduation_year ? String(profile.graduation_year) : "",
  );
  const [preferredRoleType, setPreferredRoleType] = useState<
    "internship" | "graduate" | "job" | ""
  >(initialPrefs.preferred_role_type ?? "");
  const [preferredAreas, setPreferredAreas] = useState<string[]>(
    initialPrefs.preferred_campus_areas ?? [],
  );
  const [preferredIndustriesText, setPreferredIndustriesText] = useState(
    (initialPrefs.preferred_industries ?? []).join(", "),
  );
  const [bio, setBio] = useState(initialPrefs.bio ?? "");

  const [skills, setSkills] = useState<UserSkillRow[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [newProficiency, setNewProficiency] = useState("Intermediate");

  const [jobs, setJobs] = useState<JobPostingWithDetails[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [addingSkill, setAddingSkill] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      getMySkills(profile.id),
      getJobPostings(),
      getSavedJobIds(profile.id),
      getMyApplications(profile.id),
    ])
      .then(([skillsData, jobsData, saved, apps]) => {
        if (!active) return;
        setSkills(skillsData);
        setJobs(jobsData);
        setSavedIds(saved);
        setAppliedJobIds(new Set(apps.map((a) => a.job_posting_id)));
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load profile data.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile.id]);

  const recommendations = useMemo(
    () => rankJobsForUser(jobs, profile, skills),
    [jobs, profile, skills],
  );

  function toggleArea(area: string) {
    setPreferredAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area],
    );
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const trimmedName = fullName.trim();
    const trimmedCampus = campus.trim();
    if (!trimmedName || !trimmedCampus) {
      setError("Full name and campus are required.");
      return;
    }

    const parsedYear = graduationYear.trim()
      ? Number.parseInt(graduationYear, 10)
      : null;
    if (
      parsedYear !== null &&
      (Number.isNaN(parsedYear) || parsedYear < 1950 || parsedYear > 2100)
    ) {
      setError("Graduation year must be between 1950 and 2100.");
      return;
    }

    const preferences: ProfilePreferences = {
      preferred_role_type: preferredRoleType,
      preferred_campus_areas: preferredAreas,
      preferred_industries: preferredIndustriesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      bio: bio.trim(),
    };

    setSavingProfile(true);
    try {
      const updated = await updateMyProfile(profile.id, {
        full_name: trimmedName,
        campus: trimmedCampus,
        course: course.trim() || null,
        graduation_year: parsedYear,
        preferences,
      });
      onProfileUpdated(updated);
      setNotice("Profile and preferences saved! Recommendations updated.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newSkill.trim()) return;
    setAddingSkill(true);
    setError("");
    try {
      const saved = await addUserSkill(profile.id, newSkill, newProficiency);
      setSkills((prev) => {
        const filtered = prev.filter(
          (s) => s.skill.toLowerCase() !== saved.skill.toLowerCase(),
        );
        return [...filtered, saved].sort((a, b) =>
          a.skill.localeCompare(b.skill),
        );
      });
      setNewSkill("");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not add skill.",
      );
    } finally {
      setAddingSkill(false);
    }
  }

  async function handleRemoveSkill(skillName: string) {
    setError("");
    try {
      await removeUserSkill(profile.id, skillName);
      setSkills((prev) => prev.filter((s) => s.skill !== skillName));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not remove skill.",
      );
    }
  }

  async function handleQuickSave(jobId: string) {
    try {
      const next = await toggleSaveJob(userIdOrProfileId(profile.id), jobId, savedIds.has(jobId));
      setSavedIds((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(jobId);
        else copy.delete(jobId);
        return copy;
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update bookmark.",
      );
    }
  }

  async function handleQuickApply(jobId: string, title: string) {
    setError("");
    setNotice("");
    try {
      await applyToJob(profile.id, jobId, "");
      setAppliedJobIds((prev) => new Set(prev).add(jobId));
      setNotice(`Applied to "${title}".`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not apply.",
      );
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="space-y-6 lg:col-span-5">
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#17223F]">
            My Profile &amp; Preferences
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Keep your course, skills, and preferences updated for better job
            matches.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-[#fff0f0] px-3 py-2 text-xs text-[#9c1b2e]"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="mt-3 rounded-lg bg-[#edf8f0] px-3 py-2 text-xs text-[#21643b]"
            >
              {notice}
            </p>
          )}

          <div className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-[#17223F]">
              Full Name *
              <input
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[#17223F]">
                Campus *
                <input
                  required
                  maxLength={120}
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-semibold text-[#17223F]">
                Graduation Year
                <input
                  type="number"
                  min="1950"
                  max="2100"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-[#17223F]">
              Course / Program
              <input
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g., BS Information Technology, BS Accountancy"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Preferred Opportunity Type
              <select
                value={preferredRoleType}
                onChange={(e) =>
                  setPreferredRoleType(
                    e.target.value as "internship" | "graduate" | "job" | "",
                  )
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              >
                <option value="">Auto (based on account role)</option>
                <option value="internship">Internship (OJT)</option>
                <option value="graduate">Graduating / Entry-Level</option>
                <option value="job">Full-Time Job</option>
              </select>
            </label>

            <div>
              <p className="text-xs font-semibold text-[#17223F]">
                Preferred Work Areas
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CAMPUS_AREA_OPTIONS.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleArea(area)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      preferredAreas.includes(area)
                        ? "cm-gradient text-white"
                        : "border border-[#E5E7EB] bg-[#F8F9FC] text-[#64748B]"
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs font-semibold text-[#17223F]">
              Preferred Industries (comma-separated)
              <input
                value={preferredIndustriesText}
                onChange={(e) => setPreferredIndustriesText(e.target.value)}
                placeholder="e.g., Information Technology, Banking, Media"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Career Summary / Bio
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Brief summary of your career goals..."
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] p-2.5 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="mt-4 w-full rounded-lg cm-gradient px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {savingProfile ? "Saving..." : "Save Profile & Preferences"}
          </button>
        </form>

        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-[#17223F]">My Skills</h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Add skills to power your personalized recommendations.
          </p>

          <form onSubmit={handleAddSkill} className="mt-3 flex gap-2">
            <input
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="e.g., React, SQL, Excel"
              maxLength={100}
              className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
            />
            <select
              aria-label="Skill proficiency"
              value={newProficiency}
              onChange={(e) => setNewProficiency(e.target.value)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-semibold text-[#17223F]"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <button
              type="submit"
              disabled={addingSkill}
              className="rounded-lg bg-[#17223F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17223F] disabled:opacity-60"
            >
              Add
            </button>
          </form>

          {skills.length === 0 ? (
            <p className="mt-4 text-xs text-[#64748B]">
              No skills added yet.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {skills.map((s) => (
                <span
                  key={s.skill}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FC] px-3 py-1 text-xs font-semibold text-[#17223F]"
                >
                  <span>
                    {s.skill}
                    {s.proficiency ? ` · ${s.proficiency}` : ""}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${s.skill}`}
                    onClick={() => void handleRemoveSkill(s.skill)}
                    className="text-[#9c1b2e] hover:text-[#363E99]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>
      </section>

      <section className="space-y-4 lg:col-span-7">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Personalized Recommendations
          </h2>
          <p className="text-sm text-[#64748B]">
            Ranked by your skills, role goal, campus area, and industry
            preferences.
          </p>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            Computing your matches...
          </div>
        ) : recommendations.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            No published job postings available yet.
          </div>
        ) : (
          <div className="space-y-3">
            {recommendations.map(
              ({ job, score, matchedSkills, missingSkills, reasons }) => {
                const isSaved = savedIds.has(job.id);
                const isApplied = appliedJobIds.has(job.id);

                return (
                  <article
                    key={job.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full cm-gradient px-2.5 py-0.5 text-xs font-bold text-white">
                            {score}% Match
                          </span>
                          <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#182B67]">
                            {job.role_type}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[#17223F]">
                          {job.title}
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          {job.company?.name ?? "Partner Company"}
                          {job.location ? ` · ${job.location}` : ""}
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleQuickSave(job.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            isSaved
                              ? "border-[#121B43] bg-[#F1EFFD] text-[#363E99]"
                              : "border-[#E5E7EB] bg-white text-[#64748B]"
                          }`}
                        >
                          {isSaved ? "Saved" : "Save"}
                        </button>
                        {isApplied ? (
                          <span className="rounded-lg bg-[#edf8f0] px-3 py-1.5 text-xs font-semibold text-[#21643b]">
                            Applied
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void handleQuickApply(job.id, job.title)
                            }
                            className="rounded-lg cm-gradient px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                          >
                            Quick Apply
                          </button>
                        )}
                      </div>
                    </div>

                    {reasons.length > 0 && (
                      <p className="mt-2 text-xs text-[#64748B]">
                        {reasons.join(" · ")}
                      </p>
                    )}

                    {(matchedSkills.length > 0 || missingSkills.length > 0) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {matchedSkills.map((s) => (
                          <span
                            key={`m-${s}`}
                            className="rounded-md bg-[#edf8f0] px-2 py-0.5 text-xs font-semibold text-[#21643b]"
                          >
                            ✓ {s}
                          </span>
                        ))}
                        {missingSkills.map((s) => (
                          <span
                            key={`x-${s}`}
                            className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
                          >
                            + {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function userIdOrProfileId(id: string) {
  return id;
}
