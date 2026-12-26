import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

const STORAGE_ROOT = path.resolve(
  /*turbopackIgnore: true*/ process.cwd(),
  process.env.STORAGE_DIR || (process.env.VERCEL ? "/tmp/lineage-storage" : "./data/storage")
);

export async function ensureStorageDirs() {
  await Promise.all([
    fs.mkdir(path.join(STORAGE_ROOT, "originals"), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, "160"), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, "480"), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, "1200"), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, "audio"), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, "documents"), { recursive: true }),
  ]);
}

function safeKey(key: string): string {
  const cleaned = path.basename(key);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new Error("Invalid storage key");
  }
  return cleaned;
}

export function sha256Hex(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.subarray(0, 3).toString("ascii") === "GIF") return "image/gif";
  // HEIC/HEIF ftyp box
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heif"].includes(brand)) {
      return "image/heic";
    }
  }
  return null;
}

export function detectAudioMime(buffer: Buffer, fileName: string): string | null {
  const ext = path.extname(fileName).toLowerCase();
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "RIFF") return "audio/wav";
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "OggS") return "audio/ogg";
  if (buffer.length >= 3 && buffer.subarray(0, 3).toString("ascii") === "ID3") return "audio/mpeg";
  if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (buffer.length >= 8 && buffer.subarray(4, 8).toString("ascii") === "ftyp") return "audio/mp4";
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return "audio/webm";
  }
  if ([".mp3", ".m4a", ".wav", ".ogg", ".webm"].includes(ext)) {
    const map: Record<string, string> = {
      ".mp3": "audio/mpeg",
      ".m4a": "audio/mp4",
      ".wav": "audio/wav",
      ".ogg": "audio/ogg",
      ".webm": "audio/webm",
    };
    return map[ext];
  }
  return null;
}

export async function saveProcessedPhoto(buffer: Buffer) {
  const detected = detectImageMime(buffer);
  if (!detected) {
    throw new Error("Unsupported image format. Please upload JPEG, PNG, WebP, or HEIC photos.");
  }

  const key = `${crypto.randomUUID()}.webp`;
  const origKey = `${crypto.randomUUID()}.orig`;

  const base = sharp(buffer).rotate();
  const meta = await base.metadata();

  const [buf160, buf480, buf1200] = await Promise.all([
    sharp(buffer)
      .rotate()
      .resize(160, 160, { fit: "cover", position: "attention" })
      .webp({ quality: 80 })
      .toBuffer(),
    sharp(buffer)
      .rotate()
      .resize(480, 480, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer(),
    sharp(buffer)
      .rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer(),
  ]);

  // Best-effort local disk cache (DB bytea ensures persistence across serverless invocations)
  try {
    await ensureStorageDirs();
    await Promise.all([
      fs.writeFile(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, "originals", origKey), buffer),
      fs.writeFile(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, "160", key), buf160),
      fs.writeFile(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, "480", key), buf480),
      fs.writeFile(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, "1200", key), buf1200),
    ]);
  } catch {
    // Ignore disk write failure on read-only/ephemeral hosts
  }

  return {
    storageKey: key,
    mimeType: "image/webp",
    sizeBytes: buf1200.length,
    width: meta.width ?? null,
    height: meta.height ?? null,
    checksum: sha256Hex(buffer),
    data: buf1200,
    thumbData: buf480,
  };
}

export async function saveAudioFile(buffer: Buffer, fileName: string) {
  const mimeType = detectAudioMime(buffer, fileName);
  if (!mimeType) {
    throw new Error("Unsupported audio format. Please upload MP3, M4A, WAV, OGG, or WebM audio.");
  }
  const extMap: Record<string, string> = {
    "audio/mpeg": ".mp3",
    "audio/mp4": ".m4a",
    "audio/wav": ".wav",
    "audio/ogg": ".ogg",
    "audio/webm": ".webm",
  };
  const key = `${crypto.randomUUID()}${extMap[mimeType] || ".bin"}`;
  try {
    await ensureStorageDirs();
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, "audio", key), buffer);
  } catch {
    // Ignore disk write failure on ephemeral hosts
  }
  return {
    storageKey: key,
    mimeType,
    sizeBytes: buffer.length,
    checksum: sha256Hex(buffer),
    data: buffer,
  };
}

export async function readMediaFile(
  storageKey: string,
  kind: "PHOTO" | "AUDIO" | "DOCUMENT",
  size: "160" | "480" | "1200" = "1200"
): Promise<Buffer | null> {
  const safe = safeKey(storageKey);
  const folder = kind === "PHOTO" ? size : kind === "AUDIO" ? "audio" : "documents";
  const fullPath = path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, folder, safe);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

export async function deleteMediaFiles(storageKey: string, kind: "PHOTO" | "AUDIO" | "DOCUMENT") {
  const safe = safeKey(storageKey);
  const dirs = kind === "PHOTO" ? ["160", "480", "1200"] : kind === "AUDIO" ? ["audio"] : ["documents"];
  await Promise.all(
    dirs.map((d) => fs.unlink(path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, d, safe)).catch(() => {}))
  );
}
