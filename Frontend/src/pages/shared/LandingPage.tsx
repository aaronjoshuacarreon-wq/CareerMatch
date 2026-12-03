type LandingPageProps = {
  onOpenAuth: (mode: "login" | "signup") => void;
};

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#F8F9FC] text-[#17223F]">
      <header className="border-b border-[#E5E7EB] bg-white/95 backdrop-blur">
        <div className="cm-gradient h-1 w-full" aria-hidden="true" />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="cm-gradient grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold tracking-wide text-white shadow-sm"
              aria-hidden="true"
            >
              CM
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[#17223F]">
                CareerMatch
              </span>
              <p className="text-xs text-[#64748B]">
                San Sebastian College · Manila, Cavite &amp; Campuses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="cm-btn-secondary px-4 py-2 text-sm"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="cm-btn-primary px-4 py-2 text-sm"
            >
              Create account
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-block rounded-full bg-[#F1EFFD] px-3 py-1 text-xs font-extrabold tracking-widest text-[#363E99]">
                FOR SEBASTIANIAN STUDENTS &amp; ALUMNI
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#17223F] sm:text-5xl">
                Connect with partner companies and match your skills with AI.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#64748B]">
                CareerMatch helps 4th-year internship students, graduating
                students, and alumni discover verified San Sebastian College
                partner organizations, analyze resumes, and receive personalized
                career guidance.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup")}
                  className="cm-btn-primary px-6 py-3 text-sm"
                >
                  Get Started with Personal Email
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="cm-btn-secondary px-6 py-3 text-sm"
                >
                  Sign in to Existing Account
                </button>
              </div>
            </div>

            <div className="cm-gradient rounded-2xl p-6 text-white shadow-xl lg:col-span-5">
              <p className="text-xs font-extrabold tracking-widest text-[#F1EFFD]/90">
                HOW VERIFICATION WORKS
              </p>
              <ol className="mt-4 space-y-4 text-sm">
                <li className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <p className="font-bold text-white">
                      Sign up with your personal email
                    </p>
                    <p className="text-xs text-white/80">
                      Choose Internship Student, Graduating Student, or Alumni
                      and confirm your email.
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold text-white">
                    2
                  </span>
                  <div>
                    <p className="font-bold text-white">
                      Upload proof of enrollment or TOR
                    </p>
                    <p className="text-xs text-white/80">
                      Students upload their Study Load; Alumni upload their
                      Transcript of Records privately.
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold text-white">
                    3
                  </span>
                  <div>
                    <p className="font-bold text-white">
                      Unlock jobs, AI Resume Analyzer &amp; Chat
                    </p>
                    <p className="text-xs text-white/80">
                      Once approved by your campus Admin or Super Admin, browse
                      partner companies and get AI-powered matches.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section className="border-t border-[#E5E7EB] bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-center text-2xl font-bold text-[#17223F]">
              Built for Sebastianian Career Readiness
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: "Partner Companies",
                  desc: "Filter verified internships and jobs by campus area, industry, and role type.",
                },
                {
                  title: "Skill-Based Matches",
                  desc: "Personalized job recommendations scored against your profile and skills.",
                },
                {
                  title: "AI Resume Analyzer",
                  desc: "Upload PDF or DOCX resumes to spot matching skills, gaps, and tips.",
                },
                {
                  title: "AI Career Chat",
                  desc: "Ask questions about listed companies, interviews, and career paths anytime.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E5E7EB] bg-[#F8F9FC] p-5 transition hover:border-[#363E99]/40"
                >
                  <div className="cm-gradient mb-3 h-1.5 w-10 rounded-full" />
                  <h3 className="text-sm font-bold text-[#17223F]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
