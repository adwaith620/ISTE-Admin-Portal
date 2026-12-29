/**
 * Centralized constants and short role codes used across the portal.
 * Short role code legend:
 *   a    = Admin
 *   pr   = Public Relations        prh  = PR Head
 *   t    = Tech                    th   = Tech Head
 *   f    = Finance                 fh   = Finance Head
 *   r    = Registration            rh   = Registration Head
 *   pc   = Program Coordinator     pch  = PC Head
 *   sr   = Student Representative  srh  = SR Head
 *   d    = Design                  dh   = Design Head
 *   ex   = Execom Member
 *   lpc  = Leap PC                 lpch = Leap PC Head
 *   doc  = Documentation           doch = Doc Head
 *   op   = Operations              oph  = Operations Head
 */
export const R = {
  a: "admin", // Admin
  pr: "pr", // Public Relations
  prh: "pr-head", // PR Head
  t: "tech", // Tech
  th: "tech-head", // Tech Head
  f: "finance", // Finance
  fh: "finance-head", // Finance Head
  r: "reg", // Registration
  rh: "reg-head", // Registration Head
  pc: "pc", // Program Coordinator
  pch: "pc-head", // PC Head
  sr: "sr", // Student Representative
  srh: "sr-head", // SR Head
  d: "design", // Design
  dh: "design-head", // Design Head
  ex: "execom", // Execom Member
  lpc: "leap-pc", // Leap PC
  lpch: "leap-pc-head", // Leap PC Head
  doc: "doc", // Documentation
  doch: "doc-head", // Doc Head
  op: "operations", // Operations
  oph: "operations-head", // Operations Head
} as const;

export type RoleCode = keyof typeof R;
export type UserRole = (typeof R)[RoleCode];

/** Ordered list of all valid portal user roles. */
export const USER_ROLES = [
  R.a,
  R.pr,
  R.prh,
  R.t,
  R.th,
  R.f,
  R.fh,
  R.r,
  R.rh,
  R.pc,
  R.pch,
  R.sr,
  R.srh,
  R.d,
  R.dh,
  R.ex,
  R.lpc,
  R.lpch,
  R.doc,
  R.doch,
  R.op,
  R.oph,
] as const;

/** Human-readable display labels keyed by role value. */
export const ROLE_LABELS: Record<UserRole, string> = {
  [R.a]: "Admin",
  [R.pr]: "PR",
  [R.prh]: "PR Head",
  [R.t]: "Tech",
  [R.th]: "Tech Head",
  [R.f]: "Finance",
  [R.fh]: "Finance Head",
  [R.r]: "Reg",
  [R.rh]: "Reg Head",
  [R.pc]: "PC",
  [R.pch]: "PC Head",
  [R.sr]: "SR",
  [R.srh]: "SR Head",
  [R.d]: "Design",
  [R.dh]: "Design Head",
  [R.ex]: "Execom Member",
  [R.lpc]: "Leap PC",
  [R.lpch]: "Leap PC Head",
  [R.doc]: "Doc",
  [R.doch]: "Doc Head",
  [R.op]: "Operations",
  [R.oph]: "Operations Head",
};

/** Valid teams for deadline assignment and filtering. */
export const DEADLINE_TEAMS = [
  "Common",
  "Tech",
  "PC",
  "PR",
  "SR",
  "Finance",
  "Design",
  "Execom Members",
  "Registration",
  "Leap PC",
  "Doc",
  "Operations",
] as const;
export type DeadlineTeam = (typeof DEADLINE_TEAMS)[number];

/** Maps each user role to its corresponding deadline team. */
export const ROLE_TO_TEAM: Partial<Record<UserRole, DeadlineTeam>> = {
  [R.pr]: "PR",
  [R.prh]: "PR",
  [R.t]: "Tech",
  [R.th]: "Tech",
  [R.f]: "Finance",
  [R.fh]: "Finance",
  [R.r]: "Registration",
  [R.rh]: "Registration",
  [R.pc]: "PC",
  [R.pch]: "PC",
  [R.sr]: "SR",
  [R.srh]: "SR",
  [R.d]: "Design",
  [R.dh]: "Design",
  [R.ex]: "Execom Members",
  [R.lpc]: "Leap PC",
  [R.lpch]: "Leap PC",
  [R.doc]: "Doc",
  [R.doch]: "Doc",
  [R.op]: "Operations",
  [R.oph]: "Operations",
};

/** Reusable permission groups for routes, navigation, and server actions. */
export const ROLE_GROUPS: Record<
  "ADMIN" | "EVENTS" | "TECH" | "REG" | "REG_ADMIN" | "FINANCE" | "ALL",
  UserRole[]
> = {
  ADMIN: [R.a],
  EVENTS: [R.a, R.pr, R.prh, R.t, R.th],
  TECH: [R.a, R.t, R.th],
  REG: [R.a, R.r, R.rh],
  REG_ADMIN: [R.a, R.rh],
  FINANCE: [R.a, R.f, R.fh],
  ALL: [...USER_ROLES],
};

/** Supported membership QR tiers in rupees. */
export const QR_AMOUNTS = [700, 600, 500, 400, 300] as const;
export type QrAmount = (typeof QR_AMOUNTS)[number];

/** Event lifecycle statuses and UI tab metadata. */
export const EVENT_STATUSES = ["ongoing", "latest", "upcoming", "past"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_TABS: { key: EventStatus; label: string; shortLabel: string }[] = [
  { key: "ongoing", label: "Ongoing", shortLabel: "Ongoing" },
  { key: "latest", label: "Latest", shortLabel: "Latest" },
  { key: "upcoming", label: "Upcoming", shortLabel: "Upcoming" },
  { key: "past", label: "Past", shortLabel: "Past" },
];

export const EVENT_STATUS_DOTS: Record<EventStatus, string> = {
  ongoing: "bg-emerald-500",
  latest: "bg-sky-500",
  upcoming: "bg-amber-500",
  past: "bg-zinc-400",
};

/** Execom seniority tiers and website positions. */
export const EXECOM_SENIORITIES = ["senior", "junior", "faculty"] as const;
export type ExecomSeniority = (typeof EXECOM_SENIORITIES)[number];

/** Default academic year for newly added Execom members. */
export const DEFAULT_EXECOM_YEAR = "2026-27";

/** URL-safe slug and academic year validation patterns. */
export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ACADEMIC_YEAR_REGEX = /^\d{4}-\d{2}$/;

export const EXECOM_TABS: { key: ExecomSeniority | "all"; label: string }[] = [
  { key: "senior", label: "Senior Execom" },
  { key: "junior", label: "Junior Execom" },
  { key: "faculty", label: "Faculty" },
  { key: "all", label: "All" },
];

/** Official Execom positions shown on the ISTE website, grouped by seniority. */
export const EXECOM_POSITIONS: { label: string; seniority: ExecomSeniority }[] = [
  // Senior Execom
  { label: "CHAIRPERSON", seniority: "senior" },
  { label: "VICE CHAIRPERSON", seniority: "senior" },
  { label: "GENERAL SECRETARY", seniority: "senior" },
  { label: "LEAP EVENT ORGANIZING LEAD", seniority: "senior" },
  { label: "EVENT ORGANIZING LEAD", seniority: "senior" },
  { label: "STUDENT REPRESENTATIVE HEAD", seniority: "senior" },
  { label: "PUBLIC RELATIONS HEAD", seniority: "senior" },
  { label: "REGISTRATION HEAD", seniority: "senior" },
  { label: "FINANCE HEAD", seniority: "senior" },
  { label: "DESIGN HEAD", seniority: "senior" },
  { label: "TECHNICAL HEAD", seniority: "senior" },
  { label: "DOCUMENTATION HEAD", seniority: "senior" },
  { label: "OPERATIONS HEAD", seniority: "senior" },
  // Junior Execom
  { label: "PROGRAM COORDINATOR", seniority: "junior" },
  { label: "LEAP PROGRAM COORDINATOR", seniority: "junior" },
  { label: "PUBLIC RELATIONS TEAM", seniority: "junior" },
  { label: "OPERATIONS TEAM", seniority: "junior" },
  { label: "DESIGN TEAM", seniority: "junior" },
  { label: "DOCUMENTATION TEAM", seniority: "junior" },
  { label: "STUDENT REPRESENTATIVE", seniority: "junior" },
  { label: "TECHNICAL TEAM", seniority: "junior" },
  { label: "REGISTRATION TEAM", seniority: "junior" },
  { label: "FINANCE TEAM", seniority: "junior" },
  { label: "VIDEO EDITOR", seniority: "junior" },
  { label: "EXECOM MEMBERS", seniority: "junior" },
  // Faculty
  { label: "Faculty Coordinator", seniority: "faculty" },
];

/** Standard department columns for the ISTE registration summary table. */
export const STANDARD_DEPARTMENTS = [
  "CS",
  "CS AI",
  "ECE",
  "EEE",
  "ER",
  "Mech",
  "Civil",
  "Chemical",
  "Arch",
] as const;

/** Normalized branch name lookup table for membership backend entries. */
export const BRANCH_ALIASES: Record<string, string> = {
  cs: "CS",
  cse: "CS",
  "computer science": "CS",
  "computer science engineering": "CS",
  "computer science and engineering": "CS",
  "cs ai": "CS AI",
  "cse ai": "CS AI",
  ai: "CS AI",
  csai: "CS AI",
  "computer science ai": "CS AI",
  ece: "ECE",
  ec: "ECE",
  "electronics communication": "ECE",
  "electronics communication engineering": "ECE",
  "electronics and communication": "ECE",
  "electronics and communication engineering": "ECE",
  eee: "EEE",
  ee: "EEE",
  "electrical electronics": "EEE",
  "electrical electronics engineering": "EEE",
  "electrical and electronics": "EEE",
  "electrical and electronics engineering": "EEE",
  er: "ER",
  robotics: "ER",
  "ece r": "ER",
  "electrical computer engineering": "ER",
  "electrical and computer engineering": "ER",
  mech: "Mech",
  me: "Mech",
  mechanical: "Mech",
  "mechanical engineering": "Mech",
  civil: "Civil",
  ce: "Civil",
  "civil engineering": "Civil",
  chemical: "Chemical",
  che: "Chemical",
  ch: "Chemical",
  "chemical engineering": "Chemical",
  arch: "Arch",
  "b arch": "Arch",
  barch: "Arch",
  architecture: "Arch",
};

/** Membership backend API base URL and endpoints. */
export const MEMBERSHIP_API_BASE = "https://membership25-backend-omega.vercel.app";
export const MEMBERSHIP_ENDPOINTS = {
  count: "/api/getcount",
  stats: "/api/getstats",
  members: "/api/getmembers",
} as const;
export const MEMBERSHIP_REFRESH_INTERVAL_MS = 30_000;

/** Supabase table names, storage buckets, and JSON fallback paths. */
export const DB_TABLES = {
  profiles: "profiles",
  events: "events",
  qrs: "membership_qrs",
  deadlines: "event_deadlines",
  execom: "execom_members",
  athenaRegs: "athena_event_registrations",
} as const;

export const STORAGE_BUCKETS = {
  publicMedia: "event-posters",
  privateData: "portal-data",
} as const;

export const STORAGE_PATHS = {
  deadlines: "deadlines.json",
  qrs: "membership_qrs.json",
  athenaRegs: "athena_registrations.json",
} as const;
