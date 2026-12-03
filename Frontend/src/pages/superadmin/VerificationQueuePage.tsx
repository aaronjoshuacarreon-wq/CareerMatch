import { useEffect, useMemo, useState } from "react";
import {
  getSignedVerificationUrl,
  getVerificationQueue,
  reviewVerification,
  type VerificationQueueItem,
} from "../../services/verification";
import type { VerificationStatus } from "../../types/database.types";
import {
  formatDateTime,
  formatDocumentType,
  ROLE_LABELS,
  STATUS_LABELS,
} from "../../utils/roles";

type FilterTab = "pending" | "rejected" | "verified" | "all";

type VerificationQueuePageProps = {
  campusLabel?: string | null;
};

export function VerificationQueuePage({
  campusLabel = null,
}: VerificationQueuePageProps) {
  const [items, setItems] = useState<VerificationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<FilterTab>("pending");
  const [search, setSearch] = useState("");

  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [rejectingUserId, setRejectingUserId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const [selectedItem, setSelectedItem] =
    useState<VerificationQueueItem | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingDocs, setLoadingDocs] = useState(false);

  async function loadQueue() {
    setLoading(true);
    setError("");
    try {
      const data = await getVerificationQueue();
      setItems(data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load verification queue.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  const counts = useMemo(() => {
    const map: Record<FilterTab, number> = {
      pending: 0,
      rejected: 0,
      verified: 0,
      all: items.length,
    };
    for (const item of items) {
      const s = item.profile.verification_status;
      if (s === "pending" || s === "rejected" || s === "verified") {
        map[s] += 1;
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(({ profile }) => {
      if (filter !== "all" && profile.verification_status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        profile.full_name.toLowerCase().includes(q) ||
        profile.campus.toLowerCase().includes(q) ||
        ROLE_LABELS[profile.role].toLowerCase().includes(q)
      );
    });
  }, [items, filter, search]);

  async function openApplicantModal(item: VerificationQueueItem) {
    setSelectedItem(item);
    setSignedUrls({});
    setError("");
    if (item.documents.length === 0) return;

    setLoadingDocs(true);
    try {
      const entries = await Promise.all(
        item.documents.map(async (doc) => {
          const url = await getSignedVerificationUrl(doc.storage_path);
          return [doc.id, url] as const;
        }),
      );
      setSignedUrls(Object.fromEntries(entries));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load documents.",
      );
    } finally {
      setLoadingDocs(false);
    }
  }

  async function handleApprove(userId: string, fullName: string) {
    setBusyUserId(userId);
    setError("");
    setNotice("");
    try {
      await reviewVerification(userId, true);
      setNotice(`Approved ${fullName}. They have been notified in-app.`);
      setSelectedItem(null);
      await loadQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Approval failed.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRejectSubmit(userId: string, fullName: string) {
    if (!rejectReason.trim()) {
      setError("Please enter a rejection reason before submitting.");
      return;
    }
    setBusyUserId(userId);
    setError("");
    setNotice("");
    try {
      await reviewVerification(userId, false, rejectReason);
      setRejectingUserId(null);
      setRejectReason("");
      setSelectedItem(null);
      setNotice(`Rejected ${fullName} and sent them the feedback.`);
      await loadQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rejection failed.");
    } finally {
      setBusyUserId(null);
    }
  }

  function badgeClasses(status: VerificationStatus) {
    switch (status) {
      case "verified":
        return "bg-[#edf8f0] text-[#21643b]";
      case "rejected":
        return "bg-[#fff0f0] text-[#9c1b2e]";
      case "disabled":
        return "bg-gray-100 text-gray-700";
      default:
        return "bg-amber-50 text-amber-800";
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Verification Queue
          </h2>
          <p className="text-sm text-[#64748B]">
            {campusLabel
              ? `Click any applicant to inspect their uploaded Study Load or TOR (${campusLabel} campus).`
              : "Click any applicant to inspect their uploaded Study Load or TOR across all campuses."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue()}
          disabled={loading}
          className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#17223F] transition hover:bg-[#F8F9FC] disabled:opacity-60"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(["pending", "rejected", "verified", "all"] as FilterTab[]).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold capitalize transition ${
                  filter === tab
                    ? "cm-gradient text-white"
                    : "border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8F9FC]"
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            ),
          )}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, campus, or role..."
          className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none sm:w-64"
        />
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
          Loading verification requests...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          No accounts match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const { profile, latestDocument, documents } = item;
            const isBusy = busyUserId === profile.id;
            const canReview =
              profile.verification_status === "pending" ||
              profile.verification_status === "rejected";

            return (
              <article
                key={profile.id}
                role="button"
                tabIndex={0}
                onClick={() => void openApplicantModal(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void openApplicantModal(item);
                  }
                }}
                className="cursor-pointer rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition hover:border-[#363E99]/40 hover:bg-[#fffcfd]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#17223F]">
                        {profile.full_name}
                      </h3>
                      <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-xs font-semibold text-[#182B67]">
                        {ROLE_LABELS[profile.role]}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClasses(
                          profile.verification_status,
                        )}`}
                      >
                        {STATUS_LABELS[profile.verification_status]}
                      </span>
                    </div>

                    <p className="text-xs text-[#64748B]">
                      Campus: <strong>{profile.campus}</strong>
                      {profile.graduation_year
                        ? ` · Graduating ${profile.graduation_year}`
                        : ""}
                      {" · "}Joined {formatDateTime(profile.created_at)}
                    </p>

                    {latestDocument ? (
                      <p className="text-xs font-medium text-[#21643b]">
                        {documents.length} document
                        {documents.length > 1 ? "s" : ""} uploaded (
                        {formatDocumentType(latestDocument.document_type)}) —{" "}
                        <span className="underline">Click card to view</span>
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-amber-700">
                        No verification document uploaded yet —{" "}
                        <span className="underline">Click for details</span>
                      </p>
                    )}

                    {profile.rejection_reason && (
                      <p className="mt-1 text-xs text-[#9c1b2e]">
                        Last rejection reason: {profile.rejection_reason}
                      </p>
                    )}
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void openApplicantModal(item)}
                      className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#17223F] transition hover:bg-[#F8F9FC]"
                    >
                      View Details
                    </button>

                    {canReview && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleApprove(profile.id, profile.full_name)
                          }
                          className="rounded-lg bg-[#21643b] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#194e2e] disabled:opacity-60"
                        >
                          {isBusy ? "Saving..." : "Approve"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingUserId(
                              rejectingUserId === profile.id ? null : profile.id,
                            );
                            setRejectReason("");
                          }}
                          className="rounded-lg bg-[#fff0f0] px-3.5 py-2 text-xs font-semibold text-[#9c1b2e] transition hover:bg-[#fde0e0] disabled:opacity-60"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {rejectingUserId === profile.id && (
                  <div
                    className="mt-4 rounded-xl border border-[#f5c2c7] bg-[#fff8f8] p-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <label className="block text-xs font-semibold text-[#17223F]">
                      Rejection reason (sent to the user)
                      <textarea
                        rows={2}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="e.g., Study load image is blurry or missing current semester."
                        className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
                      />
                    </label>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleRejectSubmit(profile.id, profile.full_name)
                        }
                        className="rounded-lg cm-gradient px-4 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                      >
                        {isBusy ? "Submitting..." : "Confirm Rejection"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingUserId(null)}
                        className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#64748B]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Verification details for ${selectedItem.profile.full_name}`}
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-[#17223F]">
                  {selectedItem.profile.full_name}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {ROLE_LABELS[selectedItem.profile.role]} · Campus:{" "}
                  <strong>{selectedItem.profile.campus}</strong>
                  {selectedItem.profile.graduation_year
                    ? ` · Graduating ${selectedItem.profile.graduation_year}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg bg-[#F1EFFD] px-3 py-1.5 text-xs font-semibold text-[#182B67] hover:bg-[#E5E7EB]"
              >
                Close
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto bg-[#F8F9FC] p-6">
              {selectedItem.documents.length === 0 ? (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 text-center text-sm text-[#64748B]">
                  This user has not uploaded a verification document yet.
                </div>
              ) : loadingDocs ? (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 text-center text-sm text-[#64748B]">
                  Loading signed document preview...
                </div>
              ) : (
                selectedItem.documents.map((doc) => {
                  const url = signedUrls[doc.id];
                  const isPdf = doc.storage_path.toLowerCase().endsWith(".pdf");
                  const fileName =
                    doc.storage_path.split("/").pop() ?? doc.storage_path;

                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#17223F]">
                            {formatDocumentType(doc.document_type)} — {fileName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Submitted {formatDateTime(doc.submitted_at)}
                          </p>
                        </div>
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-semibold text-[#17223F] hover:bg-[#F8F9FC]"
                          >
                            Open in new tab
                          </a>
                        )}
                      </div>

                      {url ? (
                        isPdf ? (
                          <iframe
                            src={url}
                            title={`PDF preview for ${fileName}`}
                            className="h-[55vh] w-full rounded-lg border border-[#E5E7EB]"
                          />
                        ) : (
                          <img
                            src={url}
                            alt={`Verification document ${fileName}`}
                            className="mx-auto max-h-[55vh] rounded-lg object-contain"
                          />
                        )
                      ) : (
                        <p className="text-xs text-[#9c1b2e]">
                          Could not generate preview URL.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {(selectedItem.profile.verification_status === "pending" ||
              selectedItem.profile.verification_status === "rejected") && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-6 py-3.5">
                <button
                  type="button"
                  disabled={busyUserId === selectedItem.profile.id}
                  onClick={() =>
                    void handleApprove(
                      selectedItem.profile.id,
                      selectedItem.profile.full_name,
                    )
                  }
                  className="rounded-lg bg-[#21643b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#194e2e] disabled:opacity-60"
                >
                  Approve Account
                </button>
                <button
                  type="button"
                  disabled={busyUserId === selectedItem.profile.id}
                  onClick={() => {
                    setRejectingUserId(selectedItem.profile.id);
                    setSelectedItem(null);
                  }}
                  className="rounded-lg bg-[#fff0f0] px-4 py-2 text-xs font-semibold text-[#9c1b2e] hover:bg-[#fde0e0] disabled:opacity-60"
                >
                  Reject with Reason
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
