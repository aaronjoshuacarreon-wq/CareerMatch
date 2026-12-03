import { FormEvent, useEffect, useMemo, useState } from "react";
import { type CompanyRow, getCompanies } from "../../services/companies";
import {
  applyToJob,
  getJobPostings,
  getMyApplications,
  getSavedJobIds,
  type JobPostingWithDetails,
  toggleSaveJob,
} from "../../services/jobs";

type JobsAndCompaniesPageProps = {
  userId: string;
};

export function JobsAndCompaniesPage({ userId }: JobsAndCompaniesPageProps) {
  const [view, setView] = useState<"jobs" | "companies">("jobs");
  const [jobs, setJobs] = useState<JobPostingWithDetails[]>([]);
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [campusFilter, setCampusFilter] = useState<string>("all");
  const [industryFilter, setIndustryFilter] = useState<string>("all");

  const [applyingJob, setApplyingJob] = useState<JobPostingWithDetails | null>(
    null,
  );
  const [coverLetter, setCoverLetter] = useState("");
  const [submittingApp, setSubmittingApp] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void Promise.all([
      getJobPostings(),
      getCompanies(),
      getSavedJobIds(userId),
      getMyApplications(userId),
    ])
      .then(([jobsData, companiesData, saved, apps]) => {
        if (!active) return;
        setJobs(jobsData);
        setCompanies(companiesData);
        setSavedIds(saved);
        setAppliedJobIds(new Set(apps.map((a) => a.job_posting_id)));
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load opportunities.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const campusOptions = useMemo(() => {
    const set = new Set<string>();
    for (const j of jobs) {
      for (const area of j.campus_areas) set.add(area);
    }
    for (const c of companies) {
      for (const area of c.campus_areas) set.add(area);
    }
    return Array.from(set).sort();
  }, [jobs, companies]);

  const industryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of companies) {
      if (c.industry) set.add(c.industry);
    }
    return Array.from(set).sort();
  }, [companies]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (roleFilter !== "all" && job.role_type !== roleFilter) return false;
      if (
        campusFilter !== "all" &&
        !job.campus_areas.includes(campusFilter)
      ) {
        return false;
      }
      if (
        industryFilter !== "all" &&
        job.company?.industry !== industryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q) ||
        (job.company?.name ?? "").toLowerCase().includes(q) ||
        job.required_skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [jobs, search, roleFilter, campusFilter, industryFilter]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (campusFilter !== "all" && !c.campus_areas.includes(campusFilter)) {
        return false;
      }
      if (industryFilter !== "all" && c.industry !== industryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.industry ?? "").toLowerCase().includes(q) ||
        (c.location ?? "").toLowerCase().includes(q)
      );
    });
  }, [companies, search, campusFilter, industryFilter]);

  async function handleToggleSave(jobId: string) {
    setError("");
    const currentlySaved = savedIds.has(jobId);
    try {
      const nextSaved = await toggleSaveJob(userId, jobId, currentlySaved);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (nextSaved) next.add(jobId);
        else next.delete(jobId);
        return next;
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update bookmark.",
      );
    }
  }

  async function handleApplySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!applyingJob) return;
    setSubmittingApp(true);
    setError("");
    setNotice("");
    try {
      await applyToJob(userId, applyingJob.id, coverLetter);
      setAppliedJobIds((prev) => new Set(prev).add(applyingJob.id));
      setNotice(`Application submitted for "${applyingJob.title}".`);
      setApplyingJob(null);
      setCoverLetter("");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not submit application.",
      );
    } finally {
      setSubmittingApp(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Explore Opportunities
          </h2>
          <p className="text-sm text-[#64748B]">
            Browse verified San Sebastian partner companies and open roles.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setView("jobs")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              view === "jobs"
                ? "cm-gradient text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B]"
            }`}
          >
            Jobs &amp; Internships ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setView("companies")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              view === "companies"
                ? "cm-gradient text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B]"
            }`}
          >
            Partner Companies ({companies.length})
          </button>
        </div>
      </div>

      <div className="grid gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:grid-cols-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, skill, company..."
          className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
        />

        <select
          aria-label="Filter by campus area"
          value={campusFilter}
          onChange={(e) => setCampusFilter(e.target.value)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
        >
          <option value="all">All campus areas</option>
          {campusOptions.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by industry"
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
        >
          <option value="all">All industries</option>
          {industryOptions.map((ind) => (
            <option key={ind} value={ind}>
              {ind}
            </option>
          ))}
        </select>

        {view === "jobs" && (
          <select
            aria-label="Filter by role type"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
          >
            <option value="all">All role types</option>
            <option value="internship">Internship (OJT)</option>
            <option value="graduate">Graduating / Entry-Level</option>
            <option value="job">Full-Time Job</option>
          </select>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[#f5c2c7] bg-[#fff0f0] px-4 py-3 text-sm text-[#9c1b2e]"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-[#badbcc] bg-[#edf8f0] px-4 py-3 text-sm text-[#21643b]"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading opportunities...
        </div>
      ) : view === "jobs" ? (
        filteredJobs.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            No matching job postings found.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredJobs.map((job) => {
              const isSaved = savedIds.has(job.id);
              const isApplied = appliedJobIds.has(job.id);

              return (
                <article
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#182B67]">
                          {job.role_type}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-[#17223F]">
                          {job.title}
                        </h3>
                        <p className="text-xs font-medium text-[#64748B]">
                          {job.company?.name ?? "Partner Company"}
                          {job.location ? ` · ${job.location}` : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleSave(job.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          isSaved
                            ? "border-[#121B43] bg-[#F1EFFD] text-[#363E99]"
                            : "border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8F9FC]"
                        }`}
                      >
                        {isSaved ? "Saved" : "Save"}
                      </button>
                    </div>

                    <p className="mt-3 line-clamp-3 text-sm text-[#64748B]">
                      {job.description}
                    </p>

                    {job.required_skills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.required_skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-[#F8F9FC] px-2 py-0.5 text-xs font-medium text-[#17223F]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
                    <span>
                      {job.slots !== null ? `${job.slots} slots` : "Open"}
                      {job.deadline ? ` · Due ${job.deadline}` : ""}
                    </span>

                    {isApplied ? (
                      <span className="rounded-lg bg-[#edf8f0] px-3 py-1.5 font-semibold text-[#21643b]">
                        Applied
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setApplyingJob(job);
                          setCoverLetter("");
                          setError("");
                        }}
                        className="rounded-lg cm-gradient px-4 py-1.5 font-semibold text-white transition hover:opacity-95"
                      >
                        Apply Now
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredCompanies.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          No matching partner companies found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredCompanies.map((c) => (
            <article
              key={c.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F1EFFD] text-sm font-extrabold text-[#363E99]">
                  {c.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#17223F]">{c.name}</h3>
                  <p className="text-xs text-[#64748B]">
                    {[c.industry, c.location].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              {c.description && (
                <p className="mt-3 text-sm text-[#64748B]">{c.description}</p>
              )}
              {c.campus_areas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.campus_areas.map((area) => (
                    <span
                      key={area}
                      className="rounded-md bg-[#F8F9FC] px-2 py-0.5 text-[11px] font-medium text-[#64748B]"
                    >
                      {area}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {applyingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleApplySubmit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-[#17223F]">
              Apply for {applyingJob.title}
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {applyingJob.company?.name ?? "Partner Company"}
            </p>

            <label className="mt-4 block text-xs font-semibold text-[#17223F]">
              Short note / cover letter (optional)
              <textarea
                rows={4}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Share why you're a great fit for this role..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] p-3 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyingJob(null)}
                className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingApp}
                className="rounded-lg cm-gradient px-5 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {submittingApp ? "Submitting..." : "Submit Application"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
