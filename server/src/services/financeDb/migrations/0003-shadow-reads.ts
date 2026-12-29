/** How the answers of PostgreSQL compare with the answers the apps really got from MongoDB. */
export const SHADOW_READS = /* SQL */ `
CREATE TABLE finance.shadow_read (
  query text PRIMARY KEY,
  compared bigint NOT NULL DEFAULT 0,
  differed bigint NOT NULL DEFAULT 0,
  first_compared_at timestamptz NOT NULL DEFAULT now(),
  last_compared_at timestamptz NOT NULL DEFAULT now(),
  last_differed_at timestamptz,
  last_sweep_at timestamptz
);
COMMENT ON TABLE finance.shadow_read IS 'Each money question of the apps, asked of both databases: how often it was compared and how often the answers differed';

CREATE TABLE finance.shadow_difference (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  query text NOT NULL,
  user_id finance.record_id,
  fields text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE finance.shadow_difference IS 'An answer that still differed a few seconds later, and which fields of which records did';
CREATE INDEX shadow_difference_at ON finance.shadow_difference (at DESC);
`;
