"use client";

import { useActionState } from "react";
import { Button, Field, inputClass } from "@/components/ui/form";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Username">
        <input name="username" autoComplete="username" defaultValue={state.username} required className={inputClass} />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="primary" pending={pending} className="mt-2 w-full rounded-full py-2.5">
        Sign in
      </Button>
    </form>
  );
}
