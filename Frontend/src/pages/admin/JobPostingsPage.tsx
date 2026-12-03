import { FormEvent, useEffect, useMemo, useState } from "react";
import { type CompanyRow, getCompanies } from "../../services/companies";
import {
  type ApplicationWithJob,
  createJobPosting,
  deleteJobPosting,
  getAllApplicationsForAdmin,
  getJobPostings,
  type JobPostingInput,
  type JobPostingWithDetails,
  updateApplicationStatus,
  updateJobPosting,
} from "../../services/jobs";
import type { ApplicationStatus, JobStatus } from "../../types/database.types";
import { formatDateTime } from "../../utils/roles";

type JobPostingsPageProps = {
  currentUserId: string;
  onStatsChange?: () => void;
};

const CAMPUS_AREA_OPTIONS = [
  "Manila",
  "Cavite",
  "Makati",
  "BGC / Taguig",
  "Quezon City",
  "Remote",
];

const EMPTY_FORM: {
  company_id: string;
  title: string;
  description: string;
  role_type: "internship" | "graduate" | "job";
  location: string;
  campus_areas: string[];
  slots: string;
  deadline: string;
  status: JobStatus;
  skillsText: string;
} = {
  company_id: "",
  title: "",
  description: "",
  role_type: "internship",
  location: "",
  campus_areas: [],
  slots: "",
  deadline: "",
  status: "published",
  skillsText: "",
};

export function JobPostingsPage({
  currentUserId,
  onStatsChange,
}: JobPostingsPageProps) {
  const [subTab, setSubTab] = useState<"postings" | "applicants">("postings");
  const [jobs, setJobs] = useState<JobPostingWithDetails[]>([]);
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [applications, setApplications] = useState<ApplicationWithJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [jobsData, companiesData, appsData] = await Promise.all([
        getJobPostings(),
        getCompanies(),
        getAllApplicationsForAdmin(),
      ]);
      setJobs(jobsData);
      setCompanies(companiesData);
      setApplications(appsData);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load job data.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        (j.company?.name ?? "").toLowerCase().includes(q) ||
        j.required_skills.some((s) => s.toLowerCase().includes(q)),
    );
  }, [jobs, search]);

  function openCreate() {
    setEditingId(null);
    setFormState({
      ...EMPTY_FORM,
      company_id: companies[0]?.id ?? "",
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function openEdit(job: JobPostingWithDetails) {
    setEditingId(job.id);
    setFormState({
      company_id: job.company_id,
      title: job.title,
      description: job.description,
      role_type: job.role_type,
      location: job.location ?? "",
      campus_areas: job.campus_areas ?? [],
      slots: job.slots !== null ? String(job.slots) : "",
      deadline: job.deadline ?? "",
      status: job.status,
      skillsText: job.required_skills.join(", "),
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function toggleCampusArea(area: string) {
    setFormState((prev) => ({
      ...prev,
      campus_areas: prev.campus_areas.includes(area)
        ? prev.campus_areas.filter((a) => a !== area)
        : [...prev.campus_areas, area],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!formState.company_id) {
      setError("Please select a partner company first.");
      return;
    }
    if (!formState.title.trim() || !formState.description.trim()) {
      setError("Title and description are required.");
      return;
    }

    const parsedSlots = formState.slots.trim()
      ? Number.parseInt(formState.slots, 10)
      : null;
    if (parsedSlots !== null && (Number.isNaN(parsedSlots) || parsedSlots < 0)) {
      setError("Slots must be a non-negative number.");
      return;
    }

    const input: JobPostingInput = {
      company_id: formState.company_id,
      title: formState.title.trim(),
      description: formState.description.trim(),
      role_type: formState.role_type,
      location: formState.location.trim() || null,
      campus_areas: formState.campus_areas,
      slots: parsedSlots,
      deadline: formState.deadline.trim() || null,
      status: formState.status,
    };
    const skills = formState.skillsText.split(",");

    setSaving(true);
    try {
      if (editingId) {
        await updateJobPosting(editingId, input, skills);
        setNotice(`Updated "${input.title}".`);
      } else {
        await createJobPosting(input, skills, currentUserId);
        setNotice(`Created "${input.title}".`);
      }
      setFormOpen(false);
      setEditingId(null);
      await loadAll();
      onStatsChange?.();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not save posting.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(job: JobPostingWithDetails) {
    if (!window.confirm(`Delete "${job.title}"?`)) return;
    setDeletingId(job.id);
    setError("");
    setNotice("");
    try {
      await deleteJobPosting(job.id);
      setNotice(`Deleted "${job.title}".`);
      await loadAll();
      onStatsChange?.();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not delete posting.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleStatusChange(
    appId: string,
    status: ApplicationStatus,
  ) {
    setUpdatingAppId(appId);
    setError("");
    try {
      await updateApplicationStatus(appId, status);
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status } : a)),
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update application status.",
      );
    } finally {
      setUpdatingAppId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Job &amp; Internship Postings
          </h2>
          <p className="text-sm text-[#64748B]">
            Publish opportunities for Sebastianian students and alumni and
            review applications.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("postings")}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === "postings"
                ? "bg-[#17223F] text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B]"
            }`}
          >
            Postings ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("applicants")}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === "applicants"
                ? "bg-[#17223F] text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B]"
            }`}
          >
            Applicants ({applications.length})
          </button>
          {subTab === "postings" && (
            <button
              type="button"
              onClick={openCreate}
              disabled={companies.length === 0}
              className="rounded-lg cm-gradient px-4 py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            >
              + New Posting
            </button>
          )}
        </div>
      </div>

      {companies.length === 0 && !loading && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Add at least one Partner Company first before creating a job posting.
        </p>
      )}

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

      {subTab === "postings" ? (
        <>
          {formOpen && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#17223F]">
                  {editingId ? "Edit Job Posting" : "New Job Posting"}
                </h3>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#17223F]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#17223F]">
                  Partner Company *
                  <select
                    required
                    value={formState.company_id}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, company_id: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                  >
                    <option value="">Select company...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.partnership_status})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#17223F]">
                  Role Title *
                  <input
                    required
                    maxLength={200}
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="e.g., Front-End Developer Intern"
                    className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#17223F]">
                  Role Type *
                  <select
                    value={formState.role_type}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        role_type: e.target.value as
                          | "internship"
                          | "graduate"
                          | "job",
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                  >
                    <option value="internship">Internship (OJT)</option>
                    <option value="graduate">Graduating / Entry-Level</option>
                    <option value="job">Full-Time Job (Alumni)</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#17223F]">
                  Status
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        status: e.target.value as JobStatus,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#17223F]">
                  Work Location
                  <input
                    value={formState.location}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, location: e.target.value }))
                    }
                    placeholder="e.g., Hybrid · Makati"
                    className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold text-[#17223F]">
                    Open Slots
                    <input
                      type="number"
                      min="0"
                      value={formState.slots}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, slots: e.target.value }))
                      }
                      placeholder="e.g., 5"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#17223F]">
                    Deadline
                    <input
                      type="date"
                      value={formState.deadline}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, deadline: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <label className="mt-4 block text-xs font-semibold text-[#17223F]">
                Required Skills (comma-separated)
                <input
                  value={formState.skillsText}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, skillsText: e.target.value }))
                  }
                  placeholder="e.g., React, TypeScript, SQL, Communication"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                />
              </label>

              <div className="mt-4">
                <p className="text-xs font-semibold text-[#17223F]">
                  Campus Areas
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CAMPUS_AREA_OPTIONS.map((area) => {
                    const selected = formState.campus_areas.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleCampusArea(area)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          selected
                            ? "cm-gradient text-white"
                            : "border border-[#E5E7EB] bg-[#F8F9FC] text-[#64748B]"
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="mt-4 block text-xs font-semibold text-[#17223F]">
                Role Description &amp; Qualifications *
                <textarea
                  required
                  rows={4}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, description: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] p-3 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                />
              </label>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#64748B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg cm-gradient px-5 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Publish Posting"}
                </button>
              </div>
            </form>
          )}

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search postings by title, company, or skill..."
            className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none sm:w-80"
          />

          {loading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
              Loading job postings...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
              No job postings yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredJobs.map((job) => (
                <article
                  key={job.id}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#17223F]">
                          {job.title}
                        </h3>
                        <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#182B67]">
                          {job.role_type}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            job.status === "published"
                              ? "bg-[#edf8f0] text-[#21643b]"
                              : job.status === "closed"
                                ? "bg-gray-100 text-gray-700"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {job.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        {job.company?.name ?? "Partner Company"}
                        {job.location ? ` · ${job.location}` : ""}
                        {job.slots !== null ? ` · ${job.slots} slots` : ""}
                        {job.deadline ? ` · Deadline: ${job.deadline}` : ""}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(job)}
                        className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#17223F] hover:bg-[#F8F9FC]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === job.id}
                        onClick={() => void handleDelete(job)}
                        className="rounded-lg bg-[#fff0f0] px-3 py-1.5 text-xs font-semibold text-[#9c1b2e] hover:bg-[#fde0e0] disabled:opacity-60"
                      >
                        {deletingId === job.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>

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
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
          {applications.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#64748B]">
              No applications submitted yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F8F9FC] text-xs font-bold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Role &amp; Company</th>
                    <th className="px-4 py-3">Applied</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#17223F]">
                          {app.applicant?.full_name ?? "Applicant"}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {app.applicant?.campus ?? ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#17223F]">
                          {app.job?.title ?? "Job Posting"}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {app.job?.company?.name ?? ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {formatDateTime(app.applied_at)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label="Application status"
                          disabled={updatingAppId === app.id}
                          value={app.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              app.id,
                              e.target.value as ApplicationStatus,
                            )
                          }
                          className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-[#17223F]"
                        >
                          <option value="submitted">Submitted</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="interview">Interview</option>
                          <option value="offered">Offered</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
