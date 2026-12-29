import { z } from "zod";
import {
  ACADEMIC_YEAR_REGEX,
  DEADLINE_TEAMS,
  DEFAULT_EXECOM_YEAR,
  EVENT_STATUSES,
  EXECOM_SENIORITIES,
  QR_AMOUNTS,
  SLUG_REGEX,
  USER_ROLES,
  type DeadlineTeam,
  type EventStatus,
  type ExecomSeniority,
  type QrAmount,
  type UserRole,
} from "@/lib/constants";

export {
  DEADLINE_TEAMS,
  EVENT_STATUSES,
  EXECOM_SENIORITIES,
  QR_AMOUNTS,
  USER_ROLES,
  type DeadlineTeam,
  type EventStatus,
  type ExecomSeniority,
  type QrAmount,
  type UserRole,
};

export const siteSchema = z.enum(["iste", "athena"]);
export const eventStatusSchema = z.enum(EVENT_STATUSES);
export const roleSchema = z.enum(USER_ROLES);
export const deadlineTeamSchema = z.enum(DEADLINE_TEAMS);
export const execomSenioritySchema = z.enum(EXECOM_SENIORITIES);

export const eventPosterSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((v) => /^https?:\/\/.+/.test(v), "Enter a valid image URL (https://...)"),
  path: z.string().default(""),
  label: z.string().trim().max(60).optional().default(""),
});

export type EventPoster = z.infer<typeof eventPosterSchema>;

/** Prepends "₹" when a registration fee is entered as a plain number (e.g. "50" -> "₹50"). */
export function formatRegFee(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d[\d,]*(?:\.\d{1,2})?$/.test(trimmed)) {
    return `₹${trimmed}`;
  }
  return trimmed;
}

export const eventFormSchema = z.object({
  id: z.string().uuid().optional(),
  site: siteSchema,
  status: eventStatusSchema,
  title: z.string().trim().min(1, "Event title is required"),
  description: z.string().trim().min(1, "Event description is required"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => !v || SLUG_REGEX.test(v), "Slug must use lowercase letters, numbers, and hyphens only")
    .optional(),
  event_date: z.string().trim().min(1, "Event date is required"),
  venue: z.string().trim().optional(),
  reg_fee: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v ? formatRegFee(v) : v))
    .optional(),
  reg_deadline: z.string().trim().max(120).optional(),
  registration_open: z.boolean().optional().default(false),
  registration_link: z
    .string()
    .trim()
    .refine((v) => !v || /^https?:\/\/.+/.test(v), "Enter a valid URL (https://...)")
    .optional(),
  is_published: z.boolean().optional().default(true),
  show_on_iste: z.boolean().optional().default(false),
  display_order: z.number().int().min(0, "Display order must be 0 or higher").max(9999).optional().default(0),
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

export const createExecomMemberSchema = z.object({
  name: z.string().trim().min(1, "Member name is required").max(120),
  position: z.string().trim().min(1, "Position is required").max(120),
  seniority: execomSenioritySchema,
  academic_year: z
    .string()
    .trim()
    .regex(ACADEMIC_YEAR_REGEX, "Academic year must match YYYY-YY (e.g. 2026-27)")
    .optional()
    .default(DEFAULT_EXECOM_YEAR),
  is_active: z.boolean().optional().default(true),
  display_order: z.number().int().min(0, "Display order must be 0 or higher").max(9999).optional().default(0),
  imageUrl: z.string().url(),
  imagePath: z.string().regex(/^execom\/[a-z0-9._-]+\.(webp|jpe?g|png)$/i, "Invalid execom image path"),
});

export const updateExecomMemberSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1, "Member name is required").max(120),
  position: z.string().trim().min(1, "Position is required").max(120),
  seniority: execomSenioritySchema,
  academic_year: z
    .string()
    .trim()
    .regex(ACADEMIC_YEAR_REGEX, "Academic year must match YYYY-YY (e.g. 2026-27)")
    .optional(),
  is_active: z.boolean().optional(),
  display_order: z.number().int().min(0, "Display order must be 0 or higher").max(9999).optional(),
});

export type EventFormValues = z.infer<typeof eventFormSchema>;
export type CreateMemberValues = z.infer<typeof createMemberSchema>;
export type CreateDeadlineValues = z.infer<typeof createDeadlineSchema>;
export type CreateExecomMemberValues = z.infer<typeof createExecomMemberSchema>;
export type UpdateExecomMemberValues = z.infer<typeof updateExecomMemberSchema>;

export interface EventRow {
  id: string;
  site: "iste" | "athena";
  status: EventStatus;
  title: string;
  description: string | null;
  slug?: string | null;
  event_date: string | null;
  venue: string | null;
  reg_fee?: string | null;
  reg_deadline?: string | null;
  registration_open: boolean;
  registration_link: string | null;
  is_published?: boolean;
  show_on_iste?: boolean;
  display_order?: number;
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

export interface ExecomMemberRow {
  id: number;
  name: string;
  position: string;
  seniority: ExecomSeniority;
  academic_year?: string;
  is_active?: boolean;
  display_order?: number;
  archived_at?: string | null;
  image_url: string;
  image_path: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}
