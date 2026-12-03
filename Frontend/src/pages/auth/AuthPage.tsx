import { FormEvent, useEffect, useState } from "react";
import { getSupabaseClient } from "../../services/supabase";
import {
  queueOrUploadSignupDocument,
  uploadVerificationDocument,
} from "../../services/verification";
import { getRequiredDocumentLabel } from "../../utils/roles";

type AccountType = "internship_student" | "graduating_student" | "alumni";
export type AuthMode = "login" | "signup" | "forgot";

const accountLabels: Record<AccountType, string> = {
  internship_student: "Internship student",
  graduating_student: "Graduating student",
  alumni: "Alumni",
};

type AuthPageProps = {
  initialError?: string;
  initialMode?: AuthMode;
  isRecovery?: boolean;
  onModeChange?: (mode: AuthMode) => void;
  onRecoveryComplete?: () => void;
  onBackHome?: () => void;
};

export function AuthPage({
  initialError = "",
  initialMode = "login",
  isRecovery = false,
  onModeChange,
  onRecoveryComplete,
  onBackHome,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [accountType, setAccountType] = useState<AccountType>("internship_student");
  const [verificationFile, setVerificationFile] = useState<File | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setNotice("");
    onModeChange?.(next);
  }

  async function handleResendConfirmation() {
    const email = loginEmail.trim();
    if (!email) {
      setError("Enter your email above first, then click Resend confirmation.");
      return;
    }
    setResending(true);
    setError("");
    setNotice("");
    try {
      const { error: resendError } = await getSupabaseClient().auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (resendError) throw resendError;
      setNotice(`Confirmation email resent to ${email}. Check your inbox or spam.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not resend confirmation email.",
      );
    } finally {
      setResending(false);
    }
  }

  async function handleRecoverySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");

    try {
      if (password.length < 8) {
        throw new Error("Password must be at least 8 characters.");
      }
      if (password !== confirmPassword) {
        throw new Error("Passwords do not match.");
      }

      const { error: updateError } = await getSupabaseClient().auth.updateUser({
        password,
      });
      if (updateError) throw updateError;

      setNotice("Password updated! Taking you to your account...");
      onRecoveryComplete?.();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update your password.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    try {
      const supabase = getSupabaseClient();

      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email,
          { redirectTo: window.location.origin },
        );
        if (resetError) throw resetError;
        setNotice(
          "If an account exists for that email, a password reset link has been sent.",
        );
        return;
      }

      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      } else {
        const fullName = String(form.get("fullName") ?? "").trim();
        const campus = String(form.get("campus") ?? "").trim();
        const selectedAccountType = String(form.get("accountType") ?? "") as AccountType;
        const privacyConsent = form.get("privacyConsent") === "on";
        const graduationYear = String(form.get("graduationYear") ?? "").trim();

        if (!privacyConsent) {
          throw new Error(
            "Please review and accept the privacy notice to continue.",
          );
        }
        if (!verificationFile) {
          throw new Error(
            `Please upload your ${getRequiredDocumentLabel(selectedAccountType)}.`,
          );
        }
        if (
          !["application/pdf", "image/jpeg", "image/png"].includes(
            verificationFile.type,
          )
        ) {
          throw new Error("Verification document must be a PDF, JPG, or PNG.");
        }
        if (verificationFile.size > 10 * 1024 * 1024) {
          throw new Error("Verification document must be 10 MB or smaller.");
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName,
              campus,
              account_type: selectedAccountType,
              graduation_year: graduationYear,
              privacy_consent: true,
            },
          },
        });
        if (signUpError) throw signUpError;

        let uploadState: "uploaded" | "queued" = "queued";
        if (data.user) {
          if (data.session) {
            await uploadVerificationDocument(
              data.user.id,
              selectedAccountType,
              verificationFile,
            );
            uploadState = "uploaded";
          } else {
            uploadState = await queueOrUploadSignupDocument(
              data.user.id,
              verificationFile,
            );
          }
        }
        setVerificationFile(null);
        setNotice(
          uploadState === "uploaded"
            ? "Account created and verification document uploaded! Please confirm your email if required."
            : "Account created! Confirm your email, then sign in—your document will finish uploading automatically.",
        );
        switchMode("login");
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (isRecovery) {
    return (
      <main className="page-shell">
        <section className="auth-card">
          <div className="brand-mark" aria-hidden="true">
            CM
          </div>
          <p className="eyebrow">SAN SEBASTIAN COLLEGE</p>
          <h1>Set a new password</h1>
          <p className="muted">
            Enter a new password for your CareerMatch account.
          </p>

          <form className="auth-form" onSubmit={handleRecoverySubmit}>
            <label>
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            <label>
              Confirm new password
              <input
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>

            {error && (
              <p className="feedback error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="feedback success" role="status">
                {notice}
              </p>
            )}

            <button
              className="button primary-button"
              disabled={busy}
              type="submit"
            >
              {busy ? "Updating..." : "Update password"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <section className="auth-card">
        <div className="brand-mark" aria-hidden="true">
          CM
        </div>
        <p className="eyebrow">SAN SEBASTIAN COLLEGE</p>
        <h1>
          {mode === "login"
            ? "Welcome back"
            : mode === "forgot"
              ? "Reset your password"
              : "Create your account"}
        </h1>
        <p className="muted">
          {mode === "login"
            ? "Sign in with your personal email to continue."
            : mode === "forgot"
              ? "Enter your personal email and we will send you a reset link."
              : "Join Sebastianian students and alumni finding their next opportunity."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <>
              <label>
                Full name
                <input
                  name="fullName"
                  autoComplete="name"
                  required
                  maxLength={120}
                />
              </label>
              <label>
                Personal email
                <input name="email" type="email" autoComplete="email" required />
                <span className="optional">
                  Use an email account you personally control, not your school
                  email.
                </span>
              </label>
              <label>
                Campus
                <select name="campus" defaultValue="Manila" required>
                  <option value="Manila">Manila</option>
                  <option value="Cavite">Cavite</option>
                  <option value="Canlubang">Canlubang</option>
                </select>
              </label>
              <label>
                Account type
                <select
                  name="accountType"
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  required
                >
                  {(Object.entries(accountLabels) as [AccountType, string][]).map(
                    ([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                {getRequiredDocumentLabel(accountType)}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) =>
                    setVerificationFile(e.target.files?.[0] ?? null)
                  }
                  required
                />
                <span className="optional">
                  {accountType === "alumni"
                    ? "Upload a clear photo or PDF of your Transcript of Records (TOR) (max 10 MB)."
                    : "Upload a clear photo or PDF of your current Study Load (max 10 MB)."}
                </span>
              </label>
              <label>
                Graduation year <span className="optional">(optional)</span>
                <input
                  name="graduationYear"
                  type="number"
                  min="1950"
                  max="2100"
                  inputMode="numeric"
                />
              </label>
            </>
          )}

          {(mode === "login" || mode === "forgot") && (
            <label>
              Personal email
              <input
                name="email"
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
            </label>
          )}

          {mode !== "forgot" && (
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={8}
                required
              />
            </label>
          )}

          {mode === "login" && (
            <div className="text-right">
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-xs font-semibold text-[#363E99] hover:underline"
              >
                Forgot password?
              </button>
            </div>
          )}

          {mode === "signup" && (
            <label className="consent-row">
              <input name="privacyConsent" type="checkbox" required />
              <span>
                I agree to the collection and use of my information for account
                verification and career matching in accordance with the Data
                Privacy Act.
              </span>
            </label>
          )}

          {error && (
            <div className="feedback error" role="alert">
              <p>{error}</p>
              {mode === "login" &&
                error.toLowerCase().includes("not confirmed") && (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendConfirmation()}
                    className="mt-2 text-xs font-semibold text-[#182B67] underline"
                  >
                    {resending ? "Sending..." : "Resend confirmation email"}
                  </button>
                )}
            </div>
          )}
          {notice && (
            <p className="feedback success" role="status">
              {notice}
            </p>
          )}

          <button className="button primary-button" disabled={busy} type="submit">
            {busy
              ? "Please wait..."
              : mode === "login"
                ? "Sign in"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Create account"}
          </button>
        </form>

        <p className="switch-mode">
          {mode === "login" ? (
            <>
              New to CareerMatch?{" "}
              <button type="button" onClick={() => switchMode("signup")}>
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button type="button" onClick={() => switchMode("login")}>
                Sign in
              </button>
            </>
          )}
        </p>

        {onBackHome && (
          <p className="mt-3 text-center">
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-semibold text-[#64748B] hover:text-[#182B67]"
            >
              ← Back to CareerMatch home
            </button>
          </p>
        )}
      </section>
    </main>
  );
}
