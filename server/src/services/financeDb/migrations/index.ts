import { PAYMENT_LOGS } from './0001-payment-logs';
import { ALL_MONEY } from './0002-all-money';
import { SHADOW_READS } from './0003-shadow-reads';
import { WRITE_TOGETHER } from './0004-write-together';
import { POSTGRES_DECIDES } from './0005-postgres-decides';
import { RECORDS_TOGETHER } from './0006-records-together';
import { MONEY_RULES } from './0007-money-rules';
import { REPORTS } from './0008-reports';
import { POSTGRES_OWNS } from './0009-postgres-owns';
import { RELEASE_TAX } from './0010-release-tax';
import { RELEASE_COMMISSION_GST } from './0011-release-commission-gst';

export interface FinanceDbMigration {
  name: string;
  sql: string;
}

/** In the order they run. Never edit one that has reached a server: add the next one. */
export const FINANCE_DB_MIGRATIONS: readonly FinanceDbMigration[] = [
  { name: '0001-payment-logs', sql: PAYMENT_LOGS },
  { name: '0002-all-money', sql: ALL_MONEY },
  { name: '0003-shadow-reads', sql: SHADOW_READS },
  { name: '0004-write-together', sql: WRITE_TOGETHER },
  { name: '0005-postgres-decides', sql: POSTGRES_DECIDES },
  { name: '0006-records-together', sql: RECORDS_TOGETHER },
  { name: '0007-money-rules', sql: MONEY_RULES },
  { name: '0008-reports', sql: REPORTS },
  { name: '0009-postgres-owns', sql: POSTGRES_OWNS },
  { name: '0010-release-tax', sql: RELEASE_TAX },
  { name: '0011-release-commission-gst', sql: RELEASE_COMMISSION_GST },
];
