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
  onFocus,
  onKeyDown,
  onPointerDown,
  onBlur,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const keyboardNavRef = useRef(false);
  const dirtyRef = useRef(false);
  const initialValueRef = useRef<string | null>(null);

  function submitIfDirty(select: HTMLSelectElement) {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    keyboardNavRef.current = false;
    initialValueRef.current = select.value;
    select.form?.requestSubmit();
  }

  return (
    <select
      {...props}
      onFocus={(event) => {
        initialValueRef.current = event.currentTarget.value;
        onFocus?.(event);
      }}
      onPointerDown={(event) => {
        keyboardNavRef.current = false;
        onPointerDown?.(event);
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) {
          keyboardNavRef.current = false;
        } else if (NAV_KEYS.has(event.key)) {
          keyboardNavRef.current = true;
        } else if (event.key === 'Enter') {
          submitIfDirty(event.currentTarget);
        } else if (event.key === 'Escape') {
          if (dirtyRef.current && initialValueRef.current !== null) {
            event.currentTarget.value = initialValueRef.current;
          }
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
        initialValueRef.current = event.currentTarget.value;
        event.currentTarget.form?.requestSubmit();
      }}
      onBlur={(event) => {
        onBlur?.(event);
        submitIfDirty(event.currentTarget);
      }}
    />
  );
}
