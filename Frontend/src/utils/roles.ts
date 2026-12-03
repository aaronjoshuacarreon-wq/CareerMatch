import type {
  AppRole,
  VerificationDocumentType,
  VerificationStatus,
} from "../types/database.types";

export const ROLE_LABELS: Record<AppRole, string> = {
  internship_student: "Internship Student",
  graduating_student: "Graduating Student",
  alumni: "Alumni",
  admin: "Admin",
  super_admin: "Super Admin",
};

export const STATUS_LABELS: Record<VerificationStatus, string> = {
  pending: "Pending Review",
  verified: "Verified",
  rejected: "Rejected",
  disabled: "Disabled",
};

export function getRequiredDocumentType(role: AppRole): VerificationDocumentType {
  return role === "alumni" ? "transcript_of_records" : "study_load";
}

export function getRequiredDocumentLabel(role: AppRole): string {
  return role === "alumni"
    ? "Transcript of Records (TOR)"
    : "Current Study Load (Proof of Enrollment)";
}

export function formatDocumentType(docType: VerificationDocumentType): string {
  return docType === "transcript_of_records"
    ? "Transcript of Records (TOR)"
    : "Study Load";
}

export function formatDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  return new Date(isoString).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
