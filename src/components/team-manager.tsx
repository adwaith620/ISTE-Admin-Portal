"use client";

import Link from "next/link";
import { useState } from "react";
import { createTeamMember, deleteTeamMember, updateMemberRole } from "@/app/actions/team";
import { ArrowLeftIcon, CloseIcon } from "@/components/icons";
import { NavDrawer } from "@/components/nav-drawer";
import { ThemeToggle } from "@/components/theme-toggle";
import { R } from "@/lib/constants";
import { ROLE_LABELS } from "@/lib/roles";
import { createMemberSchema, USER_ROLES, type ProfileRow, type UserRole } from "@/lib/schemas";

/** Generates a random 12-character initial password for new members. */
function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function TeamManager({
  profile,
  initialMembers,
}: {
  profile: ProfileRow;
  initialMembers: ProfileRow[];
}) {
  const currentUserId = profile.id;
  const [members, setMembers] = useState<ProfileRow[]>(initialMembers);
  const [mobileAddOpen, setMobileAddOpen] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(R.pr);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createMemberSchema.safeParse({ username, email, password, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check member fields.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTeamMember(parsed.data);
      setMembers((prev) => [...prev, created]);
      setUsername("");
      setEmail("");
      setPassword(generatePassword());
      setRole(R.pr);
      setMobileAddOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create member.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(id: string, nextRole: UserRole) {
    setError(null);
    try {
      const updated = await updateMemberRole(id, nextRole);
      setMembers((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update role.");
    }
  }

  async function handleDelete(member: ProfileRow) {
    if (!window.confirm(`Remove ${member.username} (${member.email}) from the portal?`)) return;
    setError(null);
    try {
      await deleteTeamMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove member.");
    }
  }

  const addMemberForm = (
    <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
      {error && (
        <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="member-username" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Username
        </label>
        <input
          id="member-username"
          type="text"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="arjun.menon"
          className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="member-email" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Email
        </label>
        <input
          id="member-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="arjun@iste-athena.org"
          className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="member-password" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Initial Password
        </label>
        <div className="flex items-center gap-2">
          <input
            id="member-password"
            type="text"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Click Generate or enter password"
            className="flex-1 min-w-0 h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 font-mono text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPassword(generatePassword())}
            className="h-9 inline-flex items-center justify-center rounded-md bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Generate
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="member-role" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Role
        </label>
        <select
          id="member-role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
          className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
        >
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-1 w-full h-9 inline-flex items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-50"
      >
        {submitting ? "Creating..." : "Create account"}
      </button>
    </form>
  );

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <NavDrawer profile={profile} />
            <Link
              href="/"
              aria-label="Back to Workspaces"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Workspaces</span>
            </Link>

            <span className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" aria-hidden="true" />

            <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Team &amp; Roles
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileAddOpen(true)}
              className="lg:hidden h-9 inline-flex items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3 text-sm font-medium hover:opacity-90"
            >
              + Add Member
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Team members"
          className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Team Directory
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Manage portal access and role permissions.
              </p>
            </div>
            <span className="inline-flex items-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 px-2 py-0.5 text-xs font-medium tabular-nums shrink-0">
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40">
                  <th scope="col" className="px-5 py-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Username
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Email
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Role
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-right text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {members.map((member) => {
                  const isSelf = member.id === currentUserId;
                  return (
                    <tr key={member.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {member.username}
                      </td>
                      <td className="px-5 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                        {member.email}
                      </td>
                      <td className="px-5 py-3">
                        {editingId === member.id ? (
                          <select
                            aria-label={`Role for ${member.username}`}
                            value={member.role}
                            onChange={(e) => handleRoleChange(member.id, e.target.value as UserRole)}
                            onBlur={() => setEditingId(null)}
                            className="h-7 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 text-xs font-medium"
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                              member.role === R.a
                                ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                            }`}
                          >
                            {ROLE_LABELS[member.role]}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => setEditingId(editingId === member.id ? null : member.id)}
                            className="text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            Edit role
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDelete(member)}
                              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
            {members.map((member) => {
              const isSelf = member.id === currentUserId;
              return (
                <article key={member.id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {member.username}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {member.email}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium shrink-0 ${
                        member.role === R.a
                          ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {ROLE_LABELS[member.role]}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label={`Role for ${member.username}`}
                      value={member.role}
                      onChange={(e) => handleRoleChange(member.id, e.target.value as UserRole)}
                      className="h-9 rounded-md bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium"
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => handleDelete(member)}
                        className="h-9 inline-flex items-center justify-center rounded-md bg-white dark:bg-zinc-950 text-red-600 dark:text-red-400 border border-zinc-200 dark:border-zinc-800 px-3 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <aside
          aria-labelledby="add-member-title"
          className="hidden lg:flex lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg flex-col overflow-hidden"
        >
          <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <h2 id="add-member-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Add Team Member
            </h2>
          </header>
          {addMemberForm}
        </aside>
      </main>

      {mobileAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Team Member"
          className="fixed inset-0 z-40 bg-black/50 flex items-end justify-center lg:hidden"
        >
          <div className="w-full max-h-[90dvh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-t-xl border-t border-zinc-200 dark:border-zinc-800 shadow-xl">
            <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Add Team Member
              </h2>
              <button
                type="button"
                onClick={() => setMobileAddOpen(false)}
                aria-label="Close"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </header>
            {addMemberForm}
          </div>
        </div>
      )}
    </div>
  );
}
