import { LoginForm } from "@/components/login-form";

/** Server entry for /login that safely maps ?error=reset_expired without client effect flickers. */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  return <LoginForm initialResetExpired={rawError === "reset_expired"} />;
}
