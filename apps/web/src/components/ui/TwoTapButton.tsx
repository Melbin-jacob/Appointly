'use client';

import { useEffect, useState } from 'react';

import { useCopy } from '@/lib/i18n/client';

import { Button } from './button';

const ARM_MS = 4000;

/** PRD §5.4 two-tap destructive action (Remove access, Remove service): first tap arms ("Tap again to confirm"), second confirms. */
export function TwoTapButton({
  label,
  ariaLabel,
  disabled,
  onConfirm,
}: {
  label: string;
  ariaLabel: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const t = useCopy();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => {
      setArmed(false);
    }, ARM_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [armed]);
  return (
    <Button
      type="button"
      variant="danger"
      disabled={disabled}
      aria-label={armed ? undefined : ariaLabel}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      <span aria-live="polite">{armed ? t.common.tapAgain : label}</span>
    </Button>
  );
}
