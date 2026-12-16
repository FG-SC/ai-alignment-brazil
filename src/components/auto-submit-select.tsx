'use client';

import {useRef, type SelectHTMLAttributes} from 'react';

const NAV_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

export function AutoSubmitSelect({
  onChange,
  onKeyDown,
  onPointerDown,
  onBlur,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const keyboardNavRef = useRef(false);
  const dirtyRef = useRef(false);

  function submitIfDirty(select: HTMLSelectElement) {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    keyboardNavRef.current = false;
    select.form?.requestSubmit();
  }

  return (
    <select
      {...props}
      onPointerDown={(event) => {
        keyboardNavRef.current = false;
        onPointerDown?.(event);
      }}
      onKeyDown={(event) => {
        if (NAV_KEYS.has(event.key)) {
          keyboardNavRef.current = true;
        } else if (event.key === 'Enter') {
          submitIfDirty(event.currentTarget);
        } else if (event.key === 'Escape') {
          keyboardNavRef.current = false;
          dirtyRef.current = false;
        }
        onKeyDown?.(event);
      }}
      onChange={(event) => {
        onChange?.(event);
        if (keyboardNavRef.current) {
          dirtyRef.current = true;
          return;
        }
        event.currentTarget.form?.requestSubmit();
      }}
      onBlur={(event) => {
        onBlur?.(event);
        submitIfDirty(event.currentTarget);
      }}
    />
  );
}
