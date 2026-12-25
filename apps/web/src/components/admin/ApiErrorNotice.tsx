'use client';

import { ApiError } from '@appointly/shared';
import { errorCopy } from '@appointly/shared/copy';
import { useQueryClient } from '@tanstack/react-query';

import { Notice } from '@/components/ui/notice';
import { useCopy } from '@/lib/i18n/client';

/**
 * API failure → user copy (never the raw message). Pass `retry` when the error came from loading data: the
 * button refetches every failed query on screen, so one tap recovers the whole page. Leave it off for a failed
 * action (save, remove), which the user repeats with the action's own button.
 */
export function ApiErrorNotice({ error, retry = false }: { error: unknown; retry?: boolean }) {
  const t = useCopy();
  const qc = useQueryClient();
  if (!error) return null;
  return (
    <Notice tone="error">
      {errorCopy(error instanceof ApiError ? error.code : 'INTERNAL', t)}
      {retry ? (
        <button
          type="button"
          onClick={() =>
            void qc.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' })
          }
          className="ms-2 inline-flex min-h-6 items-center underline"
        >
          {t.common.retry}
        </button>
      ) : null}
    </Notice>
  );
}
