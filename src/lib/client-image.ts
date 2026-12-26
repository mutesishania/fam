/**
 * Browser-side image helper:
 * 1. Converts Apple HEIC/HEIF photos to JPEG using heic2any so iPhone photos never fail on Linux servers.
 * 2. Resizes oversized camera photos (> 2000px) to speed up 50+ batch uploads on mobile connections.
 */
export async function preparePhotoForUpload(file: File): Promise<File> {
  let workingBlob: Blob = file;
  let workingName = file.name;

  const lower = file.name.toLowerCase();
  const isHeic =
    lower.endsWith(".heic") ||
    lower.endsWith(".heif") ||
    file.type === "image/heic" ||
    file.type === "image/heif";

  if (isHeic) {
    const mod = await import("heic2any");
    const heic2any = mod.default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.88,
    });
    workingBlob = Array.isArray(converted) ? converted[0] : converted;
    workingName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
  }

  // Resize large photos (> 2000px or > 2.5MB) on a canvas for fast, reliable uploads
  try {
    const bitmap = await createImageBitmap(workingBlob);
    const maxDim = 2000;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale < 1 || workingBlob.size > 2.5 * 1024 * 1024 || isHeic) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const jpegBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.86)
        );
        bitmap.close();
        if (jpegBlob) {
          return new File([jpegBlob], workingName.replace(/\.[^.]+$/, ".jpg"), {
            type: "image/jpeg",
          });
        }
      }
    }
    bitmap.close();
  } catch {
    // Fallback to converted blob if createImageBitmap is unavailable
  }

  return new File([workingBlob], workingName, { type: workingBlob.type || "image/jpeg" });
}
