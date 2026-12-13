import { z } from "zod";

export const siteSchema = z.enum(["iste", "athena"]);
export const eventStatusSchema = z.enum(["ongoing", "latest", "upcoming", "past"]);

export const USER_ROLES = [
  "admin",
  "pr",
  "pr-head",
  "tech",
  "tech-head",
  "finance",
  "finance-head",
  "reg",
  "reg-head",
  "pc",
  "pc-head",
  "sr",
  "sr-head",
  "design",
  "design-head",
  "execom",
  "leap-pc",
  "leap-pc-head",
  "doc",
  "doc-head",
  "operations",
  "operations-head",
] as const;

export const roleSchema = z.enum(USER_ROLES);

export const QR_AMOUNTS = [700, 600, 500, 400, 300] as const;
export type QrAmount = (typeof QR_AMOUNTS)[number];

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
export const deadlineTeamSchema = z.enum(DEADLINE_TEAMS);

export const eventPosterSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((v) => /^https?:\/\/.+/.test(v), "Enter a valid image URL (https://...)"),
  path: z.string().default(""),
  label: z.string().trim().max(60).optional().default(""),
});

export type EventPoster = z.infer<typeof eventPosterSchema>;

export const eventFormSchema = z.object({
  id: z.string().uuid().optional(),
  site: siteSchema,
  status: eventStatusSchema,
  title: z.string().trim().min(1, "Event title is required"),
  description: z.string().trim().min(1, "Event description is required"),
  event_date: z.string().trim().optional().default(""),
  venue: z.string().trim().optional().default(""),
  registration_open: z.boolean().optional().default(false),
  registration_link: z
    .string()
    .trim()
    .refine((v) => !v || /^https?:\/\/.+/.test(v), "Enter a valid URL (https://...)")
    .optional()
    .default(""),
  program_coordinators: z.array(z.string().trim()).optional().default([]),
  poster_url: z.string().nullable().optional(),
  poster_path: z.string().nullable().optional(),
  posters: z.array(eventPosterSchema).optional().default([]),
});

export const createMemberSchema = z.object({
  username: z.string().trim().min(2, "Username must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: roleSchema,
});

export const deadlineChecklistItemSchema = z.object({
  id: z.string(),
  text: z.string().trim().min(1),
  done: z.boolean().default(false),
});

export type DeadlineChecklistItem = z.infer<typeof deadlineChecklistItemSchema>;

export const createDeadlineSchema = z.object({
  event_title: z.string().trim().min(1, "Event name is required"),
  team: deadlineTeamSchema,
  task_title: z.string().trim().min(1, "Deadline task is required"),
  due_date: z.string().trim().min(1, "Due date is required"),
  checklist: z.array(z.string().trim().min(1)).optional().default([]),
});

export type UserRole = z.infer<typeof roleSchema>;
export type EventStatus = z.infer<typeof eventStatusSchema>;
export type EventFormValues = z.infer<typeof eventFormSchema>;
export type CreateMemberValues = z.infer<typeof createMemberSchema>;
export type CreateDeadlineValues = z.infer<typeof createDeadlineSchema>;

export interface EventRow {
  id: string;
  site: "iste" | "athena";
  status: EventStatus;
  title: string;
  description: string | null;
  event_date: string | null;
  venue: string | null;
  registration_open: boolean;
  registration_link: string | null;
  program_coordinators: string[];
  poster_url: string | null;
  poster_path: string | null;
  posters: EventPoster[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileRow {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface MembershipQrRow {
  amount: QrAmount;
  image_url: string | null;
  image_path: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface DeadlineRow {
  id: string;
  event_title: string;
  team: DeadlineTeam;
  task_title: string;
  due_date: string;
  status_note: string;
  checklist: DeadlineChecklistItem[];
  updated_by: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}
