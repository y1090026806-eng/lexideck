import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { arraysEqual, parseCohesionSignals } from './edit-helpers';

export interface SignalsInputProps {
  id: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
  className?: string;
}

/**
 * Draft-friendly text input for `cohesionSignals`.
 *
 * The parent stores the parsed array, so the raw draft (e.g. a trailing comma
 * or half-typed word) is kept locally while typing. It only re-syncs from the
 * prop when the parsed draft and the prop genuinely differ — i.e. when the
 * block was changed from outside — which prevents the cursor/draft from being
 * rewritten by our own `onChange` round-trip.
 */
export function SignalsInput({ id, value, onChange, className }: SignalsInputProps): ReactNode {
  const [draft, setDraft] = useState(() => value.join(', '));

  useEffect(() => {
    setDraft((current) =>
      arraysEqual(parseCohesionSignals(current), value) ? current : value.join(', '),
    );
  }, [value]);

  return (
    <input
      id={id}
      data-testid={id}
      type="text"
      value={draft}
      placeholder="用逗号分隔，例如：however, therefore"
      className={className}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        onChange(parseCohesionSignals(raw));
      }}
    />
  );
}
