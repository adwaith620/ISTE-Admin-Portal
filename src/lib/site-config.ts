export const SITE_CONFIG = {
  iste: {
    label: "ISTE",
    subtitle: "Manage ISTE events, posters, and live updates",
    pageSubtitle: "Create, schedule, and publish event posters and live updates for the ISTE portal.",
    storageFolder: "iste",
    cacheTag: "events-iste",
    revalidateUrlEnv: "ISTE_REVALIDATE_URL",
    logo: "/iste-logo.png",
    invertLogo: false,
  },
  athena: {
    label: "Athena",
    subtitle: "Manage Athena fest events, posters, and live updates",
    pageSubtitle: "Create, schedule, and publish event posters and live updates for the Athena portal.",
    storageFolder: "athena",
    cacheTag: "events-athena",
    revalidateUrlEnv: "ATHENA_REVALIDATE_URL",
    logo: "/athena-logo.png",
    invertLogo: true,
  },
} as const;

export type SiteKey = keyof typeof SITE_CONFIG;

export function isValidSite(value: string): value is SiteKey {
  return value === "iste" || value === "athena";
}
