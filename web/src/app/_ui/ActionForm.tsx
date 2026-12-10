"use client";

import { useActionState, type ReactNode } from "react";

export type ActionResult = { error?: string; ok?: string } | undefined;
export type FormAction = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/**
 * A form posting to a server action. Shows the action's error or confirmation in a live region and
 * disables the submit button while the action runs, so a double click can't submit twice.
 */
export function ActionForm(props: {
  action: FormAction;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "compact" | "danger";
  className?: string;
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(props.action, undefined);
  const btn = {
    primary: "dv-btn dv-btn--primary",
    secondary: "dv-btn",
    compact: "dv-btn dv-btn--compact",
    danger: "dv-btn dv-btn--danger",
  }[props.variant ?? "primary"];
  return (
    <form action={formAction} className={props.className ?? "dv-stack"}>
      {props.children}
      <div>
        <button className={btn} type="submit" disabled={pending} aria-disabled={pending}>
          {pending ? props.pendingLabel ?? "Working…" : props.submitLabel}
        </button>
        <p aria-live="polite" role={state?.error ? "alert" : undefined}
          className={state?.error ? "dv-form-error" : "dv-hint"} style={{ margin: state ? "8px 0 0" : 0 }}>
          {state?.error ?? state?.ok ?? ""}
        </p>
      </div>
    </form>
  );
}
