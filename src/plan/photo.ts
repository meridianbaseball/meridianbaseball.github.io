// A player's own photo: shrunk on his phone to a small square-ish JPEG before it is sent.
// No face detection or matching of any kind; the coach looks at it like any photo.
export const PHOTO_MAX = 480;

export async function shrinkPhoto(file: Blob, max = PHOTO_MAX): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('That photo didn\u2019t work.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.8);
}
