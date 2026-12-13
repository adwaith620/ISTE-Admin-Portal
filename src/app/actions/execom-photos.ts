"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { mutatePrivateJson, readPrivateJson } from "@/lib/portal-storage";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

const execomUpdateSchema = z.array(
  z.object({
    id: z.number().int().positive(),
    imageUrl: z.string().url(),
    imagePath: z.string().regex(/^execom\/\d+-[a-f0-9-]+\.webp$/i, "Invalid execom image path"),
  }),
).min(1).max(100);

export type ExecomSeniority = "senior" | "junior" | "faculty";

export interface ExecomMemberPhoto {
  id: number;
  name: string;
  position: string;
  seniority: ExecomSeniority;
  imageUrl: string;
  imagePath?: string | null;
  updatedAt?: string;
}

const EXECOM_PHOTOS_PATH = "execom_photos.json";
const LIVE_SITE_BASE = "https://www.istetkmce.in";

const DEFAULT_EXECOM_MEMBERS: ExecomMemberPhoto[] = [
  { id: 1, position: "PROGRAM COORDINATOR", name: "ANURAG PS", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/1.jpg` },
  { id: 2, position: "PROGRAM COORDINATOR", name: "SREEGAURI G UNNITHAN", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/2.jpg` },
  { id: 3, position: "PROGRAM COORDINATOR", name: "NEERAJA SR KRISHNA", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/3.jpg` },
  { id: 4, position: "LEAP PROGRAM COORDINATOR", name: "AARON GEORGE ROY", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/4.jpg` },
  { id: 5, position: "LEAP PROGRAM COORDINATOR", name: "AMRUTHA R", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/5.jpg` },
  { id: 6, position: "PUBLIC RELATIONS TEAM", name: "NASEEB E P", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/6.jpg` },
  { id: 7, position: "PUBLIC RELATIONS TEAM", name: "ANAGHA E", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/7.jpg` },
  { id: 8, position: "OPERATIONS TEAM", name: "ABHINAV SATHEESH", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/8.jpg` },
  { id: 9, position: "OPERATIONS TEAM", name: "DIYA RAVI", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/9.jpg` },
  { id: 10, position: "DESIGN TEAM", name: "MUHAMMAD SALMAN I S", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/10.jpg` },
  { id: 11, position: "DESIGN TEAM", name: "MUHAMMED RISHAD MP", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/11.jpg` },
  { id: 12, position: "DESIGN TEAM", name: "NIYA FATHIMA", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/12.jpg` },
  { id: 13, position: "DESIGN TEAM", name: "FATHIMA ABDULLA", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/13.jpg` },
  { id: 14, position: "DOCUMENTATION TEAM", name: "RAYAH RUQUIAH", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/14.jpg` },
  { id: 15, position: "DOCUMENTATION TEAM", name: "ALIYA S", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/15.jpg` },
  { id: 16, position: "DOCUMENTATION TEAM", name: "AVANTHIKA S", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/16.jpg` },
  { id: 17, position: "DOCUMENTATION TEAM", name: "ARYA K S", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/17.jpg` },
  { id: 18, position: "STUDENT REPRESENTATIVE", name: "AKHIL V V", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/18.jpg` },
  { id: 19, position: "STUDENT REPRESENTATIVE", name: "MYIESHA MOHAMED SHAFI", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/19.jpg` },
  { id: 20, position: "TECHNICAL TEAM", name: "SHAMIL ROSHAN N", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/20.jpg` },
  { id: 21, position: "TECHNICAL TEAM", name: "ANURENJ AR", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/21.jpg` },
  { id: 22, position: "REGISTRATION TEAM", name: "FARHANA N", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/22.jpg` },
  { id: 23, position: "REGISTRATION TEAM", name: "SHIVANG RAJEEVAN", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/23.jpg` },
  { id: 24, position: "FINANCE TEAM", name: "FARISH BASHEER", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/24.jpg` },
  { id: 25, position: "FINANCE TEAM", name: "MALAVIKA SHREEKUMAR", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/25.jpg` },
  { id: 26, position: "VIDEO EDITOR", name: "MOHAMMED NAS NISHAD", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/26.jpg` },
  { id: 27, position: "EXECOM MEMBERS", name: "HADEE MUHAMMED", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/27.jpg` },
  { id: 28, position: "EXECOM MEMBERS", name: "SREYA S", seniority: "junior", imageUrl: `${LIVE_SITE_BASE}/members-photo/28.jpg` },

  { id: 30, position: "CHAIRPERSON", name: "ASWIN JP", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/30.jpeg` },
  { id: 31, position: "VICE CHAIRPERSON", name: "RENAH RIYAS", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/31.jpg` },
  { id: 32, position: "GENERAL SECRETARY", name: "YADU KRISHNAN", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/32.jpg` },
  { id: 33, position: "LEAP EVENT ORGANIZING LEAD", name: "DEVIKA A K", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/33.jpg` },
  { id: 34, position: "LEAP EVENT ORGANIZING LEAD", name: "NAFIH KOYA VM", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/34.jpg` },
  { id: 35, position: "EVENT ORGANIZING LEAD", name: "FARDEEN MOHAMMED", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/35.jpg` },
  { id: 36, position: "EVENT ORGANIZING LEAD", name: "PARTHIV J PRASAD", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/36.jpg` },
  { id: 37, position: "EVENT ORGANIZING LEAD", name: "RABIA S", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/37.jpg` },
  { id: 38, position: "STUDENT REPRESENTATIVE HEAD", name: "ATHILA ZUBAIR NV", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/38.jpg` },
  { id: 39, position: "STUDENT REPRESENTATIVE HEAD", name: "DEVANANDA TP", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/39.jpg` },
  { id: 40, position: "STUDENT REPRESENTATIVE HEAD", name: "DEVIKA D", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/40.jpg` },
  { id: 41, position: "PUBLIC RELATIONS HEAD", name: "NADHRAN BIN UROOJ", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/41.jpg` },
  { id: 42, position: "PUBLIC RELATIONS HEAD", name: "NAVYA KM", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/42.jpg` },
  { id: 43, position: "PUBLIC RELATIONS HEAD", name: "FATHIMA SHERIN M", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/43.jpg` },
  { id: 44, position: "REGISTRATION HEAD", name: "SAVIO OUSEPH", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/44.jpg` },
  { id: 45, position: "REGISTRATION HEAD", name: "KASINATHAN E", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/45.jpg` },
  { id: 46, position: "FINANCE HEAD", name: "MUHAMMED SALIH U K", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/46.jpg` },
  { id: 47, position: "FINANCE HEAD", name: "ASWINRAJ H", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/47.jpg` },
  { id: 48, position: "DESIGN HEAD", name: "SACHIN V", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/48.jpg` },
  { id: 49, position: "DESIGN HEAD", name: "JALVA AK", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/49.jpg` },
  { id: 50, position: "DESIGN HEAD", name: "SHAMIL CA", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/50.jpg` },
  { id: 51, position: "TECHNICAL HEAD", name: "ABHISHEK BABU M", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/51.jpg` },
  { id: 52, position: "TECHNICAL HEAD", name: "ANGEL ABRAHAM", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/52.jpg` },
  { id: 53, position: "DOCUMENTATION HEAD", name: "DANY JAMES", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/53.jpg` },
  { id: 54, position: "DOCUMENTATION HEAD", name: "SURYAJA V SURESH", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/54.jpg` },
  { id: 55, position: "OPERATIONS HEAD", name: "RAMJITH MM", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/55.jpg` },
  { id: 56, position: "OPERATIONS HEAD", name: "HADYA UNAIS", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/56.jpg` },
  { id: 57, position: "OPERATIONS HEAD", name: "ABHIRAM RATHNAKARAN", seniority: "senior", imageUrl: `${LIVE_SITE_BASE}/members-photo/57.jpg` },

  { id: 58, position: "FACULTY COORDINATOR", name: "Dr. Jessin T A", seniority: "faculty", imageUrl: `${LIVE_SITE_BASE}/members-photo/100.jpg` },
];

export async function fetchExecomPhotos(): Promise<ExecomMemberPhoto[]> {
  await requireRole(["admin", "tech", "tech-head"], { redirectOnFail: false });
  const stored = await readPrivateJson<ExecomMemberPhoto[]>(EXECOM_PHOTOS_PATH, []);
  if (!Array.isArray(stored) || stored.length === 0) {
    return DEFAULT_EXECOM_MEMBERS;
  }

  const byId = new Map<number, ExecomMemberPhoto>(stored.map((m) => [m.id, m]));
  return DEFAULT_EXECOM_MEMBERS.map((def) => byId.get(def.id) ?? def);
}

export async function pushExecomPhotoChanges(
  updates: {
    id: number;
    imageUrl: string;
    imagePath: string;
  }[],
): Promise<ExecomMemberPhoto[]> {
  await requireRole(["admin", "tech", "tech-head"], { redirectOnFail: false });
  const parsedUpdates = execomUpdateSchema.parse(updates);
  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const expectedPrefix = `${supabaseBase}/storage/v1/object/public/event-posters/`;
  for (const u of parsedUpdates) {
    if (!supabaseBase || !u.imageUrl.startsWith(`${expectedPrefix}${u.imagePath}`)) {
      throw new Error("Invalid execom image URL.");
    }
  }

  const oldPaths = await mutatePrivateJson<ExecomMemberPhoto[], string[]>(
    EXECOM_PHOTOS_PATH,
    DEFAULT_EXECOM_MEMBERS,
    (current) => {
      const base =
        Array.isArray(current) && current.length > 0 ? current : DEFAULT_EXECOM_MEMBERS;
      const byId = new Map<number, ExecomMemberPhoto>(base.map((m) => [m.id, m]));
      const obsolete: string[] = [];

      for (const item of parsedUpdates) {
        const existing =
          byId.get(item.id) ?? DEFAULT_EXECOM_MEMBERS.find((m) => m.id === item.id);
        if (!existing) continue;
        if (existing.imagePath && existing.imagePath !== item.imagePath) {
          obsolete.push(existing.imagePath);
        }
        byId.set(item.id, {
          ...existing,
          imageUrl: item.imageUrl,
          imagePath: item.imagePath,
          updatedAt: new Date().toISOString(),
        });
      }

      return {
        next: DEFAULT_EXECOM_MEMBERS.map((def) => byId.get(def.id) ?? def),
        result: obsolete,
      };
    },
  );

  if (oldPaths.length > 0) {
    const supabase = await createClient();
    await supabase.storage.from("event-posters").remove(Array.from(new Set(oldPaths)));
  }

  await triggerSiteRevalidation("iste");
  return fetchExecomPhotos();
}
