import type { OptionList, Tables } from "@/lib/supabase/database.types";

export type {
  ActivityType,
  AuditStatus,
  DealStatus,
  LeadSource,
  OptionList,
} from "@/lib/supabase/database.types";

export type CrmOption = Tables<"crm_options">;
export type Lead = Tables<"leads">;
/** Lead plus the auto fields (follow-ups done, first/last touch) and stage flags. */
export type LeadOverview = Tables<"lead_overview">;
export type Activity = Tables<"activities">;
export type Deal = Tables<"deals">;

export type OptionsByList = Record<OptionList, CrmOption[]>;

/** Result returned to forms that use useActionState. */
export type FormState = { error?: string; ok?: boolean; values?: Record<string, string> };
