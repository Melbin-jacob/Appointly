'use client';

import { ApiError } from '@appointly/shared';
import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useCopy } from '@/lib/i18n/client';
import { resizeToJpeg } from '@/lib/photo-upload';

/**
 * Staff photo picker (PRD §2.3): resized to a 256 px JPEG in the browser, then handed to `onUpload`, which
 * uploads and saves it (owner route, `/staff/me` route, or the preview's no-op) and returns the URL to show.
 */
export function PhotoField({
  name,
  color,
  photoUrl: initial,
  onUpload,
  onClear,
}: {
  name: string;
  color: string | null;
  photoUrl: string | null;
  onUpload: (jpeg: Blob) => Promise<string | null>;
  onClear: () => Promise<void>;
}) {
  const t = useCopy();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [photoUrl, setPhotoUrl] = useState(initial);

  const upload = useMutation({
    mutationFn: async (file: File) => onUpload(await resizeToJpeg(file)),
    onSuccess: (url) => {
      if (url) setPhotoUrl(url);
    },
  });
  const clear = useMutation({
    mutationFn: onClear,
    onSuccess: () => {
      setPhotoUrl(null);
    },
  });
  const busy = upload.isPending || clear.isPending;
  // Decode/canvas/storage failures are not ApiErrors: show friendly copy instead of a raw message.
  const decodeFailed = upload.error !== null && !(upload.error instanceof ApiError);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-ink-2 mb-1 font-medium">{t.staff.form.photo}</legend>
      <div className="flex flex-wrap items-center gap-3">
        <StaffAvatar name={name} color={color} photoUrl={photoUrl} size="lg" />
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={t.staff.form.choosePhoto}
          aria-describedby={hintId}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload.mutate(file);
          }}
        />
        <Button type="button" variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
          {upload.isPending ? t.staff.form.uploading : t.staff.form.choosePhoto}
        </Button>
        {photoUrl ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              clear.mutate();
            }}
          >
            {t.staff.form.removePhoto}
          </Button>
        ) : null}
      </div>
      <p id={hintId} className="text-ink-3 text-sm">
        {t.staff.form.photoHint}
      </p>
      {decodeFailed ? (
        <Notice tone="error">{t.staff.form.photoError}</Notice>
      ) : (
        <ApiErrorNotice error={upload.error ?? clear.error} />
      )}
    </fieldset>
  );
}
