"use client";

import { useActionState } from "react";
import { Button, Card, Field, FormMessage, inputClass } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import { CopyButton } from "@/features/crm/components/copy-button";
import type { LoginState } from "../actions";

type LoginView = {
  username: string;
  displayName: string;
  email: string | null;
  lastLogin: string;
  disabled: boolean;
};

/**
 * One component for before and after the login exists, so the passcode returned by "Create login" stays on screen
 * when the page refreshes. It is held only here: leaving the page loses it.
 */
export function LoginCard({
  login,
  status,
  create,
  reset,
  setDisabled,
  welcome,
}: {
  login: LoginView | null;
  status: React.ReactNode;
  create: (prev: LoginState, fd: FormData) => Promise<LoginState>;
  reset: (() => Promise<LoginState>) | null;
  setDisabled: ((disabled: boolean) => Promise<void>) | null;
  /** The welcome message text (link and username, no passcode). Null when there is no login. */
  welcome: string | null;
}) {
  const [created, createAction, creating] = useActionState(create, {});
  const [renewed, resetAction, resetting] = useActionState<LoginState>(async () => (reset ? reset() : {}), {});
  const passcode = renewed.passcode ?? created.passcode;

  return (
    <Card title="Portal login" actions={status}>
      {passcode && (
        <div role="status" className="mb-5 flex flex-col gap-3 rounded-xl border border-accent/50 bg-raised p-4">
          <p className="text-sm text-body">
            Copy this passcode now. It is shown only once. Send it to the client apart from the username.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <code className="font-mono text-lg break-all text-foreground select-all">{passcode}</code>
            <CopyButton key={passcode} text={passcode} label="Copy passcode" variant="primary" />
          </div>
        </div>
      )}

      {login ? (
        <div className="flex flex-col gap-5">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            {[
              ["Username", login.username],
              ["Display name", login.displayName],
              ["Email", login.email ?? "Not set"],
              ["Last login", login.lastLogin],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 font-semibold break-words text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <FormMessage state={renewed} />
          {welcome && !login.disabled && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-raised p-4">
              <p className="text-sm text-body">Welcome message with the portal link and username. Send the passcode separately.</p>
              <CopyButton text={welcome} label="Copy welcome message" />
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-4">
            {/* A new key per passcode closes it again, so a second reset takes two clicks like the first. */}
            <details key={renewed.passcode} className="group text-sm">
              <summary className="cursor-pointer list-none rounded-lg px-1 py-0.5 font-medium text-body hover:text-foreground">
                <span className="group-open:hidden">Reset passcode</span>
                <span className="hidden group-open:inline">Cancel</span>
              </summary>
              <form action={resetAction} className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">The old passcode stops working and they are logged out.</span>
                <Button type="submit" variant="solid" pending={resetting} className="px-2.5 py-1 text-xs">
                  Make a new passcode
                </Button>
              </form>
            </details>
            {setDisabled &&
              (login.disabled ? (
                <form action={() => setDisabled(false)}>
                  <Button type="submit" className="px-2.5 py-1 text-xs">
                    Turn login back on
                  </Button>
                </form>
              ) : (
                <ConfirmButton
                  action={() => setDisabled(true)}
                  label="Disable login"
                  confirmLabel="Yes, disable"
                  message="They are logged out and cannot log in."
                />
              ))}
          </div>
        </div>
      ) : (
        <form action={createAction} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Username" hint="Letters, digits, . - _ only. Saved in lowercase.">
              <input
                name="username"
                required
                maxLength={64}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                defaultValue={created.values?.username}
                className={inputClass}
              />
            </Field>
            <Field label="Display name" hint="The person's name, as the portal greets them.">
              <input name="display_name" required maxLength={200} defaultValue={created.values?.display_name} className={inputClass} />
            </Field>
            <Field label="Email" hint="Optional.">
              <input name="email" type="email" maxLength={320} defaultValue={created.values?.email} className={inputClass} />
            </Field>
          </div>
          <FormMessage state={created} />
          <div>
            <Button type="submit" variant="solid" pending={creating}>
              Create login
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
