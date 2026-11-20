/**
 * Post images are shown at most 700 CSS px wide, so 1600 px covers high-density screens.
 * Very tall images (phone screenshots) are capped too.
 */
const MAX_WIDTH = 1600;
const MAX_HEIGHT = 3200;
const QUALITY = 0.85;

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Shrink an image and re-encode it as WebP before it's uploaded. Re-encoding also
 * drops metadata such as the GPS location in a phone photo. GIFs are left alone so
 * animations survive. Rejects if the browser can't decode the file.
 */
export async function prepareImage(file: Blob): Promise<Blob> {
  if (file.type === "image/gif") return file;

  // Applies the EXIF orientation, so rotated phone photos come out upright
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      MAX_WIDTH / bitmap.width,
      MAX_HEIGHT / bitmap.height
    );
    const canvas = document.createElement("canvas");

    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");

    if (!context) return file;

    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const webp = await toBlob(canvas, "image/webp", QUALITY);

    if (webp?.type === "image/webp") return webp;

    // Browsers without a WebP encoder (older Safari) hand back a PNG instead
    const fallback = await toBlob(
      canvas,
      file.type === "image/png" ? "image/png" : "image/jpeg",
      QUALITY
    );

    return fallback ?? file;
  } finally {
    bitmap.close();
  }
}
