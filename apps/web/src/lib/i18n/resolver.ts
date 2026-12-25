import { type Messages, translateValidation } from '@appointly/shared/copy';
import type { FieldValues, Resolver } from 'react-hook-form';

/** Rewrites every `message` in a react-hook-form errors tree (nested fields, arrays, `root`). */
function translateTree(node: unknown, t: Messages, seen = new Set<object>()): void {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  const record = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (key === 'ref') continue; // DOM element
    if (key === 'message' && typeof value === 'string') record[key] = translateValidation(t, value);
    else translateTree(value, t, seen);
  }
}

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
    translateTree(result.errors, t);
    return result;
  };
}
