import { describe, expect, it } from 'vitest';
import {
  ORDER_ITEM_ISSUE_KEYS,
  ORDER_ITEM_ISSUE_TYPES,
  canReportItemIssue,
  openItemTicket,
  toOrderItemTicketInput,
} from '../src/order-item-issue';

const line = { product_id: 'p1', variant_id: 'v1', name: 'Bowl', variant_label: 'L' };
const ticket = (status: string, product_id = 'p1', variant_id = 'v1') => ({
  id: `${status}-${product_id}-${variant_id}`,
  ticket_no: 'ST-1',
  status,
  order_item: { product_id, variant_id },
});

describe('order item issue rules', () => {
  it('has a bundle key for every issue type', () => {
    expect(Object.keys(ORDER_ITEM_ISSUE_KEYS)).toEqual([...ORDER_ITEM_ISSUE_TYPES]);
  });

  it('allows a report on any order except a cancelled one', () => {
    expect(canReportItemIssue({ fulfilment_status: 'DELIVERED', cancelled_at: null })).toBe(true);
    expect(canReportItemIssue({ fulfilment_status: 'SHIPPED' })).toBe(true);
    expect(canReportItemIssue({ fulfilment_status: 'CANCELLED' })).toBe(false);
    expect(canReportItemIssue({ fulfilment_status: 'DELIVERED', cancelled_at: '2026-06-01' })).toBe(false);
  });

  it.each(['OPEN', 'PENDING'])('finds the %s ticket of the line', (status) => {
    expect(openItemTicket([ticket(status)], line)?.id).toBe(`${status}-p1-v1`);
  });

  it('ignores settled tickets, other lines and tickets about no item', () => {
    const others = [
      ticket('RESOLVED'),
      ticket('CLOSED'),
      ticket('OPEN', 'p2'),
      ticket('OPEN', 'p1', 'v2'),
      { id: 'x', ticket_no: 'ST-2', status: 'OPEN', order_item: null },
    ];
    expect(openItemTicket(others, line)).toBeNull();
  });

  it('matches a product without variants by an empty variant id', () => {
    const plain = { product_id: 'p1', variant_id: '' };
    expect(openItemTicket([ticket('OPEN', 'p1', '')], plain)?.id).toBe('OPEN-p1-');
  });

  it('builds the mutation input with the words trimmed', () => {
    const values = { issue_type: 'DAMAGED', description: '  Cracked on arrival  ', photos: ['https://img/1.jpg'] };
    expect(toOrderItemTicketInput('o1', { ...line, variant_id: '' }, values)).toEqual({
      order_id: 'o1',
      product_id: 'p1',
      variant_id: '',
      issue_type: 'DAMAGED',
      description: 'Cracked on arrival',
      photos: ['https://img/1.jpg'],
    });
    expect(toOrderItemTicketInput('o1', line, values).variant_id).toBe('v1');
  });
});
