# CareerMatch

CareerMatch is a career and internship platform for San Sebastian College students (Manila, Cavite, and other campuses) and alumni. It connects verified users with partner companies, provides personalized job recommendations, and uses server-side Gemini AI for resume analysis and career chat.

The active React + TypeScript application is in `Frontend/`; the original static HTML/CSS/JS prototype is preserved in `Frontend/legacy/`.

## Stack

- **Frontend**: React 19, Vite 7, TypeScript, Tailwind CSS v4
- **Backend / Database**: Supabase Auth (personal email + confirmation), Postgres with Row Level Security (RLS) on every table, private Storage buckets (`verification-documents`, `resumes`), and Supabase Edge Functions
- **AI**: Google Gemini API (`gemini-2.5-flash`), called **only** from Supabase Edge Functions (never from the browser)

## Project Layout

```text
CareerMatch/
├── Frontend/
│   ├── src/
│   │   ├── components/       # Navbar with unread notifications
│   │   ├── pages/
│   │   │   ├── auth/         # Personal-email login & signup with Data Privacy consent
│   │   │   ├── student/      # WaitingVerification, JobsAndCompanies, Applications, ProfileAndMatches, ResumeAnalyzer, CareerChat
│   │   │   ├── admin/        # AdminStatsBar, CompaniesPage, JobPostingsPage
│   │   │   ├── superadmin/   # VerificationQueuePage, UsersAndAdminsPage
│   │   │   └── shared/       # LandingPage, VerifiedDashboardShell
│   │   ├── services/         # Supabase client & typed API modules
│   │   ├── types/            # Database TypeScript definitions
│   │   └── utils/            # Role/document helpers & recommendation scoring
│   ├── legacy/               # Preserved static HTML/CSS/JS prototype
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── supabase/
│   ├── functions/
│   │   ├── manage-admin/     # Super Admin: create verified Admin accounts
│   │   ├── analyze-resume/   # Verified-only, rate-limited Gemini resume analyzer
│   │   └── career-chat/      # Verified-only, rate-limited Gemini career chat
│   ├── migrations/
│   │   ├── 202611170001_initial_schema.sql
│   │   ├── 202611180001_admin_management.sql
│   │   └── 202611180002_ai_rate_limits.sql
│   ├── seed.sql              # Super Admin promotion script
│   └── config.toml
├── .env.example
├── .gitignore
└── README.md
```

## Local Setup

1. **Install Node.js** 20.19+ or 22.12+ and `npm`.
2. **Create a Supabase project** at [supabase.com](https://supabase.com/) with Email/Password auth and email confirmation enabled.
3. **Configure environment variables**:
   - Copy `.env.example` to `.env` in the project root.
   - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public `anon` / publishable key). Never put the `service_role` key or `GEMINI_API_KEY` in `.env` or any `VITE_` variable.
4. **Run SQL migrations** (in order) in **Supabase Dashboard → SQL Editor** (or via `supabase db push`):
   - `supabase/migrations/202611170001_initial_schema.sql`
   - `supabase/migrations/202611180001_admin_management.sql`
   - `supabase/migrations/202611180002_ai_rate_limits.sql`
5. **Configure Auth URLs**:
   - In **Authentication → URL Configuration**, set **Site URL** to `http://127.0.0.1:5173` and add `http://localhost:5173` under **Redirect URLs**.
   - Configure a custom SMTP provider before testing confirmation emails in production (Supabase's built-in mailer is rate-limited).
6. **Start the frontend**:
   ```sh
   cd Frontend
   npm install
   npm run dev
   ```

## Seed the First Super Admin

1. Sign up on the CareerMatch app (`http://127.0.0.1:5173/`) using the Super Admin's personal email and password, and confirm the email (or confirm the user in **Authentication → Users**).
2. Run `supabase/seed.sql` in **Supabase Dashboard → SQL Editor** (replacing the placeholder email with the email you signed up with).

## Deploy Edge Functions (for AI & Admin Creation)

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set GEMINI_API_KEY=your-gemini-api-key
supabase functions deploy manage-admin
supabase functions deploy analyze-resume
supabase functions deploy career-chat
```

## Main Flow Verification Checklist

- **Signup & Email Confirmation**: Sign up with a personal email, campus, role (`internship_student`, `graduating_student`, or `alumni`), and privacy consent; confirm that unconfirmed accounts cannot sign in and confirmed accounts start as `pending`.
- **Verification Upload & Re-upload**: Sign in as a `pending` student/alumni, upload a Study Load (students) or TOR (alumni) to the private `verification-documents` bucket, and verify another user cannot access the file.
- **Super Admin Approval / Rejection**: Sign in as `super_admin`, open **Verification Queue**, preview the document via signed URL, test **Reject** (with reason) → verify in-app notification + re-upload, then **Approve** → verify full dashboard access unlocks.
- **Admin & Jobs**: Add a partner company, publish a job posting with required skills, bookmark/apply as a verified student, and update application status as Admin.
- **AI Resume Analyzer & Career Chat**: Upload a PDF/DOCX resume, run analysis, and verify `pending`/`rejected` users are blocked (`403`) by both RLS and Edge Functions while `verified` users receive match scores, skill gaps, and persistent chat history (rate-limited at 20 requests/hour).
