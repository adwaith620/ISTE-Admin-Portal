/** Resizes and compresses an image file to a verified WebP Blob in the browser. */
export async function compressPosterToWebP(file: File, maxWidth = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context unavailable.");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/webp", 0.85),
  );
  if (!blob || blob.size === 0) {
    throw new Error("Failed to compress image to WebP.");
  }
  if (blob.type !== "image/webp") {
    throw new Error(
      `Browser could not encode WebP (got "${blob.type || "unknown"}"). Try Chrome, Edge, or Firefox.`,
    );
  }
  return blob;
}

/** Rejects temporary preview URLs and non-HTTP(S) paths before upload checks or DB writes. */
export function isPersistentHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Verifies that an uploaded Storage object is publicly reachable and serves an
 * image MIME type before committing its URL to the database.
 */
export async function verifyPublicImageAccessible(
  url: string,
  expectedMimePrefix = "image/",
  timeoutMs = 8000,
): Promise<void> {
  if (!isPersistentHttpUrl(url)) {
    throw new Error("Refusing to save non-persistent image URL.");
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 405) {
      res = await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
  } catch {
    throw new Error("Uploaded image could not be verified as publicly accessible.");
  }

  if (!res.ok) {
    throw new Error(`Uploaded image is not publicly accessible (HTTP ${res.status}).`);
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.startsWith(expectedMimePrefix.toLowerCase())) {
    throw new Error(
      `Uploaded image returned unexpected content type "${contentType || "unknown"}".`,
    );
  }
}
