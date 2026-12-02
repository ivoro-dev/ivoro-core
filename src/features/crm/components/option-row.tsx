"use client";

import { useActionState } from "react";
import { Button, FormMessage, inputClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { CrmOption, FormState } from "../types";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

export function OptionRow({
  option,
  usage,
  update,
  moveUp,
  moveDown,
  toggleArchived,
  first,
  last,
}: {
  option: CrmOption;
  usage: number;
  update: Action;
  moveUp: () => Promise<void>;
  moveDown: () => Promise<void>;
  toggleArchived: () => Promise<void>;
  first: boolean;
  last: boolean;
}) {
  const [state, formAction, pending] = useActionState(update, {});
  const formId = `option-${option.id}`;

  return (
    <li className={cn("flex flex-col gap-2 py-3", option.archived && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        <form id={formId} action={formAction} className="contents">
          <input
            name="label"
            defaultValue={state.values?.label ?? option.label}
            required
            maxLength={100}
            aria-label="Name"
            className={cn(inputClass, "min-w-0 flex-1 basis-40 sm:max-w-72")}
          />
          <Button type="submit" pending={pending} className="px-2.5 py-1.5 text-xs">
            Save
          </Button>
        </form>
        <span className="ml-auto flex items-center gap-1 text-xs text-muted">
          <span className="mr-2 tabular-nums">{usage} in use</span>
          <form action={moveUp}>
            <Button type="submit" variant="ghost" disabled={first} aria-label="Move up" className="px-2 py-1 text-xs">
              ↑
            </Button>
          </form>
          <form action={moveDown}>
            <Button type="submit" variant="ghost" disabled={last} aria-label="Move down" className="px-2 py-1 text-xs">
              ↓
            </Button>
          </form>
          <form action={toggleArchived}>
            <Button type="submit" variant="ghost" className="px-2 py-1 text-xs">
              {option.archived ? "Restore" : "Archive"}
            </Button>
          </form>
        </span>
      </div>
      <FormMessage state={state} />
    </li>
  );
}

export function AddOptionForm({ action, placeholder }: { action: Action; placeholder: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2 border-t border-border pt-4">
      <div className="flex gap-2">
        <input name="label" required maxLength={100} placeholder={placeholder} className={cn(inputClass, "min-w-0 flex-1 sm:max-w-72")} />
        <Button type="submit" pending={pending} className="px-3 py-1.5 text-xs">
          Add
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
