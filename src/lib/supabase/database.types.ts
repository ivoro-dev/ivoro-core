// Database types for Supabase. Hand-written to match supabase/migrations.
// Regenerate after schema changes with: npm run db:types

type Timestamps = { created_at: string; updated_at: string };

export type OptionList = "industry" | "stage" | "quiet_reason" | "offer" | "lost_reason";
export type LeadSource = "website" | "linkedin" | "instagram" | "referral" | "other";
export type AuditStatus = "not_offered" | "offered" | "sent";
export type ActivityType =
  | "message_sent"
  | "reply_received"
  | "follow_up"
  | "call"
  | "audit_sent"
  | "proposal_sent"
  | "note";
export type DealStatus = "open" | "won" | "lost";
export type ContentStatus = "draft" | "published";

type CrmOptionRow = {
  id: string;
  list: OptionList;
  label: string;
  position: number;
  archived: boolean;
  is_closed: boolean;
  needs_quiet_reason: boolean;
  /** The stage every new lead starts at. Exactly one stage has it. */
  is_start: boolean;
  created_at: string;
};

type LeadRow = Timestamps & {
  id: string;
  name: string;
  business_name: string | null;
  email: string | null;
  website: string | null;
  linkedin: string | null;
  instagram: string | null;
  country: string | null;
  industry_id: string | null;
  source: LeadSource;
  source_detail: string | null;
  stage_id: string;
  quiet_reason_id: string | null;
  next_follow_up: string | null;
  audit_status: AuditStatus | null;
  audit_link: string | null;
  profile_summary: string | null;
  conversation_summary: string | null;
};

type LeadOverviewRow = LeadRow & {
  is_closed: boolean;
  needs_quiet_reason: boolean;
  follow_ups_done: number;
  first_touch: string | null;
  last_touch: string | null;
};

type ActivityRow = {
  id: string;
  lead_id: string;
  occurred_at: string;
  type: ActivityType;
  note: string | null;
  created_at: string;
};

type DealRow = Timestamps & {
  id: string;
  lead_id: string;
  offer_id: string | null;
  value: number | null;
  currency: string;
  proposal_link: string | null;
  proposal_sent_on: string | null;
  status: DealStatus;
  lost_reason_id: string | null;
  care_retainer: boolean;
  care_retainer_monthly: number | null;
  close_date: string | null;
};

type FormSubmissionRow = {
  id: string;
  lead_id: string | null;
  consent: boolean;
  payload: unknown;
  created_at: string;
};

type BlogPostRow = Timestamps & {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  status: ContentStatus;
  published_at: string | null;
};

type ReelRow = Timestamps & {
  id: string;
  slug: string;
  title: string;
  video_url: string;
  transcript: string | null;
  status: ContentStatus;
  published_at: string | null;
};

// Insert: required columns stay required, columns with defaults or nullable become optional.
type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      crm_options: Table<CrmOptionRow, "list" | "label">;
      leads: Table<LeadRow, "name" | "source" | "stage_id">;
      activities: Table<ActivityRow, "lead_id" | "type">;
      deals: Table<DealRow, "lead_id">;
      form_submissions: Table<FormSubmissionRow, "consent" | "payload">;
      blog_posts: Table<BlogPostRow, "slug" | "title">;
      reels: Table<ReelRow, "slug" | "title" | "video_url">;
    };
    Views: {
      lead_overview: { Row: LeadOverviewRow; Relationships: [] };
    };
    Functions: { [_ in never]: never };
    Enums: {
      lead_source: LeadSource;
      audit_status: AuditStatus;
      activity_type: ActivityType;
      deal_status: DealStatus;
      content_status: ContentStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"] | keyof PublicSchema["Views"]> =
  T extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][T]["Row"]
    : T extends keyof PublicSchema["Views"]
      ? PublicSchema["Views"][T]["Row"]
      : never;
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
