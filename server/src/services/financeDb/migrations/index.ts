import { PAYMENT_LOGS } from './0001-payment-logs';

export interface FinanceDbMigration {
  name: string;
  sql: string;
}

/** In the order they run. Never edit one that has reached a server: add the next one. */
export const FINANCE_DB_MIGRATIONS: readonly FinanceDbMigration[] = [{ name: '0001-payment-logs', sql: PAYMENT_LOGS }];
