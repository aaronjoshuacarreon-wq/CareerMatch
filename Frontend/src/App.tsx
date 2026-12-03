import { useCallback, useEffect, useState } from "react";
import { Navbar } from "./components/Navbar";
import { AuthPage, type AuthMode } from "./pages/auth/AuthPage";
import { LandingPage } from "./pages/shared/LandingPage";
import { VerifiedDashboardShell } from "./pages/shared/VerifiedDashboardShell";
import { WaitingVerificationPage } from "./pages/student/WaitingVerificationPage";
import {
  getNotifications,
  markNotificationRead,
  type NotificationRow,
} from "./services/notifications";
import { getSupabaseClient } from "./services/supabase";
import type { ProfileRow } from "./services/verification";

type SignedOutView = "landing" | AuthMode;

function configurationMessage() {
  return "Supabase is not configured. Copy .env.example to .env, add your project URL and anon key, then restart the dev server.";
}

function readSignedOutHash(): SignedOutView {
  const hash = window.location.hash;
  if (hash === "#/login") return "login";
  if (hash === "#/signup") return "signup";
  if (hash === "#/forgot-password") return "forgot";
  return "landing";
}

function writeSignedOutHash(view: SignedOutView) {
  const target =
    view === "landing"
      ? "#/"
      : view === "forgot"
        ? "#/forgot-password"
        : `#/${view}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

export default function App() {
  const [loadingSession, setLoadingSession] = useState(true);
  const [authView, setAuthView] = useState<SignedOutView>(() =>
    readSignedOutHash(),
  );
  const [isRecovery, setIsRecovery] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  const loadAccountState = useCallback(async (userId: string, email: string) => {
    setError("");
    try {
      const supabase = getSupabaseClient();
      const [profileRes, notifs] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).single(),
        getNotifications(userId),
      ]);
      if (profileRes.error) throw profileRes.error;
      setProfile(profileRes.data);
      setUserEmail(email);
      setNotifications(notifs);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load your profile.",
      );
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      if (!profile) {
        setAuthView(readSignedOutHash());
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [profile]);

  useEffect(() => {
    let active = true;
    try {
      const supabase = getSupabaseClient();

      void supabase.auth
        .getSession()
        .then(async ({ data, error: sessionError }) => {
          if (!active) return;
          if (sessionError) {
            setError(sessionError.message);
            return;
          }
          if (data.session) {
            await loadAccountState(
              data.session.user.id,
              data.session.user.email ?? "",
            );
          }
        })
        .catch((caught: unknown) => {
          if (active) {
            setError(
              caught instanceof Error
                ? caught.message
                : "Could not restore your session.",
            );
          }
        })
        .finally(() => {
          if (active) setLoadingSession(false);
        });

      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === "PASSWORD_RECOVERY") {
          setIsRecovery(true);
        }
        if (session) {
          void loadAccountState(session.user.id, session.user.email ?? "");
        } else {
          setProfile(null);
          setUserEmail("");
          setNotifications([]);
          setIsRecovery(false);
        }
      });

      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : configurationMessage(),
      );
      setLoadingSession(false);
      return () => {
        active = false;
      };
    }
  }, [loadAccountState]);

  async function handleRefresh() {
    if (!profile) return;
    await loadAccountState(profile.id, userEmail);
  }

  async function handleMarkNotificationRead(id: string) {
    await markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, read_at: new Date().toISOString() } : n,
      ),
    );
  }

  async function handleSignOut() {
    setError("");
    try {
      const { error: signOutError } = await getSupabaseClient().auth.signOut();
      if (signOutError) throw signOutError;
      setProfile(null);
      setUserEmail("");
      setNotifications([]);
      setIsRecovery(false);
      setAuthView("landing");
      writeSignedOutHash("landing");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign out.");
    }
  }

  if (loadingSession) {
    return (
      <main className="page-shell">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-8 py-6 text-sm font-medium text-[#64748B] shadow-sm">
          Loading CareerMatch...
        </div>
      </main>
    );
  }

  if (isRecovery) {
    return (
      <AuthPage
        isRecovery
        onRecoveryComplete={() => {
          setIsRecovery(false);
          window.location.hash = "#/";
        }}
      />
    );
  }

  if (!profile) {
    if (authView === "landing" && !error) {
      return (
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthView(mode);
            writeSignedOutHash(mode);
          }}
        />
      );
    }
    return (
      <AuthPage
        initialError={error}
        initialMode={authView === "landing" ? "login" : authView}
        onModeChange={(nextMode) => {
          setAuthView(nextMode);
          writeSignedOutHash(nextMode);
        }}
        onBackHome={() => {
          setError("");
          setAuthView("landing");
          writeSignedOutHash("landing");
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC]">
      <Navbar
        profile={profile}
        userEmail={userEmail}
        notifications={notifications}
        onMarkRead={handleMarkNotificationRead}
        onSignOut={handleSignOut}
      />

      {error && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <p
            role="alert"
            className="rounded-xl border border-[#f5c2c7] bg-[#fff0f0] px-4 py-3 text-sm text-[#9c1b2e]"
          >
            {error}
          </p>
        </div>
      )}

      {profile.verification_status === "verified" ? (
        <VerifiedDashboardShell
          profile={profile}
          onProfileUpdated={(updated) => setProfile(updated)}
        />
      ) : (
        <WaitingVerificationPage
          profile={profile}
          notifications={notifications}
          onRefresh={handleRefresh}
        />
      )}
    </div>
  );
}
