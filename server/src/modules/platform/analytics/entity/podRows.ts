import { Types } from 'mongoose';
import { reportRows } from '@services/financeDb/financeDb.reports';

/** `reportRows` for rows of one pod each: PostgreSQL names the pod in text, the pages expect its id as MongoDB has it. */
export async function podRows<Row extends { _id: Types.ObjectId }>(
  collection: string,
  sql: string,
  values: readonly unknown[],
  inMongo: () => Promise<Row[]>
): Promise<Row[]> {
  const rows = await reportRows<Row>([collection], sql, values, inMongo);
  return rows.map((row) => ({ ...row, _id: new Types.ObjectId(row._id) }));
}
