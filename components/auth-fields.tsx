"use client";

import { useState } from "react";

const ICONS = {
  person: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.700 1.900 7.500 5.500" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 8 8 5.500L20 8" /></>,
  lock: <><rect x="5" y="10.500" width="14" height="10" rx="2.500" /><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3" /></>,
  eye: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="3" /></>,
  closed: <path d="M3 10c2.200 3 5.200 4.500 9 4.500s6.800-1.500 9-4.500M12 14.500V18M6.500 13.200 4.800 16M17.500 13.200l1.700 2.800" />,
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[name]}</svg>;
}

/** A labelled box with a small picture inside it. Password boxes also get a button to show what was typed. */
export function AuthField({ label, icon, type, ...input }: { label: string; icon: "person" | "mail" | "lock" } & React.ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  const id = `auth-${input.name}`;
  return (
    <div className="field auth-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <Icon name={icon} />
        <input {...input} id={id} type={shown ? "text" : type} required />
        {type === "password" && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"}>
            <Icon name={shown ? "eye" : "closed"} />
          </button>
        )}
      </div>
    </div>
  );
}
