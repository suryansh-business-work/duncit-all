import { gql } from '@/generated/graphql';

/**
 * Venue Smart POS writes for offline sales and kitchen-ticket reprints
 * (venuePos.schema.ts). Each declares `$deviceSession`: the owner leaves it
 * out, and on a paired register Venue Studio's client fills it in.
 */

/** Send the cash sales this register made offline; each answers on its own (applied once per op id). */
export const VsPosSyncOfflineDocument = gql(`
  mutation VsPosSyncOffline($input: SyncVenuePosOfflineSalesInput!, $deviceSession: String) {
    syncVenuePosOfflineSales(input: $input, deviceSession: $deviceSession) {
      client_op_id
      local_no
      status
      message
    }
  }
`);

/** A kitchen ticket again, for a printer that jammed. Nothing new goes to the kitchen. */
export const VsPosReprintKotDocument = gql(`
  mutation VsPosReprintKot($kot_id: ID!, $deviceSession: String) {
    reprintVenuePosKot(kot_id: $kot_id, deviceSession: $deviceSession) {
      id
      kot_no
      order_no
      order_type
      table_label
      station
      note
      lines {
        line_id
        name
        size
        modifiers
        note
        qty
      }
    }
  }
`);
