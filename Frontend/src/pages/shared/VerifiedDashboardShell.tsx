import { useEffect, useState } from "react";
import type { ProfileRow } from "../../services/verification";
import { ROLE_LABELS } from "../../utils/roles";
import { AdminStatsBar } from "../admin/AdminStatsBar";
import { CompaniesPage } from "../admin/CompaniesPage";
import { JobPostingsPage } from "../admin/JobPostingsPage";
import { ApplicationsPage } from "../student/ApplicationsPage";
import { CareerChatPage } from "../student/CareerChatPage";
import { JobsAndCompaniesPage } from "../student/JobsAndCompaniesPage";
import { ProfileAndMatchesPage } from "../student/ProfileAndMatchesPage";
import { ResumeAnalyzerPage } from "../student/ResumeAnalyzerPage";
import { UsersAndAdminsPage } from "../superadmin/UsersAndAdminsPage";
import { VerificationQueuePage } from "../superadmin/VerificationQueuePage";

type VerifiedDashboardShellProps = {
  profile: ProfileRow;
  onProfileUpdated: (updated: ProfileRow) => void;
};

type AdminTab = "verification" | "companies" | "jobs" | "users";
type StudentTab =
  | "browse"
  | "applications"
  | "recommendations"
  | "resume"
  | "chat";

const ADMIN_TABS: AdminTab[] = ["verification", "companies", "jobs", "users"];
const STUDENT_TABS: StudentTab[] = [
  "browse",
  "applications",
  "recommendations",
  "resume",
  "chat",
];

function readTabFromHash<T extends string>(allowed: T[], fallback: T): T {
  const slug = window.location.hash.replace(/^#\/?/, "") as T;
  return allowed.includes(slug) ? slug : fallback;
}

export function VerifiedDashboardShell({
  profile,
  onProfileUpdated,
}: VerifiedDashboardShellProps) {
  const isSuperAdmin = profile.role === "super_admin";
  const isAdmin = profile.role === "admin" || isSuperAdmin;

  const allowedAdminTabs: AdminTab[] = isSuperAdmin
    ? ADMIN_TABS
    : ["verification", "companies", "jobs"];
  const defaultAdminTab: AdminTab = "verification";

  const [adminTab, setAdminTab] = useState<AdminTab>(() =>
    readTabFromHash(allowedAdminTabs, defaultAdminTab),
  );
  const [studentTab, setStudentTab] = useState<StudentTab>(() =>
    readTabFromHash(STUDENT_TABS, "browse"),
  );
  const [statsVersion, setStatsVersion] = useState(0);

  useEffect(() => {
    const onHashChange = () => {
      if (isAdmin) {
        setAdminTab(readTabFromHash(allowedAdminTabs, defaultAdminTab));
      } else {
        setStudentTab(readTabFromHash(STUDENT_TABS, "browse"));
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [isAdmin, isSuperAdmin]);

  function selectAdminTab(tab: AdminTab) {
    setAdminTab(tab);
    window.location.hash = `#/${tab}`;
  }

  function selectStudentTab(tab: StudentTab) {
    setStudentTab(tab);
    window.location.hash = `#/${tab}`;
  }

  if (isAdmin) {
    const tabs: [AdminTab, string][] = isSuperAdmin
      ? [
          ["verification", "Verification Queue"],
          ["companies", "Partner Companies"],
          ["jobs", "Job Postings"],
          ["users", "Users & Admins"],
        ]
      : [
          ["verification", "Verification Queue"],
          ["companies", "Partner Companies"],
          ["jobs", "Job Postings"],
        ];

    return (
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="cm-gradient flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-white shadow-md">
          <div>
            <p className="text-xs font-extrabold tracking-widest text-[#F1EFFD]/90">
              {isSuperAdmin ? "SUPER ADMIN PANEL" : "ADMIN PANEL"}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Welcome, {profile.full_name}
            </h1>
          </div>

          <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => selectAdminTab(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  adminTab === key
                    ? "bg-white text-[#121B43] shadow-sm"
                    : "bg-white/12 text-white hover:bg-white/20"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <AdminStatsBar refreshTrigger={statsVersion} />

        {adminTab === "verification" ? (
          <VerificationQueuePage
            campusLabel={isSuperAdmin ? null : profile.campus}
          />
        ) : adminTab === "companies" ? (
          <CompaniesPage
            currentUserId={profile.id}
            onStatsChange={() => setStatsVersion((v) => v + 1)}
          />
        ) : adminTab === "jobs" ? (
          <JobPostingsPage
            currentUserId={profile.id}
            onStatsChange={() => setStatsVersion((v) => v + 1)}
          />
        ) : adminTab === "users" && isSuperAdmin ? (
          <UsersAndAdminsPage currentUserId={profile.id} />
        ) : null}
      </main>
    );
  }

  const studentTabs: [StudentTab, string][] = [
    ["browse", "Jobs & Companies"],
    ["applications", "Saved & Applications"],
    ["recommendations", "Profile & Matches"],
    ["resume", "AI Resume Analyzer"],
    ["chat", "AI Career Chat"],
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="cm-gradient flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-white shadow-md">
        <div>
          <p className="text-xs font-extrabold tracking-widest text-[#F1EFFD]/90">
            VERIFIED {ROLE_LABELS[profile.role].toUpperCase()}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Welcome, {profile.full_name}
          </h1>
        </div>

        <nav className="flex flex-wrap gap-2" aria-label="CareerMatch sections">
          {studentTabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => selectStudentTab(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                studentTab === key
                  ? "bg-white text-[#121B43] shadow-sm"
                  : "bg-white/12 text-white hover:bg-white/20"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      {studentTab === "browse" ? (
        <JobsAndCompaniesPage userId={profile.id} />
      ) : studentTab === "applications" ? (
        <ApplicationsPage userId={profile.id} />
      ) : studentTab === "recommendations" ? (
        <ProfileAndMatchesPage
          profile={profile}
          onProfileUpdated={onProfileUpdated}
        />
      ) : studentTab === "resume" ? (
        <ResumeAnalyzerPage userId={profile.id} />
      ) : (
        <CareerChatPage userId={profile.id} />
      )}
    </main>
  );
}
