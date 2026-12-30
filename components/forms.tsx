"use client";

import { startTransition, useActionState, useState, useSyncExternalStore } from "react";
import type { FormState } from "@/lib/actions";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** A form that keeps what was typed and shows the server's message. */
export function StateForm({ action, submit, className = "stack", children }: {
  action: Action;
  submit: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form
      className={className}
      // Used when the button is pressed before this page has finished loading. Without it the browser puts what was typed, passwords too, in the address.
      action={run}
      onSubmit={(e) => {
        // Submitting by hand avoids React clearing the fields when there's an error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      <button className="button primary" disabled={pending}>{pending ? "Please wait…" : submit}</button>
      <div role="status" className="small">
        {state?.error && <p className="error">{state.error}</p>}
        {state?.ok && <p className="ok">{state.ok}</p>}
      </div>
    </form>
  );
}

const never = () => () => {};
/** False until this page can run its own code. */
const useReady = () => useSyncExternalStore(never, () => true, () => false);

/** Asks before doing something. Off until the page is ready, because an earlier press would skip the question. */
export function ConfirmButton({ action, message, className, children }: {
  action: () => Promise<void>;
  message: string;
  className: string;
  children: React.ReactNode;
}) {
  const ready = useReady();
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      <button className={className} disabled={!ready}>{children}</button>
    </form>
  );
}

export function PasswordSetting({ hasPassword }: { hasPassword: boolean }) {
  const [on, setOn] = useState(hasPassword);
  return (
    <>
      <label className="check">
        <input type="checkbox" name="protected" checked={on} onChange={(e) => setOn(e.target.checked)} /> Require a password
      </label>
      {on && (
        <label className="field">
          {hasPassword ? "New password (leave empty to keep)" : "Gallery password"}
          <input name="password" type="text" autoComplete="off" maxLength={200} />
        </label>
      )}
    </>
  );
}

export function CopyLink({ path }: { path: string }) {
  const [label, setLabel] = useState("Copy link");
  return (
    <button
      type="button"
      className="button"
      onClick={async () => {
        const url = location.origin + path;
        try {
          await navigator.clipboard.writeText(url);
          setLabel("Copied");
          setTimeout(() => setLabel("Copy link"), 2000);
        } catch {
          prompt("Copy this link:", url);
        }
      }}
    >
      {label}
    </button>
  );
}
