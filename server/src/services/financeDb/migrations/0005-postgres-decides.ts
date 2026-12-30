/** Whether PostgreSQL has the last word on a movement of money that is written in both databases. */
export const POSTGRES_DECIDES = /* SQL */ `
ALTER TABLE finance.write_switch
  ADD COLUMN decides boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT decides_only_together CHECK (together OR NOT decides);
COMMENT ON COLUMN finance.write_switch.decides IS 'on: a movement PostgreSQL refuses does not happen, and balances are read from PostgreSQL. Off: MongoDB decides alone';
`;
