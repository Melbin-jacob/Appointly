import { ApiError } from '@appointly/shared';
import { en, errorCopy } from '@appointly/shared/copy';

import { Notice } from '@/components/ui/notice';

/** API failure → user copy (never the raw message). */
export function ApiErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <Notice tone="error">
      {errorCopy(error instanceof ApiError ? error.code : 'INTERNAL')}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="ms-2 underline">
          {en.common.retry}
        </button>
      ) : null}
    </Notice>
  );
}
