import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'ghost' | 'danger';

const styles: Record<Variant, string> = {
  primary: 'bg-gold text-on-gold hover:brightness-95 disabled:opacity-60',
  ghost: 'border border-border bg-card text-ink hover:bg-paper disabled:opacity-60',
  danger: 'bg-rose text-on-rose hover:brightness-95 disabled:opacity-60',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-control inline-flex min-h-11 items-center justify-center px-4 font-semibold transition ${styles[variant]} ${className}`}
    />
  );
}
