import { z } from "zod";

export const siteSchema = z.enum(["iste", "athena"]);
export const eventStatusSchema = z.enum(["ongoing", "upcoming", "past"]);
export const roleSchema = z.enum(["admin", "pr"]);

export const eventPosterSchema = z.object({
  url: z.string().min(1),
  path: z.string().default(""),
  label: z.string().trim().max(60).optional().default(""),
});

export type EventPoster = z.infer<typeof eventPosterSchema>;

export const eventFormSchema = z.object({
  id: z.string().uuid().optional(),
  site: siteSchema,
  status: eventStatusSchema,
  title: z.string().trim().min(1, "Event title is required"),
  description: z.string().trim().optional().default(""),
  event_date: z.string().trim().optional().default(""),
  venue: z.string().trim().optional().default(""),
  registration_link: z
    .string()
    .trim()
    .refine((v) => !v || /^https?:\/\/.+/.test(v), "Enter a valid URL (https://...)")
    .optional()
    .default(""),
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

export type UserRole = z.infer<typeof roleSchema>;
export type EventStatus = z.infer<typeof eventStatusSchema>;
export type EventFormValues = z.infer<typeof eventFormSchema>;
export type CreateMemberValues = z.infer<typeof createMemberSchema>;

export interface EventRow {
  id: string;
  site: "iste" | "athena";
  status: EventStatus;
  title: string;
  description: string | null;
  event_date: string | null;
  venue: string | null;
  registration_link: string | null;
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
