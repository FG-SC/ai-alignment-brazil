'use client';

import {startTransition, useActionState, type FormEvent} from 'react';
import type {ActionState} from '@/lib/action-state';

/**
 * React 19 resets uncontrolled form fields after a form action finishes. Draft
 * editors must keep the author's text when validation or a database write
 * fails, so dispatch the action ourselves from onSubmit instead of passing it
 * through `<form action={...}>`.
 */
export function useServerActionForm(
  action: (state: ActionState, formData: FormData) => Promise<ActionState>,
  initialState: ActionState,
) {
  const [state, dispatch, pending] = useActionState(action, initialState);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nativeEvent = event.nativeEvent as SubmitEvent;
    const submitter = nativeEvent.submitter as HTMLButtonElement | null;
    const formData = new FormData(event.currentTarget);
    if (submitter?.name) {
      formData.set(submitter.name, submitter.value);
    }
    startTransition(() => {
      dispatch(formData);
    });
  }

  return {state, pending, handleSubmit};
}
