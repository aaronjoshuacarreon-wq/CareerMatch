import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createAdminAccount,
  getAllUsers,
  promoteToAdmin,
  setAdminStatus,
} from "../../services/users";
import type { ProfileRow } from "../../services/verification";
import type { AppRole, VerificationStatus } from "../../types/database.types";
import { formatDateTime, ROLE_LABELS, STATUS_LABELS } from "../../utils/roles";

type UsersAndAdminsPageProps = {
  currentUserId: string;
};

export function UsersAndAdminsPage({ currentUserId }: UsersAndAdminsPageProps) {
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [roleFilter, setRoleFilter] = useState<"all" | AppRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | VerificationStatus>(
    "all",
  );
  const [search, setSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminCampus, setAdminCampus] = useState("Manila");

  async function loadUsers() {
    setLoading(true);
    setError("");
    try {
      const data = await getAllUsers();
      setUsers(data);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load users.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter !== "all" && u.verification_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.campus.toLowerCase().includes(q) ||
        ROLE_LABELS[u.role].toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, statusFilter, search]);

  async function handlePromote(user: ProfileRow) {
    if (
      !window.confirm(
        `Grant Admin permissions to ${user.full_name}? They will be able to manage partner companies and job postings.`,
      )
    ) {
      return;
    }
    setBusyUserId(user.id);
    setError("");
    setNotice("");
    try {
      await promoteToAdmin(user.id);
      setNotice(`${user.full_name} is now an Admin.`);
      await loadUsers();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not promote user.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleAdmin(user: ProfileRow, enable: boolean) {
    setBusyUserId(user.id);
    setError("");
    setNotice("");
    try {
      await setAdminStatus(user.id, enable);
      setNotice(
        enable
          ? `Re-enabled Admin account for ${user.full_name}.`
          : `Disabled Admin account for ${user.full_name}.`,
      );
      await loadUsers();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update admin status.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");
    setNotice("");
    try {
      await createAdminAccount({
        email: adminEmail.trim(),
        password: adminPassword,
        fullName: adminName.trim(),
        campus: adminCampus.trim(),
      });
      setNotice(`Created verified Admin account for ${adminName.trim()}.`);
      setAdminEmail("");
      setAdminPassword("");
      setAdminName("");
      setCreateOpen(false);
      await loadUsers();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not create admin account.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17223F]">
            Users &amp; Admin Management
          </h2>
          <p className="text-sm text-[#64748B]">
            Filter all accounts by role or status, create Admins, or disable
            Admin access.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#17223F] hover:bg-[#F8F9FC] disabled:opacity-60"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateOpen((p) => !p);
              setError("");
              setNotice("");
            }}
            className="rounded-lg cm-gradient px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
          >
            + Create Admin
          </button>
        </div>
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

      {createOpen && (
        <form
          onSubmit={handleCreateAdmin}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#17223F]">
                Create New Admin Account
              </h3>
              <p className="text-xs text-[#64748B]">
                Creates a pre-confirmed Admin via the <code>manage-admin</code>{" "}
                Edge Function. (Or promote any existing user below.)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#17223F]"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#17223F]">
              Full Name *
              <input
                required
                maxLength={120}
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-[#17223F]">
              Personal Email *
              <input
                required
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-[#17223F]">
              Campus *
              <input
                required
                maxLength={120}
                value={adminCampus}
                onChange={(e) => setAdminCampus(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-[#17223F]">
              Temporary Password * (min 8 chars)
              <input
                required
                type="password"
                minLength={8}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
              />
            </label>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg cm-gradient px-5 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Admin"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as "all" | AppRole)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
        >
          <option value="all">All roles</option>
          {(Object.entries(ROLE_LABELS) as [AppRole, string][]).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Filter by verification status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | VerificationStatus)
          }
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
        >
          <option value="all">All statuses</option>
          {(Object.entries(STATUS_LABELS) as [VerificationStatus, string][]).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or campus..."
          className="w-full flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none sm:min-w-56"
        />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading users...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
          No users match the selected filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F8F9FC] text-xs font-bold text-[#64748B] uppercase">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Campus</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isBusy = busyUserId === u.id;
                  const isStudentOrAlumni =
                    u.role === "internship_student" ||
                    u.role === "graduating_student" ||
                    u.role === "alumni";

                  return (
                    <tr key={u.id} className="hover:bg-[#F8F9FC]">
                      <td className="px-4 py-3 font-semibold text-[#17223F]">
                        {u.full_name}{" "}
                        {isSelf && (
                          <span className="ml-1 text-xs font-normal text-[#64748B]">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[#F1EFFD] px-2.5 py-0.5 text-xs font-semibold text-[#182B67]">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#64748B]">{u.campus}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.verification_status === "verified"
                              ? "bg-[#edf8f0] text-[#21643b]"
                              : u.verification_status === "rejected"
                                ? "bg-[#fff0f0] text-[#9c1b2e]"
                                : u.verification_status === "disabled"
                                  ? "bg-gray-100 text-gray-700"
                                  : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {STATUS_LABELS[u.verification_status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {formatDateTime(u.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role === "admin" && !isSelf && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleAdmin(
                                u,
                                u.verification_status === "disabled",
                              )
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                              u.verification_status === "disabled"
                                ? "bg-[#edf8f0] text-[#21643b] hover:bg-[#dcefe2]"
                                : "bg-[#fff0f0] text-[#9c1b2e] hover:bg-[#fde0e0]"
                            }`}
                          >
                            {isBusy
                              ? "Saving..."
                              : u.verification_status === "disabled"
                                ? "Re-enable Admin"
                                : "Disable Admin"}
                          </button>
                        )}

                        {isStudentOrAlumni &&
                          u.verification_status === "verified" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePromote(u)}
                              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#17223F] hover:bg-[#F8F9FC] disabled:opacity-60"
                            >
                              {isBusy ? "Saving..." : "Make Admin"}
                            </button>
                          )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
