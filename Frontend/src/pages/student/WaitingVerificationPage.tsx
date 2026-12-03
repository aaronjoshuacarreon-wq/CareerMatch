import { FormEvent, useEffect, useState } from "react";
import type { NotificationRow } from "../../services/notifications";
import {
  getMyVerificationDocuments,
  type ProfileRow,
  uploadVerificationDocument,
  type VerificationDocRow,
} from "../../services/verification";
import { takePendingVerificationFile } from "../../utils/pendingUpload";
import {
  formatDateTime,
  formatDocumentType,
  getRequiredDocumentLabel,
  ROLE_LABELS,
} from "../../utils/roles";

type WaitingVerificationPageProps = {
  profile: ProfileRow;
  notifications: NotificationRow[];
  onRefresh: () => Promise<void>;
};

export function WaitingVerificationPage({
  profile,
  notifications,
  onRefresh,
}: WaitingVerificationPageProps) {
  const [docs, setDocs] = useState<VerificationDocRow[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingDocs(true);
    void (async () => {
      try {
        const queuedFile = await takePendingVerificationFile(profile.id);
        if (queuedFile && active) {
          await uploadVerificationDocument(profile.id, profile.role, queuedFile);
          if (active) {
            setSuccess(
              "Your verification document from signup has been uploaded for review.",
            );
          }
        }
        const rows = await getMyVerificationDocuments(profile.id);
        if (active) setDocs(rows);
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load documents.",
          );
        }
      } finally {
        if (active) setLoadingDocs(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile.id, profile.role]);

  const isDisabled = profile.verification_status === "disabled";
  const isRejected = profile.verification_status === "rejected";
  const requiredDocLabel = getRequiredDocumentLabel(profile.role);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedFile) {
      setError("Please choose a PDF, JPG, or PNG file to upload.");
      return;
    }

    setUploading(true);
    try {
      const inserted = await uploadVerificationDocument(
        profile.id,
        profile.role,
        selectedFile,
      );
      setDocs((prev) => [inserted, ...prev]);
      setSelectedFile(null);
      (event.currentTarget.reset as (() => void) | undefined)?.();
      setSuccess(
        "Document uploaded! A Super Admin will review your submission shortly.",
      );
      await onRefresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Upload failed. Please try again.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold tracking-widest text-[#363E99]">
              ACCOUNT VERIFICATION
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#17223F]">
              {isDisabled
                ? "Account unavailable"
                : isRejected
                  ? "Verification needs attention"
                  : "Waiting for verification"}
            </h1>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              isDisabled
                ? "bg-gray-100 text-gray-700"
                : isRejected
                  ? "bg-[#fef2f2] text-[#b91c1c]"
                  : "bg-[#F1EFFD] text-[#363E99]"
            }`}
          >
            {isDisabled
              ? "Disabled"
              : isRejected
                ? "Rejected"
                : "Pending Review"}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
          {isDisabled ? (
            "Your account has been disabled. Please contact the San Sebastian College CareerMatch administrator for assistance."
          ) : isRejected ? (
            <>
              Your previous verification request was not approved. Please review the
              reason below and upload a clearer or updated{" "}
              <strong className="text-[#17223F]">{requiredDocLabel}</strong>.
            </>
          ) : docs.length > 0 ? (
            <>
              Thank you for submitting your{" "}
              <strong className="text-[#17223F]">{requiredDocLabel}</strong>. A
              campus Admin or Super Admin will review your account before you can
              access job recommendations, the AI Resume Analyzer, and Career Chat.
            </>
          ) : (
            <>
              Welcome, <strong className="text-[#17223F]">{profile.full_name}</strong> (
              {ROLE_LABELS[profile.role]}). To unlock CareerMatch features, please
              upload your <strong className="text-[#17223F]">{requiredDocLabel}</strong>.
            </>
          )}
        </p>

        {isRejected && profile.rejection_reason && (
          <div className="mt-4 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-4 text-sm text-[#b91c1c]">
            <p className="font-bold">Reason from reviewer:</p>
            <p className="mt-1">{profile.rejection_reason}</p>
          </div>
        )}

        {!isDisabled && (
          <form
            onSubmit={handleUpload}
            className="mt-6 rounded-xl border border-dashed border-[#363E99]/35 bg-[#F8F9FC] p-5"
          >
            <label className="block text-sm font-semibold text-[#17223F]">
              Upload {requiredDocLabel}
              <span className="mt-1 block text-xs font-normal text-[#64748B]">
                Accepted formats: PDF, JPG, or PNG (max 10 MB). Stored privately for
                Admin / Super Admin review only.
              </span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="mt-3 block w-full cursor-pointer rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] file:mr-3 file:rounded-md file:border-0 file:bg-[#F1EFFD] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#182B67]"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]"
              >
                {error}
              </p>
            )}
            {success && (
              <p
                role="status"
                className="mt-3 rounded-lg border border-[#badbcc] bg-[#edf8f0] px-3 py-2 text-sm text-[#21643b]"
              >
                {success}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={uploading}
                className="cm-btn-primary px-5 py-2.5 text-sm"
              >
                {uploading
                  ? "Uploading..."
                  : isRejected || docs.length > 0
                    ? "Upload new document"
                    : "Submit verification document"}
              </button>

              <button
                type="button"
                onClick={() => void onRefresh()}
                className="cm-btn-secondary px-4 py-2.5 text-sm"
              >
                Check status
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 border-t border-[#E5E7EB] pt-5">
          <h2 className="text-sm font-bold text-[#17223F]">
            Submitted Documents
          </h2>
          {loadingDocs ? (
            <p className="mt-2 text-xs text-[#64748B]">Loading submissions...</p>
          ) : docs.length === 0 ? (
            <p className="mt-2 text-xs text-[#64748B]">
              No verification document uploaded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {docs.map((doc) => {
                const fileName =
                  doc.storage_path.split("/").pop() ?? doc.storage_path;
                return (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#17223F]">{fileName}</p>
                      <p className="text-[#64748B]">
                        {formatDocumentType(doc.document_type)} · Submitted{" "}
                        {formatDateTime(doc.submitted_at)}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#F1EFFD] px-2.5 py-1 font-medium text-[#182B67]">
                      {doc.reviewed_at
                        ? `Reviewed ${formatDateTime(doc.reviewed_at)}`
                        : "Awaiting review"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {notifications.length > 0 && (
          <div className="mt-6 border-t border-[#E5E7EB] pt-5">
            <h2 className="text-sm font-bold text-[#17223F]">
              Recent Updates
            </h2>
            <ul className="mt-3 space-y-2">
              {notifications.slice(0, 5).map((n) => (
                <li
                  key={n.id}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FC] px-3.5 py-2.5 text-xs"
                >
                  <p className="font-semibold text-[#17223F]">{n.title}</p>
                  <p className="mt-0.5 text-[#64748B]">{n.body}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {formatDateTime(n.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
