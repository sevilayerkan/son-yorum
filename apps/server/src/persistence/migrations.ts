export interface Migration {
  id: string;
  sql: string;
}

/** Applied in order, once each. Never edit a migration that has shipped; add a new one. */
export const MIGRATIONS: Migration[] = [
  {
    id: '001_init',
    sql: `
      CREATE TABLE rooms (
        id uuid PRIMARY KEY,
        code text NOT NULL UNIQUE,
        version integer NOT NULL CHECK (version >= 0),
        snapshot jsonb NOT NULL,
        empty_since timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX rooms_empty_since_idx ON rooms (empty_since) WHERE empty_since IS NOT NULL;

      CREATE TABLE room_events (
        id bigserial PRIMARY KEY,
        room_id uuid NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
        version integer NOT NULL,
        type text NOT NULL,
        payload jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX room_events_room_idx ON room_events (room_id, id);

      CREATE TABLE command_receipts (
        room_id uuid NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
        command_id text NOT NULL,
        result jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (room_id, command_id)
      );
    `,
  },
  {
    id: '002_feedback',
    sql: `
      CREATE TABLE feedback (
        id uuid PRIMARY KEY,
        category text NOT NULL CHECK (category IN ('bug', 'card', 'feature', 'content', 'other')),
        email text,
        message text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
];
