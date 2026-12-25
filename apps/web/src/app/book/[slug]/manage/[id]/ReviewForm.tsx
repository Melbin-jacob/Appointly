'use client';

import {
  type ReviewFormOutput,
  reviewFormSchema,
  type ReviewFormValues,
  toPublicReview,
} from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

const STARS = ['1', '2', '3', '4', '5'] as const;

/**
 * 1–5 stars + optional comment for a completed visit (`public.submitReview`, once per booking). The stars
 * are a radio group: arrow keys move, each star is labelled "n of 5 stars".
 */
export function ReviewForm({
  appointmentId,
  token,
  businessName,
  onDone,
}: {
  appointmentId: string;
  token: string;
  businessName: string;
  onDone: () => void;
}) {
  const t = useCopy();
  const form = useForm<ReviewFormValues, unknown, ReviewFormOutput>({
    resolver: localized(zodResolver(reviewFormSchema), t),
    defaultValues: { comment: '' },
  });
  // Unset until a star is picked: Number(undefined) is NaN, read as 0.
  const rating = Number(useWatch({ control: form.control, name: 'rating' })) || 0;
  const send = useMutation({
    mutationFn: (v: ReviewFormOutput) =>
      api.call('public.submitReview', { body: toPublicReview({ appointmentId, token }, v) }),
    onSuccess: onDone,
  });
  const legendId = useId();
  const errorId = useId();
  const error = form.formState.errors.rating?.message;

  if (send.isSuccess) return <Notice tone="success">{t.book.manage.review.thanks}</Notice>;

  return (
    <form
      noValidate
      className="border-border flex flex-col gap-3 border-t pt-4"
      aria-labelledby={legendId}
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          send.mutate(v);
        })(e);
      }}
    >
      <h2 id={legendId} className="text-xl">
        {t.book.manage.review.title}
      </h2>
      <p className="text-ink-2">{format(t.book.manage.review.intro, { business: businessName })}</p>
      <fieldset aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined}>
        <legend className="mb-1 font-semibold">{t.book.manage.review.stars}</legend>
        <div className="flex gap-1">
          {STARS.map((n) => (
            <label key={n} className="relative cursor-pointer">
              <input type="radio" value={n} className="peer sr-only" {...form.register('rating')} />
              <span className="sr-only">{plural(t.locale, t.book.manage.review.star, Number(n))}</span>
              <span
                aria-hidden="true"
                className={`peer-focus-visible:ring-gold-ring rounded-control flex size-11 items-center justify-center text-3xl leading-none peer-focus-visible:ring-2 ${
                  Number(n) <= rating ? 'text-gold-text' : 'text-ink-3'
                }`}
              >
                {Number(n) <= rating ? '★' : '☆'}
              </span>
            </label>
          ))}
        </div>
        {error ? (
          <p id={errorId} className="text-rose mt-1 text-sm" role="alert">
            {error}
          </p>
        ) : null}
      </fieldset>
      <TextAreaField label={t.book.manage.review.comment} maxLength={2000} {...form.register('comment')} />
      <ApiErrorNotice error={send.error} />
      <div>
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? t.common.loading : t.book.manage.review.submit}
        </Button>
      </div>
    </form>
  );
}
