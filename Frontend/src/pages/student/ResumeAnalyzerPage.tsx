import { FormEvent, useEffect, useState } from "react";
import { getJobPostings, type JobPostingWithDetails } from "../../services/jobs";
import {
  analyzeResume,
  getMyResumeAnalyses,
  getMyResumes,
  type ResumeAnalysisRow,
  type ResumeRow,
  uploadResume,
} from "../../services/resumes";
import { formatDateTime } from "../../utils/roles";

type ResumeAnalyzerPageProps = {
  userId: string;
};

export function ResumeAnalyzerPage({ userId }: ResumeAnalyzerPageProps) {
  const [resumes, setResumes] = useState<ResumeRow[]>([]);
  const [analyses, setAnalyses] = useState<ResumeAnalysisRow[]>([]);
  const [jobs, setJobs] = useState<JobPostingWithDetails[]>([]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [extractedSkills, setExtractedSkills] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      getMyResumes(userId),
      getMyResumeAnalyses(userId),
      getJobPostings(),
    ])
      .then(([resumesData, analysesData, jobsData]) => {
        if (!active) return;
        setResumes(resumesData);
        setAnalyses(analysesData);
        setJobs(jobsData);
        if (resumesData[0]) setSelectedResumeId(resumesData[0].id);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load resume analyzer.",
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

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!selectedFile) {
      setError("Please choose a PDF or DOCX resume file.");
      return;
    }

    setUploading(true);
    try {
      const saved = await uploadResume(userId, selectedFile);
      setResumes((prev) => [saved, ...prev]);
      setSelectedResumeId(saved.id);
      setSelectedFile(null);
      (event.currentTarget.reset as (() => void) | undefined)?.();
      setNotice(`Uploaded "${saved.file_name}" to private storage.`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not upload resume.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyze() {
    if (!selectedResumeId) {
      setError("Please upload or select a resume first.");
      return;
    }
    setAnalyzing(true);
    setError("");
    setNotice("");
    try {
      const result = await analyzeResume(
        selectedResumeId,
        selectedJobId || null,
      );
      setAnalyses((prev) => [result.analysis, ...prev]);
      setExtractedSkills(result.extracted_skills);
      setNotice("Resume analysis complete!");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Analysis failed.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const latestAnalysis = analyses[0] ?? null;
  const jobTitleById = new Map(
    jobs.map((j) => [
      j.id,
      `${j.title}${j.company ? ` (${j.company.name})` : ""}`,
    ]),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="space-y-6 lg:col-span-5">
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#17223F]">
            1. Upload Resume
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            PDF or DOCX (max 10 MB). Stored privately under your account.
          </p>

          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            className="mt-3 block w-full cursor-pointer rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] file:mr-3 file:rounded-md file:border-0 file:bg-[#F1EFFD] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#182B67]"
          />

          <button
            type="submit"
            disabled={uploading}
            className="mt-3 w-full rounded-lg bg-[#17223F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#17223F] disabled:opacity-60"
          >
            {uploading ? "Uploading..." : "Upload Resume"}
          </button>
        </form>

        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-[#17223F]">
            2. Run AI Analysis
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Compare your resume skills against a specific job or all listed
            opportunities.
          </p>

          <div className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-[#17223F]">
              Select Resume
              <select
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F]"
              >
                <option value="">Choose a resume...</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.file_name} ({formatDateTime(r.uploaded_at)})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Target Job Posting (optional)
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F]"
              >
                <option value="">General match across listed jobs</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.company?.name ?? "Partner"}
                  </option>
                ))}
              </select>
            </label>
          </div>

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

          <button
            type="button"
            disabled={analyzing || resumes.length === 0}
            onClick={() => void handleAnalyze()}
            className="mt-4 w-full rounded-lg cm-gradient px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {analyzing ? "Analyzing with AI..." : "Analyze Resume"}
          </button>
        </section>
      </section>

      <section className="space-y-4 lg:col-span-7">
        <h2 className="text-xl font-bold text-[#17223F]">Analysis Results</h2>

        {loading ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            Loading past analyses...
          </div>
        ) : !latestAnalysis ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            Upload a resume and click &ldquo;Analyze Resume&rdquo; to see your
            skill match score and improvement tips.
          </div>
        ) : (
          <div className="space-y-4">
            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase text-[#64748B]">
                    {latestAnalysis.job_posting_id
                      ? jobTitleById.get(latestAnalysis.job_posting_id) ??
                        "Selected Job"
                      : "General Career Match"}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Analyzed {formatDateTime(latestAnalysis.created_at)}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F1EFFD] px-4 py-2 text-center">
                  <p className="text-2xl font-extrabold text-[#363E99]">
                    {Math.round(latestAnalysis.match_percentage ?? 0)}%
                  </p>
                  <p className="text-[11px] font-bold uppercase text-[#182B67]">
                    Match Score
                  </p>
                </div>
              </div>

              {extractedSkills.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-bold uppercase text-[#64748B]">
                    Extracted Resume Skills
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {extractedSkills.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-[#F8F9FC] px-2.5 py-1 text-xs font-medium text-[#17223F]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-bold uppercase text-[#21643b]">
                    Matching Skills
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(latestAnalysis.matching_skills ?? []).length === 0 ? (
                      <span className="text-xs text-[#64748B]">None listed</span>
                    ) : (
                      latestAnalysis.matching_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-[#edf8f0] px-2.5 py-1 text-xs font-semibold text-[#21643b]"
                        >
                          ✓ {s}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-[#9c1b2e]">
                    Missing / Gap Skills
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(latestAnalysis.missing_skills ?? []).length === 0 ? (
                      <span className="text-xs text-[#64748B]">
                        No major gaps detected
                      </span>
                    ) : (
                      latestAnalysis.missing_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-[#fff0f0] px-2.5 py-1 text-xs font-semibold text-[#9c1b2e]"
                        >
                          + {s}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-5 border-t border-[#E5E7EB] pt-4">
                <h3 className="text-xs font-bold uppercase text-[#64748B]">
                  Suggestions to Improve
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#17223F]">
                  {(latestAnalysis.suggestions ?? []).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </article>

            {analyses.length > 1 && (
              <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-sm font-bold text-[#17223F]">
                  Previous Analyses ({analyses.length - 1})
                </h3>
                <ul className="mt-3 space-y-2 text-xs">
                  {analyses.slice(1, 6).map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2"
                    >
                      <span className="font-medium text-[#17223F]">
                        {a.job_posting_id
                          ? jobTitleById.get(a.job_posting_id) ?? "Job Match"
                          : "General Career Match"}
                      </span>
                      <span className="font-bold text-[#363E99]">
                        {Math.round(a.match_percentage ?? 0)}% ·{" "}
                        {formatDateTime(a.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
