import { useEffect, useState } from "react";
import {
  type ApplicationWithJob,
  getJobPostings,
  getMyApplications,
  getSavedJobIds,
  type JobPostingWithDetails,
  toggleSaveJob,
} from "../../services/jobs";
import { formatDateTime } from "../../utils/roles";

type ApplicationsPageProps = {
  userId: string;
};

export function ApplicationsPage({ userId }: ApplicationsPageProps) {
  const [applications, setApplications] = useState<ApplicationWithJob[]>([]);
  const [savedJobs, setSavedJobs] = useState<JobPostingWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [apps, savedIds, allJobs] = await Promise.all([
        getMyApplications(userId),
        getSavedJobIds(userId),
        getJobPostings(),
      ]);
      setApplications(apps);
      setSavedJobs(allJobs.filter((j) => savedIds.has(j.id)));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load your saved jobs and applications.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [userId]);

  async function handleUnsave(jobId: string) {
    try {
      await toggleSaveJob(userId, jobId, true);
      setSavedJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not remove bookmark.",
      );
    }
  }

  function statusBadge(status: string) {
    switch (status) {
      case "offered":
        return "bg-[#edf8f0] text-[#21643b]";
      case "interview":
        return "bg-blue-50 text-blue-800";
      case "rejected":
        return "bg-[#fff0f0] text-[#9c1b2e]";
      default:
        return "bg-amber-50 text-amber-800";
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
        Loading saved jobs and applications...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[#f5c2c7] bg-[#fff0f0] px-4 py-3 text-sm text-[#9c1b2e]"
        >
          {error}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-[#17223F]">
          My Applications ({applications.length})
        </h2>
        {applications.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm text-[#64748B]">
            You haven&apos;t applied to any postings yet.
          </div>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => (
              <article
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
              >
                <div>
                  <h3 className="text-base font-bold text-[#17223F]">
                    {app.job?.title ?? "Job Posting"}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {app.job?.company?.name ?? "Partner Company"} · Applied{" "}
                    {formatDateTime(app.applied_at)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${statusBadge(
                    app.status,
                  )}`}
                >
                  {app.status}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-[#17223F]">
          Saved Jobs ({savedJobs.length})
        </h2>
        {savedJobs.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm text-[#64748B]">
            No bookmarked jobs yet.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {savedJobs.map((job) => (
              <article
                key={job.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
              >
                <div>
                  <h3 className="text-sm font-bold text-[#17223F]">
                    {job.title}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {job.company?.name ?? "Partner Company"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUnsave(job.id)}
                  className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-[#F8F9FC]"
                >
                  Remove
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
