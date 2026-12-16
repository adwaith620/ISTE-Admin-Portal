import { createHmac } from "crypto";
import { SITE_CONFIG, type SiteKey } from "@/lib/site-config";

/** Sends an HMAC-signed revalidation webhook to the ISTE or Athena frontend. */
export async function triggerSiteRevalidation(site: SiteKey): Promise<void> {
  const config = SITE_CONFIG[site];
  const url = process.env[config.revalidateUrlEnv];
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) return;

  const payload = JSON.stringify({ tag: config.cacheTag, site });
  const signature = createHmac("sha256", secret).update(payload).digest("hex");

  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidate-signature": `sha256=${signature}`,
      },
      body: payload,
      cache: "no-store",
    });
  } catch (err) {
    console.error(`[revalidate:${site}] Failed:`, err);
  }
}
