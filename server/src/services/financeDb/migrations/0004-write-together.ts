/** Whether a movement of money is written in PostgreSQL in the same moment as in MongoDB. */
export const WRITE_TOGETHER = /* SQL */ `
CREATE TABLE finance.write_switch (
  flow text PRIMARY KEY,
  together boolean NOT NULL DEFAULT false,
  changed_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE finance.write_switch IS 'balances: whether wallets, coins and gift cards are written in both databases in one go. When it is off, PostgreSQL gets them from MongoDB a moment later';
INSERT INTO finance.write_switch (flow) VALUES ('balances');
`;
