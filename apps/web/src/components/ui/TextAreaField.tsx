import { type Ref, type TextareaHTMLAttributes, useId } from 'react';

interface Props extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string | undefined;
  ref?: Ref<HTMLTextAreaElement>;
}

/** Labelled textarea with accessible error wiring (matches TextField). */
export function TextAreaField({ label, error, ref, id, rows = 3, ...props }: Props) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={fieldId} className="text-ink-2 font-medium">
        {label}
      </label>
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className="rounded-control border-border bg-card text-ink aria-invalid:border-rose border px-3 py-2 text-base"
        {...props}
      />
      {error ? (
        <p id={`${fieldId}-error`} className="text-rose text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
