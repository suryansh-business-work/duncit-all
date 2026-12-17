import { z } from 'zod';

import {
  VenuePosOfflineSaleStatus,
  VenuePosOrderType,
  VenuePosPaymentMethod,
  type SyncVenuePosOfflineSalesInput,
  type VsPosMenuQuery,
  type VsPosSyncOfflineMutation,
} from '@/generated/graphql/graphql';

/**
 * A register's offline sales, as this phone keeps them (offlineStore saves the
 * box to a file per venue). Offline means cash only: a card or UPI payment
 * cannot be confirmed without the network. Each sale keeps the client op id it
 * was made with, so every retry of the sync sends the same id and the server
 * applies it once. Plain data, read back through `parseBox`.
 */

export type PosMenu = VsPosMenuQuery['venuePosMenu'];

/** The server takes at most this many sales in one sync (POS_LIMITS.offlineBatch). */
export const OFFLINE_BATCH = 50;

/** What was picked (VenuePosLineInput); the server prices it from its menu. */
const lineSchema = z.object({
  dish_id: z.union([z.string(), z.number()]),
  size: z.string().nullish(),
  modifiers: z.array(z.object({ group: z.string(), option: z.string() })).nullish(),
  note: z.string().nullish(),
  qty: z.number().int().min(1),
});

const saleSchema = z.object({
  register_id: z.string(),
  client_op_id: z.string(),
  local_no: z.string(),
  type: z.enum(VenuePosOrderType),
  lines: z.array(lineSchema).min(1),
  amount_paise: z.number().int().min(0),
  tendered_paise: z.number().int().min(0),
  created_at: z.string(),
});

const isMenu = (value: unknown): value is PosMenu =>
  typeof value === 'object' &&
  value !== null &&
  'dishes' in value &&
  Array.isArray(value.dishes) &&
  'currency_symbol' in value &&
  typeof value.currency_symbol === 'string';

const boxSchema = z.object({
  till: z
    .object({ register_id: z.string(), register_name: z.string(), menu: z.custom<PosMenu>(isMenu) })
    .nullable(),
  seq: z.number().int().min(0),
  sales: z.array(saleSchema),
  refused: z.array(z.object({ local_no: z.string(), message: z.string() })),
});

export type OfflineSale = z.infer<typeof saleSchema>;
export type OfflineTill = NonNullable<OfflineBox['till']>;
export type OfflineBox = z.infer<typeof boxSchema>;
/** A sale as it is rung up, before it gets its local number. */
export type NewOfflineSale = Omit<OfflineSale, 'local_no'>;
type SyncResult = VsPosSyncOfflineMutation['syncVenuePosOfflineSales'][number];

export const emptyBox = (): OfflineBox => ({ till: null, seq: 0, sales: [], refused: [] });

/** A saved box read back, or an empty one when it is not a box (never trusted blindly). */
export function parseBox(value: unknown): OfflineBox {
  const parsed = boxSchema.safeParse(value);
  return parsed.success ? parsed.data : emptyBox();
}

/** The register's own number for the n-th offline sale on this phone: L01, L02 … L100. */
export const localNo = (seq: number) => `L${String(seq).padStart(2, '0')}`;

/** Queues a sale under the next local number, which it answers too. The same op id again is queued once. */
export function addSale(
  box: OfflineBox,
  sale: NewOfflineSale,
): { box: OfflineBox; localNo: string } {
  const queued = box.sales.find((item) => item.client_op_id === sale.client_op_id);
  if (queued) return { box, localNo: queued.local_no };
  const seq = box.seq + 1;
  const local = localNo(seq);
  return {
    box: { ...box, seq, sales: [...box.sales, { ...sale, local_no: local }] },
    localNo: local,
  };
}

/** Remembers the open till and its menu, so a sale can be rung up offline. */
export const keepTill = (box: OfflineBox, till: OfflineTill): OfflineBox => ({ ...box, till });

/** Forgets the till once its shift closed here; its unsent sales stay queued. */
export const forgetTill = (box: OfflineBox, registerId: string): OfflineBox =>
  box.till?.register_id === registerId ? { ...box, till: null } : box;

/** The next sales to send: the oldest register's, up to a batch, oldest first. */
export function nextBatch(box: OfflineBox): SyncVenuePosOfflineSalesInput | null {
  const [first] = box.sales;
  if (!first) return null;
  const sales = box.sales
    .filter((sale) => sale.register_id === first.register_id)
    .slice(0, OFFLINE_BATCH)
    .map((sale) => ({
      client_op_id: sale.client_op_id,
      local_no: sale.local_no,
      type: sale.type,
      lines: sale.lines,
      payment_method: VenuePosPaymentMethod.Cash,
      amount_paise: sale.amount_paise,
      tendered_paise: sale.tendered_paise,
      created_at: sale.created_at,
    }));
  return { register_id: first.register_id, sales };
}

/** Takes the answered sales off the queue; a refused one is kept with the server's reason to show. */
export function settleSales(box: OfflineBox, results: readonly SyncResult[]): OfflineBox {
  const answered = new Set(results.map((result) => result.client_op_id));
  const refused = results
    .filter((result) => result.status === VenuePosOfflineSaleStatus.Refused)
    .map((result) => ({ local_no: result.local_no, message: result.message }));
  return {
    ...box,
    sales: box.sales.filter((sale) => !answered.has(sale.client_op_id)),
    refused: [...box.refused, ...refused],
  };
}

/** The refused sales were seen. */
export const dismissRefused = (box: OfflineBox): OfflineBox => ({ ...box, refused: [] });

/** Sales still waiting for the server: all of them, or one register's. */
export const pendingSales = (box: OfflineBox, registerId?: string) =>
  registerId
    ? box.sales.filter((sale) => sale.register_id === registerId).length
    : box.sales.length;
