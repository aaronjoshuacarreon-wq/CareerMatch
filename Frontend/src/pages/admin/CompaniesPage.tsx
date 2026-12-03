import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  type CompanyInput,
  type CompanyRow,
  createCompany,
  deleteCompany,
  getCompanies,
  updateCompany,
} from "../../services/companies";
import type { CompanyStatus } from "../../types/database.types";
import { formatDateTime } from "../../utils/roles";

type CompaniesPageProps = {
  currentUserId: string;
  onStatsChange?: () => void;
};

const CAMPUS_AREA_OPTIONS = ["Manila", "Cavite", "Makati", "BGC / Taguig", "Quezon City", "Remote"];

const EMPTY_FORM: {
  name: string;
  logo_url: string;
  description: string;
  location: string;
  campus_areas: string[];
  industry: string;
  contact_email: string;
  partnership_status: CompanyStatus;
} = {
  name: "",
  logo_url: "",
  description: "",
  location: "",
  campus_areas: [],
  industry: "",
  contact_email: "",
  partnership_status: "active",
};

export function CompaniesPage({
  currentUserId,
  onStatsChange,
}: CompaniesPageProps) {
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CompanyStatus>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function loadCompanies() {
    setLoading(true);
    setError("");
    try {
      const data = await getCompanies();
      setCompanies(data);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load companies.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCompanies();
  }, []);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (statusFilter !== "all" && c.partnership_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.industry ?? "").toLowerCase().includes(q) ||
        (c.location ?? "").toLowerCase().includes(q)
      );
    });
  }, [companies, search, statusFilter]);

  function openCreateForm() {
    setEditingId(null);
    setFormState(EMPTY_FORM);
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function openEditForm(company: CompanyRow) {
    setEditingId(company.id);
    setFormState({
      name: company.name,
      logo_url: company.logo_url ?? "",
      description: company.description ?? "",
      location: company.location ?? "",
      campus_areas: company.campus_areas ?? [],
      industry: company.industry ?? "",
      contact_email: company.contact_email ?? "",
      partnership_status: company.partnership_status,
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function toggleCampusArea(area: string) {
    setFormState((prev) => ({
      ...prev,
      campus_areas: prev.campus_areas.includes(area)
        ? prev.campus_areas.filter((a) => a !== area)
        : [...prev.campus_areas, area],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const trimmedName = formState.name.trim();
    if (!trimmedName) {
      setError("Company name is required.");
      return;
    }

    const input: CompanyInput = {
      name: trimmedName,
      logo_url: formState.logo_url.trim() || null,
      description: formState.description.trim() || null,
      location: formState.location.trim() || null,
      campus_areas: formState.campus_areas,
      industry: formState.industry.trim() || null,
      contact_email: formState.contact_email.trim() || null,
      partnership_status: formState.partnership_status,
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateCompany(editingId, input);
        setNotice(`Updated "${trimmedName}".`);
      } else {
        await createCompany(input, currentUserId);
        setNotice(`Added partner company "${trimmedName}".`);
      }
      setFormOpen(false);
      setEditingId(null);
      await loadCompanies();
      onStatsChange?.();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not save company.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(company: CompanyRow) {
    if (!window.confirm(`Delete "${company.name}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(company.id);
    setError("");
    setNotice("");
    try {
      await deleteCompany(company.id);
      setNotice(`Deleted "${company.name}".`);
      await loadCompanies();
      onStatsChange?.();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not delete company.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  function statusBadge(status: CompanyStatus) {
    if (status === "active") return "bg-[#edf8f0] text-[#21643b]";
    if (status === "inactive") return "bg-gray-100 text-gray-700";
    return "bg-amber-50 text-amber-800";
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Partner Companies
          </h2>
          <p className="text-sm text-[#64748B]">
            Manage San Sebastian College partner organizations and their status.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="rounded-lg cm-gradient px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
        >
          + Add Partner Company
        </button>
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

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#17223F]">
              {editingId ? "Edit Partner Company" : "New Partner Company"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#17223F]"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#17223F]">
              Company Name *
              <input
                required
                maxLength={200}
                value={formState.name}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g., Meridian Software Inc."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Industry
              <input
                value={formState.industry}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, industry: e.target.value }))
                }
                placeholder="e.g., Information Technology, Finance, Hospitality"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Location / Address
              <input
                value={formState.location}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, location: e.target.value }))
                }
                placeholder="e.g., Makati City, Metro Manila"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Contact Email
              <input
                type="email"
                value={formState.contact_email}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, contact_email: e.target.value }))
                }
                placeholder="hr@company.com"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Logo URL (optional)
              <input
                type="url"
                value={formState.logo_url}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, logo_url: e.target.value }))
                }
                placeholder="https://..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-[#17223F]">
              Partnership Status
              <select
                value={formState.partnership_status}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    partnership_status: e.target.value as CompanyStatus,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-[#17223F]">
              Campus Areas Served
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CAMPUS_AREA_OPTIONS.map((area) => {
                const selected = formState.campus_areas.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleCampusArea(area)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selected
                        ? "cm-gradient text-white"
                        : "border border-[#E5E7EB] bg-[#F8F9FC] text-[#64748B] hover:bg-[#f0ebeb]"
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="mt-4 block text-xs font-semibold text-[#17223F]">
            Description
            <textarea
              rows={3}
              value={formState.description}
              onChange={(e) =>
                setFormState((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Brief overview of the company and what opportunities they offer..."
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] p-3 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
            />
          </label>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg cm-gradient px-5 py-2 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Create Company"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(["all", "active", "pending", "inactive"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold capitalize transition ${
                statusFilter === status
                  ? "cm-gradient text-white"
                  : "border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8F9FC]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company, industry, or location..."
          className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none sm:w-72"
        />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading partner companies...
        </div>
      ) : filteredCompanies.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          No partner companies found. Click &ldquo;+ Add Partner Company&rdquo;
          to add your first partner.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredCompanies.map((company) => (
            <article
              key={company.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {company.logo_url ? (
                      <img
                        src={company.logo_url}
                        alt={`${company.name} logo`}
                        className="h-11 w-11 rounded-xl border border-[#E5E7EB] object-cover"
                      />
                    ) : (
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F1EFFD] text-sm font-extrabold text-[#363E99]">
                        {company.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="text-base font-bold text-[#17223F]">
                        {company.name}
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        {[company.industry, company.location]
                          .filter(Boolean)
                          .join(" · ") || "Partner Organization"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadge(
                      company.partnership_status,
                    )}`}
                  >
                    {company.partnership_status}
                  </span>
                </div>

                {company.description && (
                  <p className="mt-3 line-clamp-3 text-sm text-[#64748B]">
                    {company.description}
                  </p>
                )}

                {company.campus_areas.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {company.campus_areas.map((area) => (
                      <span
                        key={area}
                        className="rounded-md bg-[#F8F9FC] px-2 py-0.5 text-[11px] font-medium text-[#64748B]"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
                <span>
                  {company.contact_email || `Updated ${formatDateTime(company.updated_at)}`}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(company)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-semibold text-[#17223F] hover:bg-[#F8F9FC]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === company.id}
                    onClick={() => void handleDelete(company)}
                    className="rounded-lg bg-[#fff0f0] px-3 py-1.5 font-semibold text-[#9c1b2e] hover:bg-[#fde0e0] disabled:opacity-60"
                  >
                    {deletingId === company.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
