import { useState } from "react";
import type { NotificationRow } from "../services/notifications";
import type { ProfileRow } from "../services/verification";
import { formatDateTime, ROLE_LABELS } from "../utils/roles";

type NavbarProps = {
  profile: ProfileRow;
  userEmail: string;
  notifications: NotificationRow[];
  onMarkRead: (id: string) => Promise<void>;
  onSignOut: () => Promise<void>;
};

export function Navbar({
  profile,
  userEmail,
  notifications,
  onMarkRead,
  onSignOut,
}: NavbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur">
      <div className="cm-gradient h-1 w-full" aria-hidden="true" />
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div
            className="cm-gradient grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold tracking-wide text-white shadow-sm"
            aria-hidden="true"
          >
            CM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-[#17223F]">
                CareerMatch
              </span>
              <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-xs font-semibold text-[#363E99]">
                {ROLE_LABELS[profile.role]}
              </span>
            </div>
            <p className="hidden text-xs text-[#64748B] sm:block">
              San Sebastian College · {profile.campus}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="cm-btn-secondary h-10 px-3 text-sm"
            >
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="cm-gradient grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-sm font-bold text-[#17223F]">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs font-semibold text-[#64748B] hover:text-[#182B67]"
                  >
                    Close
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#64748B]">
                    No notifications yet.
                  </p>
                ) : (
                  <ul className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          n.read_at
                            ? "border-[#E5E7EB] bg-white text-[#64748B]"
                            : "border-[#363E99]/30 bg-[#F1EFFD] text-[#17223F]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-[#17223F]">{n.title}</p>
                          {!n.read_at && (
                            <button
                              type="button"
                              onClick={() => void onMarkRead(n.id)}
                              className="shrink-0 font-semibold text-[#363E99] hover:underline"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p className="mt-1 leading-relaxed">{n.body}</p>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          {formatDateTime(n.created_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="hidden text-right md:block">
            <p className="text-sm font-semibold text-[#17223F]">
              {profile.full_name}
            </p>
            <p className="text-xs text-[#64748B]">{userEmail}</p>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="cm-btn-secondary h-10 bg-[#F1EFFD] px-3.5 text-sm text-[#182B67]"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
