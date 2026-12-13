"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { signOutAction } from "@/app/actions/auth";
import {
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  ImageIcon,
  LogOutIcon,
  MenuIcon,
  QrCodeIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/icons";
import { ROLE_LABELS } from "@/lib/roles";
import type { ProfileRow, UserRole } from "@/lib/schemas";

interface NavItem {
  label: string;
  badge: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles?: UserRole[];
  matchPrefix?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Events",
    badge: "PR",
    href: "/iste/events",
    matchPrefix: "/iste/events",
    icon: CalendarIcon,
    allowedRoles: ["admin", "pr", "pr-head"],
  },
  {
    label: "Member Access",
    badge: "Admin",
    href: "/admin/team",
    matchPrefix: "/admin/team",
    icon: UsersIcon,
    allowedRoles: ["admin"],
  },
  {
    label: "Finance",
    badge: "Finance",
    href: "/admin/finance",
    matchPrefix: "/admin/finance",
    icon: WalletIcon,
    allowedRoles: ["admin", "finance", "finance-head"],
  },
  {
    label: "QR Updation",
    badge: "Tech",
    href: "/admin/qr",
    matchPrefix: "/admin/qr",
    icon: QrCodeIcon,
    allowedRoles: ["admin", "tech", "tech-head"],
  },
  {
    label: "Execom Photos",
    badge: "Tech",
    href: "/admin/execom-photos",
    matchPrefix: "/admin/execom-photos",
    icon: ImageIcon,
    allowedRoles: ["admin", "tech", "tech-head"],
  },
  {
    label: "Registrations",
    badge: "Reg",
    href: "/admin/registrations",
    matchPrefix: "/admin/registrations",
    icon: UsersIcon,
    allowedRoles: ["admin", "reg", "reg-head"],
  },
  {
    label: "Deadlines",
    badge: "Team",
    href: "/admin/deadlines",
    matchPrefix: "/admin/deadlines",
    icon: ClockIcon,
  },
];

export function NavDrawer({ profile }: { profile: ProfileRow }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(profile.role),
  );

  const drawerContent = open
    ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          className="fixed inset-0 z-[100] bg-black/60 flex"
        >
          <aside className="w-72 max-w-[85vw] h-full bg-white dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col justify-between">
            <div className="flex flex-col">
              <div className="px-4 h-14 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <div className="w-7 h-7 rounded-md bg-zinc-900 dark:bg-zinc-800 p-1 flex items-center justify-center">
                    <img src="/iste-logo.png" alt="ISTE logo" className="w-full h-full object-contain" />
                  </div>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                    ISTE · Athena
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <nav aria-label="Primary" className="p-3 flex flex-col gap-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/iste/events"
                      ? pathname.endsWith("/events")
                      : pathname.startsWith(item.matchPrefix ?? item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                        active
                          ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                          : "text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          active
                            ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-900"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {item.badge}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-col gap-2 bg-zinc-50 dark:bg-zinc-900/60">
              <div className="px-2 py-1">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {profile.username}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {profile.email} · {ROLE_LABELS[profile.role]}
                </p>
              </div>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="w-full px-3 py-2 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center gap-2"
                >
                  <LogOutIcon className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </form>
            </div>
          </aside>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation menu"
        aria-expanded={open}
        className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 shrink-0"
      >
        <MenuIcon className="w-5 h-5" />
      </button>

      {drawerContent}
    </>
  );
}
