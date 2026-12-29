"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { sendPasswordReset, signInWithIdentifier } from "@/app/actions/auth";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";

/** Renders the sign-in and password-recovery form with optional initial reset-expired notice. */
export function LoginForm({ initialResetExpired = false }: { initialResetExpired?: boolean }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetExpired, setResetExpired] = useState(initialResetExpired);
  const [error, setError] = useState<string | null>(
    initialResetExpired
      ? "Your password reset link has expired or is invalid. Please request a new reset link."
      : null,
  );
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setResetExpired(false);
    setLoading(true);

    try {
      if (forgotMode) {
        const res = await sendPasswordReset(identifier);
        if (res.error) setError(res.error);
        else setMessage("Password reset email sent. Check your inbox.");
      } else {
        const res = await signInWithIdentifier(identifier, password);
        if (res.error) {
          setError(res.error);
        } else {
          router.push(res.redirectTo ?? "/");
          router.refresh();
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-zinc-50 dark:bg-zinc-950">
      <ThemeToggle className="fixed top-4 right-4 z-20" />

      <section
        aria-labelledby="signin-title"
        className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-6 sm:p-8 shadow-sm flex flex-col gap-6"
      >
        <header className="flex flex-col gap-3">
          <div className="w-9 h-9 rounded-md bg-zinc-900 dark:bg-zinc-800 p-1.5 flex items-center justify-center">
            <img src="/iste-logo.png" alt="ISTE logo" className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-col gap-1">
            <h1
              id="signin-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
            >
              {forgotMode ? "Reset password" : "ISTE · Athena Admin"}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {forgotMode
                ? "Enter your username or email to receive a reset link."
                : "Sign in with your team credentials."}
            </p>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium flex flex-col gap-1.5"
          >
            <span>{error}</span>
            {resetExpired && !forgotMode && (
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true);
                  setResetExpired(false);
                  setError(null);
                  setMessage(null);
                }}
                className="self-start underline font-semibold hover:opacity-80"
              >
                Request a new reset link
              </button>
            )}
          </div>
        )}

        {message && (
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-medium">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="signin-identifier"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Username or Email
            </label>
            <input
              id="signin-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@iste-athena.org"
              className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
            />
          </div>

          {!forgotMode && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="signin-password"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setError(null);
                    setMessage(null);
                    setResetExpired(false);
                  }}
                  className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Forgot password?
                </button>
              </div>

              <div className="relative">
                <input
                  id="signin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 pl-3 pr-9 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-7 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div className="pt-1 flex flex-col gap-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full h-9 inline-flex items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Please wait..." : forgotMode ? "Send reset link" : "Sign in"}
            </button>

            {forgotMode && (
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError(null);
                  setMessage(null);
                }}
                className="w-full h-8 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
