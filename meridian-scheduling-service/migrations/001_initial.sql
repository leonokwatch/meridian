-- QA-only schema. Stores opaque scheduling metadata; never patient names, contacts, or clinical data.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS scheduling_operations (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key_hash bytea NOT NULL UNIQUE,
  payload_hash bytea NOT NULL,
  operation text NOT NULL CHECK (operation IN ('BOOK', 'RESCHEDULE', 'CANCEL')),
  state text NOT NULL CHECK (state IN (
    'RECEIVED', 'RESERVED', 'CALENDAR_WRITE_PENDING', 'RECONCILIATION_REQUIRED',
    'CONFIRMED', 'FAILED', 'RESCHEDULE_PENDING', 'CANCELLATION_PENDING', 'CANCELLED'
  )),
  appointment_id uuid,
  specialist_id text,
  service_code text,
  start_at timestamptz,
  end_at timestamptz,
  timezone text,
  consent_policy_version text NOT NULL,
  consent_captured_at timestamptz NOT NULL,
  consent_channel text NOT NULL CHECK (consent_channel = 'agentplace'),
  patient_message_allowed boolean NOT NULL DEFAULT false,
  result_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (octet_length(idempotency_key_hash) = 32),
  CHECK (octet_length(payload_hash) = 32),
  CHECK (end_at IS NULL OR start_at IS NULL OR end_at > start_at),
  CHECK (NOT patient_message_allowed OR state IN ('CONFIRMED', 'CANCELLED'))
);

-- This is the unified ledger for service-created and imported Meridian events.
-- The generated interval enforces the owner's after-only buffer: [start, end + 10 minutes).
-- Convert through UTC before adding the interval so the stored expression is immutable
-- and independent of the database session timezone.
CREATE TABLE IF NOT EXISTS reservations (
  reservation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL,
  operation_id uuid REFERENCES scheduling_operations(request_id),
  specialist_id text NOT NULL,
  service_code text NOT NULL,
  calendar_id text NOT NULL,
  calendar_event_id text,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  guarded_interval tstzrange GENERATED ALWAYS AS (
    tstzrange(
      start_at,
      (end_at AT TIME ZONE 'UTC' + interval '10 minutes') AT TIME ZONE 'UTC',
      '[)'
    )
  ) STORED,
  status text NOT NULL CHECK (status IN (
    'HELD', 'CALENDAR_WRITE_PENDING', 'RECONCILIATION_REQUIRED', 'CONFIRMED',
    'RESCHEDULE_PENDING', 'CANCELLATION_PENDING', 'CANCELLED', 'RELEASED', 'FAILED', 'SUPERSEDED'
  )),
  source text NOT NULL CHECK (source IN ('SERVICE', 'CALENDAR_IMPORT')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at = start_at + interval '30 minutes')
);

-- A single constraint prevents cross-row overlap across all active reservations.
-- appointment_id <> permits a reschedule to retain both old and new intervals, even if they overlap,
-- while still blocking every different appointment from claiming either interval.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reservations_no_overlapping_buffered_intervals'
  ) THEN
    ALTER TABLE reservations
      ADD CONSTRAINT reservations_no_overlapping_buffered_intervals
      EXCLUDE USING gist (
        specialist_id WITH =,
        guarded_interval WITH &&,
        appointment_id WITH <>
      )
      WHERE (status IN (
        'HELD', 'CALENDAR_WRITE_PENDING', 'RECONCILIATION_REQUIRED', 'CONFIRMED',
        'RESCHEDULE_PENDING', 'CANCELLATION_PENDING'
      ));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS reservations_calendar_event_unique
  ON reservations (calendar_id, calendar_event_id)
  WHERE calendar_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS reservations_specialist_start_idx
  ON reservations (specialist_id, start_at)
  WHERE status IN (
    'HELD', 'CALENDAR_WRITE_PENDING', 'RECONCILIATION_REQUIRED', 'CONFIRMED',
    'RESCHEDULE_PENDING', 'CANCELLATION_PENDING'
  );

-- Durable outbox for the Recovery Worker. Payloads stay in the PII-free operation/ledger rows.
CREATE TABLE IF NOT EXISTS scheduling_outbox (
  outbox_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES scheduling_operations(request_id),
  step_key text NOT NULL,
  state text NOT NULL CHECK (state IN ('PENDING', 'LEASED', 'RETRY', 'DONE', 'ESCALATED')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_owner text,
  lease_until timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, step_key)
);

CREATE INDEX IF NOT EXISTS scheduling_outbox_due_idx
  ON scheduling_outbox (available_at, created_at)
  WHERE state IN ('PENDING', 'RETRY', 'LEASED');

-- An import is considered complete only when a full scoped run has no unresolved events.
-- No code in this deployment scaffold can mark an import complete.
CREATE TABLE IF NOT EXISTS calendar_import_runs (
  run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL CHECK (status IN ('RUNNING', 'COMPLETE', 'FAILED')),
  scope_hash bytea NOT NULL CHECK (octet_length(scope_hash) = 32),
  imported_event_count integer NOT NULL DEFAULT 0 CHECK (imported_event_count >= 0),
  unresolved_event_count integer NOT NULL DEFAULT 0 CHECK (unresolved_event_count >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK ((status <> 'COMPLETE') OR (completed_at IS NOT NULL AND unresolved_event_count = 0))
);
