/** The switch for reports and totals: whether PostgreSQL answers them. Nothing is written by it. */
export const REPORTS = /* SQL */ `
INSERT INTO finance.write_switch (flow) VALUES ('reports');
COMMENT ON TABLE finance.write_switch IS 'balances: wallets, coins and gift cards. records: every other financial record a transaction writes. While together is off, PostgreSQL gets them from MongoDB a moment later. reports: writes nothing; while decides is on, totals are read from PostgreSQL';
`;
