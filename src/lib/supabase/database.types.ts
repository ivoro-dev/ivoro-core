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
export type AddedBy = "danish" | "uswa";
export type ContentStatus = "draft" | "published";
export type PortalEventType =
  | "login"
  | "login_failed"
  | "passcode_changed"
  | "approval_decided"
  | "file_uploaded"
  | "need_sent";

export type ProjectStatus = "planning" | "active" | "paused" | "done";
export type MilestoneStatus = "planned" | "in_progress" | "awaiting_approval" | "approved";
export type PaymentStatus = "unpaid" | "invoiced" | "paid";
export type NeedStatus = "open" | "sent" | "done";
export type ApprovalStatus = "pending" | "approved" | "changes_requested";
export type FileUploader = "ivoro" | "client";
export type FileUploadStatus = "pending" | "ready";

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
  added_by: AddedBy;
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

type ClientRow = Timestamps & {
  id: string;
  lead_id: string | null;
  name: string;
  company: string | null;
  archived_at: string | null;
  /** The one sample client for sales calls (unique, database rule). */
  is_demo: boolean;
};

type PortalUserRow = Timestamps & {
  id: string;
  client_id: string;
  /** Trimmed and lowercase (enforced by the database). */
  username: string;
  passcode_hash: string;
  display_name: string;
  email: string | null;
  must_change_passcode: boolean;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  disabled_at: string | null;
};

type PortalSessionRow = {
  id: string;
  portal_user_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string | null;
  created_at: string;
};

type PortalEventRow = {
  id: string;
  portal_user_id: string | null;
  client_id: string | null;
  type: PortalEventType;
  meta: Record<string, unknown>;
  created_at: string;
};

type ProjectRow = Timestamps & {
  id: string;
  client_id: string;
  name: string;
  status: ProjectStatus;
  phase: string | null;
  next_step: string | null;
  started_on: string | null;
  target_date: string | null;
};

type MilestoneRow = Timestamps & {
  id: string;
  project_id: string;
  position: number;
  title: string;
  scope: string | null;
  /** Integer cents. */
  amount_cents: number;
  /** Three capital letters, e.g. USD. */
  currency: string;
  status: MilestoneStatus;
  payment_status: PaymentStatus;
  payment_url: string | null;
  due_on: string | null;
  /** Set exactly when payment_status is paid (enforced by the database). */
  paid_on: string | null;
};

type UpdateRow = Timestamps & {
  id: string;
  project_id: string;
  body: string;
  /** Null while it is a draft. */
  published_at: string | null;
};

type NeedRow = Timestamps & {
  id: string;
  project_id: string;
  title: string;
  details: string | null;
  status: NeedStatus;
  due_on: string | null;
};

type ApprovalRow = Timestamps & {
  id: string;
  project_id: string;
  milestone_id: string | null;
  title: string;
  details: string | null;
  link_url: string | null;
  status: ApprovalStatus;
  /** Required when status is changes_requested (database rule). */
  client_note: string | null;
  /** Set exactly when status is not pending (database rule). Decisions are final. */
  decided_at: string | null;
  decided_by: string | null;
};

type FileRow = Timestamps & {
  id: string;
  project_id: string;
  /** A file belongs to a need or an approval, not both. */
  need_id: string | null;
  approval_id: string | null;
  uploaded_by: FileUploader;
  /** Path in the private `portal-files` bucket. */
  storage_path: string;
  name: string;
  /** 1 to 26214400 (25 MB). */
  size_bytes: number;
  mime: string;
  upload_status: FileUploadStatus;
};

// Insert: required columns stay required, columns with defaults or nullable become optional.
type Table<Row, Required extends keyof Row, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

// A many-to-one foreign key, so embedded selects are typed.
type BelongsTo<Name extends string, Column extends string, Target extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Target;
  referencedColumns: ["id"];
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
      clients: Table<ClientRow, "name", [BelongsTo<"clients_lead_id_fkey", "lead_id", "leads">]>;
      portal_users: Table<
        PortalUserRow,
        "client_id" | "username" | "passcode_hash" | "display_name",
        [BelongsTo<"portal_users_client_id_fkey", "client_id", "clients">]
      >;
      portal_sessions: Table<
        PortalSessionRow,
        "portal_user_id" | "token_hash" | "expires_at",
        [BelongsTo<"portal_sessions_portal_user_id_fkey", "portal_user_id", "portal_users">]
      >;
      portal_events: Table<PortalEventRow, "type">;
      projects: Table<ProjectRow, "client_id" | "name", [BelongsTo<"projects_client_id_fkey", "client_id", "clients">]>;
      milestones: Table<
        MilestoneRow,
        "project_id" | "position" | "title",
        [BelongsTo<"milestones_project_id_fkey", "project_id", "projects">]
      >;
      updates: Table<UpdateRow, "project_id" | "body", [BelongsTo<"updates_project_id_fkey", "project_id", "projects">]>;
      needs: Table<NeedRow, "project_id" | "title", [BelongsTo<"needs_project_id_fkey", "project_id", "projects">]>;
      approvals: Table<
        ApprovalRow,
        "project_id" | "title",
        [
          BelongsTo<"approvals_project_id_fkey", "project_id", "projects">,
          BelongsTo<"approvals_milestone_id_fkey", "milestone_id", "milestones">,
          BelongsTo<"approvals_decided_by_fkey", "decided_by", "portal_users">,
        ]
      >;
      files: Table<
        FileRow,
        "project_id" | "uploaded_by" | "storage_path" | "name" | "size_bytes",
        [
          BelongsTo<"files_project_id_fkey", "project_id", "projects">,
          BelongsTo<"files_need_id_fkey", "need_id", "needs">,
          BelongsTo<"files_approval_id_fkey", "approval_id", "approvals">,
        ]
      >;
    };
    Views: {
      lead_overview: { Row: LeadOverviewRow; Relationships: [] };
    };
    Functions: { reorder_milestones: { Args: { p_project_id: string; p_ids: string[] }; Returns: undefined } };
    Enums: {
      lead_source: LeadSource;
      audit_status: AuditStatus;
      activity_type: ActivityType;
      deal_status: DealStatus;
      content_status: ContentStatus;
      portal_event_type: PortalEventType;
      project_status: ProjectStatus;
      milestone_status: MilestoneStatus;
      payment_status: PaymentStatus;
      need_status: NeedStatus;
      approval_status: ApprovalStatus;
      file_uploader: FileUploader;
      file_upload_status: FileUploadStatus;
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
