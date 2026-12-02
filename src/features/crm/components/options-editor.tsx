import { Card, Chip } from "@/components/ui/form";
import { createOption, moveOption, setOptionArchived, updateOption } from "../actions";
import { OPTION_LISTS, OPTION_LIST_ORDER } from "../constants";
import { getOptionUsage, getOptions } from "../queries";
import type { CrmOption } from "../types";
import { AddOptionForm, OptionRow } from "./option-row";

/** Stages are fixed (2 Dec 2026): shown read-only, never edited here. */
function StageList({ stages, usage }: { stages: CrmOption[]; usage: Map<string, number> }) {
  return (
    <ul className="divide-y divide-border">
      {stages
        .filter((s) => !s.archived)
        .map((s) => {
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm">
              <span className="min-w-0 font-semibold text-foreground sm:w-48">{s.label}</span>
              <span className="flex flex-wrap gap-1.5">
                {s.is_start && <Chip tone="accent">Every new lead starts here</Chip>}
                {s.is_closed && <Chip>Closes the lead</Chip>}
                {s.needs_quiet_reason && <Chip>Asks for a quiet reason</Chip>}
              </span>
              <span className="ml-auto text-xs tabular-nums text-muted">{usage.get(s.id) ?? 0} in use</span>
            </li>
          );
        })}
    </ul>
  );
}

export async function OptionsEditor() {
  const [options, usage] = await Promise.all([getOptions(), getOptionUsage()]);

  return (
    <div className="flex flex-col gap-6">
      {OPTION_LIST_ORDER.map((list) => {
        const rows = options[list];
        const meta = OPTION_LISTS[list];
        return (
          <Card key={list} title={meta.label}>
            <p className="-mt-2 mb-2 text-sm text-muted">{meta.description}</p>
            {list === "stage" ? (
              <StageList stages={rows} usage={usage} />
            ) : (
            <>
            <ul className="divide-y divide-border">
              {rows.map((option, i) => (
                <OptionRow
                  key={option.id}
                  option={option}
                  usage={usage.get(option.id) ?? 0}
                  update={updateOption.bind(null, option.id)}
                  moveUp={moveOption.bind(null, option.id, "up")}
                  moveDown={moveOption.bind(null, option.id, "down")}
                  toggleArchived={setOptionArchived.bind(null, option.id, !option.archived)}
                  first={i === 0}
                  last={i === rows.length - 1}
                />
              ))}
            </ul>
            <AddOptionForm action={createOption.bind(null, list)} placeholder={`Add to ${meta.label.toLowerCase()}`} />
            </>
            )}
          </Card>
        );
      })}
    </div>
  );
}
