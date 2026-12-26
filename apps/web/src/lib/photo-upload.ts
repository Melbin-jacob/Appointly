'use client';

import { fitWithin } from '@appointly/shared';

import { supabaseBrowser } from './supabase-browser';

export const PHOTO_PX = 256;

export const LOGO_PX = 512;

/** PRD §2.3: resize in the browser to fit 256 px and re-encode as JPEG (also strips EXIF metadata). */
export function resizeToJpeg(file: Blob, max = PHOTO_PX): Promise<Blob> {
  return resizeImage(file, max, 'image/jpeg');
}

/** Fit within `max` px and re-encode (PNG keeps a logo's transparency). Strips metadata either way. */
export async function resizeImage(file: Blob, max: number, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Could not encode image'));
      },
      type,
      0.85,
    );
  });
}

/**
 * Upload to a signed URL the API issued (`…/photo-upload`), as the signed-in user so storage RLS applies.
 * Returns the public URL to save on the profile.
 */
export async function uploadSigned(
  bucket: 'staff-photos' | 'logos',
  signed: { token: string; publicUrl: string },
  blob: Blob,
): Promise<string> {
  const path = signed.publicUrl.split(`/${bucket}/`)[1] ?? '';
  const { error } = await supabaseBrowser()
    .storage.from(bucket)
    .uploadToSignedUrl(path, signed.token, blob, { contentType: blob.type });
  if (error) throw error;
  return signed.publicUrl;
}
