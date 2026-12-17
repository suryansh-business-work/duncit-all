import {
  VenuePosOfflineSaleStatus,
  VenuePosOrderType,
  VenuePosPaymentMethod,
} from '@/generated/graphql/graphql';

import { MENU } from '../../__fixtures__/pos';
import {
  addSale,
  dismissRefused,
  emptyBox,
  forgetTill,
  keepTill,
  localNo,
  nextBatch,
  OFFLINE_BATCH,
  parseBox,
  pendingSales,
  settleSales,
  type NewOfflineSale,
  type OfflineBox,
} from '../offlineBox';

const sale = (opId: string, registerId = 'reg1'): NewOfflineSale => ({
  register_id: registerId,
  client_op_id: opId,
  type: VenuePosOrderType.Takeaway,
  lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 2 }],
  amount_paise: 12_600,
  tendered_paise: 20_000,
  created_at: '2026-12-17T10:00:00.000Z',
});

const withSales = (...sales: NewOfflineSale[]): OfflineBox =>
  sales.reduce((box, next) => addSale(box, next).box, emptyBox());

const TILL = { register_id: 'reg1', register_name: 'Front counter', menu: MENU.venuePosMenu };

describe('offline box', () => {
  it('numbers sales L01, L02 … and keeps counting past 99', () => {
    expect(localNo(1)).toBe('L01');
    expect(localNo(12)).toBe('L12');
    expect(localNo(100)).toBe('L100');
  });

  it('queues a sale under the next local number, and the same op id only once', () => {
    const first = addSale(emptyBox(), sale('op-1'));
    expect(first.localNo).toBe('L01');
    expect(first.box.seq).toBe(1);
    const second = addSale(first.box, sale('op-2'));
    expect(second.localNo).toBe('L02');
    const again = addSale(second.box, sale('op-1'));
    expect(again).toEqual({ box: second.box, localNo: 'L01' });
    expect(again.box.sales.map((item) => item.local_no)).toEqual(['L01', 'L02']);
  });

  it('keeps the open till with its menu, and forgets it only for its own register', () => {
    const kept = keepTill(emptyBox(), TILL);
    expect(kept.till).toEqual(TILL);
    expect(forgetTill(kept, 'reg2')).toBe(kept);
    expect(forgetTill(kept, 'reg1').till).toBeNull();
    expect(forgetTill(emptyBox(), 'reg1').till).toBeNull();
  });

  it('sends the oldest register’s sales first, cash only, without the register on each sale', () => {
    const box = withSales(sale('op-1'), sale('op-2', 'reg2'), sale('op-3'));
    expect(nextBatch(box)).toEqual({
      register_id: 'reg1',
      sales: [
        {
          client_op_id: 'op-1',
          local_no: 'L01',
          type: VenuePosOrderType.Takeaway,
          lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 2 }],
          payment_method: VenuePosPaymentMethod.Cash,
          amount_paise: 12_600,
          tendered_paise: 20_000,
          created_at: '2026-12-17T10:00:00.000Z',
        },
        expect.objectContaining({ client_op_id: 'op-3', local_no: 'L03' }),
      ],
    });
    expect(nextBatch(emptyBox())).toBeNull();
  });

  it('sends at most the server’s batch at a time', () => {
    const many = Array.from({ length: OFFLINE_BATCH + 3 }, (_, at) => sale(`op-${at}`));
    expect(nextBatch(withSales(...many))?.sales).toHaveLength(OFFLINE_BATCH);
  });

  it('takes answered sales off the queue and keeps the refused ones with the reason', () => {
    const box = withSales(sale('op-1'), sale('op-2'), sale('op-3'));
    const settled = settleSales(box, [
      {
        client_op_id: 'op-1',
        local_no: 'L01',
        status: VenuePosOfflineSaleStatus.Created,
        message: '',
      },
      {
        client_op_id: 'op-2',
        local_no: 'L02',
        status: VenuePosOfflineSaleStatus.Duplicate,
        message: '',
      },
      {
        client_op_id: 'op-3',
        local_no: 'L03',
        status: VenuePosOfflineSaleStatus.Refused,
        message: 'A sale has at least one item',
      },
    ]);
    expect(settled.sales).toEqual([]);
    expect(settled.refused).toEqual([{ local_no: 'L03', message: 'A sale has at least one item' }]);
    expect(dismissRefused(settled).refused).toEqual([]);
  });

  it('counts what still waits, for the phone or one register', () => {
    const box = withSales(sale('op-1'), sale('op-2', 'reg2'), sale('op-3'));
    expect(pendingSales(box)).toBe(3);
    expect(pendingSales(box, 'reg1')).toBe(2);
    expect(pendingSales(box, 'reg9')).toBe(0);
  });

  it('reads a saved box back, and starts empty from anything that is not one', () => {
    const saved = keepTill(withSales(sale('op-1')), TILL);
    expect(parseBox(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(parseBox(null)).toEqual(emptyBox());
    expect(parseBox({ ...saved, seq: -1 })).toEqual(emptyBox());
    expect(parseBox({ ...saved, till: { ...TILL, menu: { dishes: 'none' } } })).toEqual(emptyBox());
    expect(parseBox({ ...saved, till: { ...TILL, menu: null } })).toEqual(emptyBox());
  });
});
