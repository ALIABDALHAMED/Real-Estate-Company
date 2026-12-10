export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_IMAGE_BYTES = 1_500_000; // 1.5 MB compressed limit
export const MAX_IMAGES_PER_PROPERTY = 10;
const MAX_DIMENSION = 1600;

export function validateImageMimeType(mimeType: string): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new Error("Only JPEG, PNG, and WebP images are supported.");
  }
}

export async function compressPropertyImage(
  file: File
): Promise<{ blob: Blob; mimeType: string; fileName: string; size: number }> {
  validateImageMimeType(file.type);
  if (file.size > 15_000_000) {
    throw new Error("Image file is too large (max 15 MB before compression).");
  }

  const bitmap = await loadImageElement(file);
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height)
  );
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processing is unavailable in this browser.");
  }
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

  const outputMime =
    file.type === "image/png" ? "image/webp" : file.type;

  let blob = await canvasToBlob(canvas, outputMime, 0.82);
  if (blob.size > MAX_IMAGE_BYTES) {
    blob = await canvasToBlob(canvas, "image/jpeg", 0.68);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error(
      "Compressed image still exceeds the 1.5 MB per-image limit."
    );
  }

  return {
    blob,
    mimeType: blob.type || outputMime,
    fileName: file.name,
    size: blob.size,
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image file."));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to compress image."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error("Failed to read Blob bytes."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read Blob bytes."));
    reader.readAsArrayBuffer(blob);
  });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = await readBlobBytes(blob);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  if (!base64 || typeof base64 !== "string") {
    throw new Error("Invalid Base64 image payload.");
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
