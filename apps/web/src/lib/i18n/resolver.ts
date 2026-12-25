import { type Messages, translateFormErrors } from '@appointly/shared/copy';
import type { FieldValues, Resolver } from 'react-hook-form';

/**
 * Wraps a form resolver so the shared schemas' messages (English constants, `validationCopy`) show in the
 * active language. Zod's own default messages are switched by `z.config` in `CopyProvider` (loaded on demand).
 */
export function localized<F extends FieldValues, C, O extends FieldValues>(
  resolver: Resolver<F, C, O>,
  t: Messages,
): Resolver<F, C, O> {
  return async (values, context, options) => {
    const result = await resolver(values, context, options);
    translateFormErrors(result.errors, t);
    return result;
  };
}
