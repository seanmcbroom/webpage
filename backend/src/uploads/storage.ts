import { createHash } from "crypto";
import fs from "fs";
import path from "path";

export const UPLOADS_URL_PREFIX = "/uploads/";
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export type ImageType = "png" | "jpg" | "gif" | "webp" | "avif";

/**
 * Identify an image from its magic bytes. Only raster formats a browser can display
 * are accepted; notably not SVG, which can carry scripts.
 */
export function detectImageType(data: Buffer): ImageType | undefined {
  const ascii = (start: number, end: number) =>
    data.subarray(start, end).toString("latin1");

  if (
    data.length >= 8 &&
    data
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }

  if (
    data.length >= 3 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  ) {
    return "jpg";
  }

  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "gif";

  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";

  // ISO-BMFF: [size]["ftyp"][major brand]...
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) {
    return "avif";
  }

  return undefined;
}

/**
 * Store an image under a content-addressed name (identical uploads share one file).
 * Returns its public URL.
 */
export function storeImage(
  uploadsDir: string,
  data: Buffer,
  type: ImageType,
): string {
  const name = `${createHash("sha256").update(data).digest("hex").slice(0, 20)}.${type}`;
  const file = path.join(uploadsDir, name);

  if (!fs.existsSync(file)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    // Write then rename, so a crash never leaves a truncated file under the final name
    const temp = `${file}.${process.pid}.tmp`;

    fs.writeFileSync(temp, data);
    fs.renameSync(temp, file);
  }

  return `${UPLOADS_URL_PREFIX}${name}`;
}
