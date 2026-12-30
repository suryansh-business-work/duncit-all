/** The same switch for every other financial record a transaction writes: payments, refunds, releases, withdrawals, orders. */
export const RECORDS_TOGETHER = /* SQL */ `
INSERT INTO finance.write_switch (flow) VALUES ('records');
COMMENT ON TABLE finance.write_switch IS 'balances: wallets, coins and gift cards. records: every other financial record a transaction writes. While together is off, PostgreSQL gets them from MongoDB a moment later';
`;
