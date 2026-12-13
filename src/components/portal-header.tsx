"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { ChevronDownIcon, LogOutIcon, UsersIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ProfileRow } from "@/lib/schemas";

export function PortalHeader({ profile }: { profile: ProfileRow }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const initials = profile.username.slice(0, 2).toUpperCase();
  const roleLabel = profile.role === "admin" ? "Admin" : "PR";

  return (
    <header className="sticky top-0 z-20 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-zinc-900 dark:bg-zinc-800 p-1 flex items-center justify-center shrink-0">
            <img src="/iste-logo.png" alt="ISTE logo" className="w-full h-full object-contain" />
          </div>
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
            ISTE · Athena Admin
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeToggle />

          {profile.role === "admin" && (
            <Link
              href="/admin/team"
              className="hidden md:inline-flex items-center gap-1.5 rounded-md bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              <UsersIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              <span>Team</span>
            </Link>
          )}

          <span
            role="status"
            className="inline-flex items-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 px-2 py-0.5 text-xs font-medium"
          >
            {roleLabel}
          </span>

          <div ref={menuRef} className="relative inline-block text-left">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="true"
              aria-expanded={menuOpen}
              aria-label="User account menu"
              className="inline-flex items-center gap-1.5 h-9 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-1.5 pr-2 text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold">
                {initials}
              </span>
              <ChevronDownIcon
                className={`w-3.5 h-3.5 text-zinc-500 transition-transform duration-150 ${menuOpen ? "rotate-180" : ""}`}
              />
            </button>

            {menuOpen && (
              <ul
                role="menu"
                className="absolute right-0 mt-1.5 w-56 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg py-1 z-30"
              >
                <li role="presentation" className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {profile.username}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {profile.email}
                  </p>
                </li>

                {profile.role === "admin" && (
                  <li role="menuitem" className="md:hidden">
                    <Link
                      href="/admin/team"
                      onClick={() => setMenuOpen(false)}
                      className="px-3 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                    >
                      <UsersIcon className="w-4 h-4 text-zinc-500" />
                      <span>Manage Team</span>
                    </Link>
                  </li>
                )}

                <li role="menuitem">
                  <form action={signOutAction}>
                    <button
                      type="submit"
                      className="w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 text-left"
                    >
                      <LogOutIcon className="w-4 h-4" />
                      <span>Sign out</span>
                    </button>
                  </form>
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
