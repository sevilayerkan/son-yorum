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
  {
    id: '003_analytics',
    sql: `
      -- Independent of rooms. Room deletion does not cascade here, and nothing is backfilled.
      CREATE TABLE analytics_rooms (
        room_id uuid PRIMARY KEY,
        mode text NOT NULL CHECK (mode IN ('multiplayer', 'single')),
        created_at timestamptz NOT NULL,
        peak_seated_humans integer NOT NULL CHECK (peak_seated_humans >= 0),
        seated_humans integer NOT NULL CHECK (seated_humans >= 0),
        reached_two_humans_at timestamptz,
        first_game_started_at timestamptz,
        first_game_completed_at timestamptz,
        first_rematch_started_at timestamptz,
        closed_at timestamptz,
        games_started integer NOT NULL DEFAULT 0 CHECK (games_started >= 0),
        games_completed integer NOT NULL DEFAULT 0 CHECK (games_completed >= 0),
        games_abandoned integer NOT NULL DEFAULT 0 CHECK (games_abandoned >= 0),
        lobby_wait_ms bigint,
        solo_bot_count integer,
        solo_difficulty text,
        solo_speed text,
        turn_timer_ms integer,
        reaction_timer_ms integer,
        evaluation_timer_ms integer,
        updated_at timestamptz NOT NULL,
        CHECK (solo_difficulty IS NULL OR solo_difficulty IN ('easy', 'normal', 'hard')),
        CHECK (solo_speed IS NULL OR solo_speed IN ('fast', 'normal', 'slow'))
      );
      CREATE INDEX analytics_rooms_created_idx ON analytics_rooms (mode, created_at);
      CREATE INDEX analytics_rooms_closed_idx ON analytics_rooms (closed_at) WHERE closed_at IS NOT NULL;

      CREATE TABLE analytics_games (
        game_id uuid PRIMARY KEY,
        room_id uuid NOT NULL REFERENCES analytics_rooms (room_id) ON DELETE CASCADE,
        ordinal integer NOT NULL CHECK (ordinal >= 1),
        mode text NOT NULL CHECK (mode IN ('multiplayer', 'single')),
        started_at timestamptz NOT NULL,
        ended_at timestamptz,
        outcome text CHECK (outcome IS NULL OR outcome IN ('completed', 'abandoned')),
        human_count integer NOT NULL CHECK (human_count >= 0),
        bot_count integer NOT NULL CHECK (bot_count >= 0),
        starting_players integer NOT NULL CHECK (starting_players >= 0),
        peak_players integer NOT NULL CHECK (peak_players >= 0),
        current_players integer NOT NULL CHECK (current_players >= 0),
        round_count integer NOT NULL DEFAULT 0 CHECK (round_count >= 0),
        first_finish_at timestamptz,
        duration_ms bigint,
        tweets_presented integer NOT NULL DEFAULT 0,
        tweets_replaced integer NOT NULL DEFAULT 0,
        attack_chains integer NOT NULL DEFAULT 0,
        attack_length_sum integer NOT NULL DEFAULT 0,
        attack_penalty_sum integer NOT NULL DEFAULT 0,
        attack_accepted integer NOT NULL DEFAULT 0,
        attack_shielded integer NOT NULL DEFAULT 0,
        open_attack_cards integer NOT NULL DEFAULT 0,
        son_opportunities_human integer NOT NULL DEFAULT 0,
        son_opportunities_bot integer NOT NULL DEFAULT 0,
        son_calls_human integer NOT NULL DEFAULT 0,
        son_calls_bot integer NOT NULL DEFAULT 0,
        son_missed_human integer NOT NULL DEFAULT 0,
        son_missed_bot integer NOT NULL DEFAULT 0,
        son_penalties_human integer NOT NULL DEFAULT 0,
        son_penalties_bot integer NOT NULL DEFAULT 0,
        evaluated_human integer NOT NULL DEFAULT 0,
        evaluated_bot integer NOT NULL DEFAULT 0,
        catalog_human integer NOT NULL DEFAULT 0,
        catalog_bot integer NOT NULL DEFAULT 0,
        custom_human integer NOT NULL DEFAULT 0,
        custom_bot integer NOT NULL DEFAULT 0,
        flood_human integer NOT NULL DEFAULT 0,
        flood_bot integer NOT NULL DEFAULT 0,
        keyboard_human integer NOT NULL DEFAULT 0,
        keyboard_bot integer NOT NULL DEFAULT 0,
        turn_timer_ms integer,
        reaction_timer_ms integer,
        evaluation_timer_ms integer,
        solo_bot_count integer,
        solo_difficulty text,
        solo_speed text,
        CHECK (solo_difficulty IS NULL OR solo_difficulty IN ('easy', 'normal', 'hard')),
        CHECK (solo_speed IS NULL OR solo_speed IN ('fast', 'normal', 'slow')),
        UNIQUE (room_id, ordinal)
      );
      CREATE INDEX analytics_games_started_idx ON analytics_games (mode, started_at);
      CREATE UNIQUE INDEX analytics_games_one_open_idx
        ON analytics_games (room_id) WHERE outcome IS NULL;

      CREATE TABLE analytics_special_stats (
        game_id uuid NOT NULL REFERENCES analytics_games (game_id) ON DELETE CASCADE,
        effect_id text NOT NULL CHECK (effect_id IN (
          'attack_two', 'attack_four', 'shield', 'block', 'edit', 'dm', 'trend',
          'keyboard', 'pin', 'shadow', 'retweet', 'unfollow', 'hacked', 'note',
          'verified', 'reverse', 'flood'
        )),
        actor_kind text NOT NULL CHECK (actor_kind IN ('human', 'bot')),
        raw_plays integer NOT NULL DEFAULT 0,
        effective_plays integer NOT NULL DEFAULT 0,
        dealt integer NOT NULL DEFAULT 0,
        drawn integer NOT NULL DEFAULT 0,
        PRIMARY KEY (game_id, effect_id, actor_kind)
      );

      CREATE TABLE analytics_comment_wins (
        game_id uuid NOT NULL REFERENCES analytics_games (game_id) ON DELETE CASCADE,
        content_id text NOT NULL,
        custom boolean NOT NULL,
        flood boolean NOT NULL,
        actor_kind text NOT NULL CHECK (actor_kind IN ('human', 'bot')),
        wins integer NOT NULL CHECK (wins > 0),
        PRIMARY KEY (game_id, content_id, custom, flood, actor_kind),
        CHECK (
          (custom = true AND content_id = '' AND flood = false)
          OR (custom = false AND content_id ~ '^[A-Za-z0-9_-]{1,64}$')
        )
      );

      CREATE TABLE analytics_tweet_stats (
        game_id uuid NOT NULL REFERENCES analytics_games (game_id) ON DELETE CASCADE,
        content_id text NOT NULL CHECK (content_id ~ '^[A-Za-z0-9_-]{1,64}$'),
        presentations integer NOT NULL CHECK (presentations > 0),
        PRIMARY KEY (game_id, content_id)
      );
    `,
  },
];
