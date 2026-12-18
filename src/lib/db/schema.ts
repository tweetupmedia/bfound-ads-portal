// Idempotent schema, applied on first connection. Add new statements at the end.
export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS bf_users (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    is_agency boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_sessions (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES bf_users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bf_workspaces (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    website text,
    intake_id text,
    ingest_token text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_memberships (
    user_id uuid NOT NULL REFERENCES bf_users(id) ON DELETE CASCADE,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'owner',
    PRIMARY KEY (user_id, workspace_id)
  )`,
  `CREATE TABLE IF NOT EXISTS bf_leads (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    name text NOT NULL,
    email text,
    phone text,
    source text NOT NULL DEFAULT 'manual',
    campaign text,
    ad text,
    stage text NOT NULL DEFAULT 'new',
    value numeric,
    message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bf_leads_ws_idx ON bf_leads (workspace_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS bf_lead_activities (
    id uuid PRIMARY KEY,
    lead_id uuid NOT NULL REFERENCES bf_leads(id) ON DELETE CASCADE,
    user_id uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    kind text NOT NULL,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bf_lead_act_idx ON bf_lead_activities (lead_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS bf_brand_kits (
    workspace_id uuid PRIMARY KEY REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_content_items (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    kind text NOT NULL,
    title text NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    input jsonb NOT NULL DEFAULT '{}'::jsonb,
    data jsonb NOT NULL,
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bf_content_ws_idx ON bf_content_items (workspace_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS bf_ad_connections (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    platform text NOT NULL,
    status text NOT NULL DEFAULT 'choose_account',
    token_enc text NOT NULL,
    token_expires_at timestamptz,
    account_id text,
    account_name text,
    currency text,
    page_id text,
    page_name text,
    choices jsonb NOT NULL DEFAULT '{}'::jsonb,
    connected_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, platform)
  )`,
  `CREATE TABLE IF NOT EXISTS bf_launches (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    platform text NOT NULL,
    status text NOT NULL,
    summary jsonb NOT NULL,
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_advisor_reports (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    report jsonb NOT NULL,
    snapshot jsonb NOT NULL,
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_lead_sync_events (
    id uuid PRIMARY KEY,
    workspace_id uuid REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    platform text NOT NULL,
    external_id text NOT NULL,
    status text NOT NULL,
    detail text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (platform, external_id)
  )`,
  `CREATE TABLE IF NOT EXISTS bf_campaign_drafts (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    report_id uuid REFERENCES bf_advisor_reports(id) ON DELETE SET NULL,
    title text NOT NULL,
    data jsonb NOT NULL,
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_implementations (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    source text NOT NULL,
    source_id uuid NOT NULL,
    item_index int NOT NULL,
    suggestion text NOT NULL,
    data jsonb NOT NULL,
    status text NOT NULL DEFAULT 'ready',
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bf_impl_src_idx ON bf_implementations (workspace_id, source, source_id)`,
  // Engagement (2026-12): reply timer, when a fix was done, one-tap Google changes, background jobs.
  `ALTER TABLE bf_leads ADD COLUMN IF NOT EXISTS first_reply_at timestamptz`,
  `ALTER TABLE bf_implementations ADD COLUMN IF NOT EXISTS done_at timestamptz`,
  `ALTER TABLE bf_implementations ADD COLUMN IF NOT EXISTS applied jsonb`,
  `CREATE TABLE IF NOT EXISTS bf_job_runs (
    name text NOT NULL,
    period text NOT NULL,
    status text NOT NULL,
    detail text,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (name, period)
  )`,
  // Competitor ad intelligence (2026-12): who we watch, and each weekly read of their ads.
  `CREATE TABLE IF NOT EXISTS bf_competitors (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    name text NOT NULL,
    website text NOT NULL,
    meta_page_ids text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bf_competitor_reports (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES bf_workspaces(id) ON DELETE CASCADE,
    report jsonb NOT NULL,
    data jsonb NOT NULL,
    created_by uuid REFERENCES bf_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bf_comp_rep_ws_idx ON bf_competitor_reports (workspace_id, created_at DESC)`,
];
