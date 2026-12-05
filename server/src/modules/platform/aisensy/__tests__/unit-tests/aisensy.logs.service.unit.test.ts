/**
 * The parts of the log service that need no database: how a filter becomes a
 * query, how a page is bounded, and that a write while the database is down is
 * dropped with a diagnostic instead of piling up or throwing. Writing and
 * reading real rows is aisensy.logs.int.test.ts.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), error: jest.fn() } } }));

import { logs } from '@observability/log';
import { AisensyApiLogModel, AisensyWebhookLogModel } from '../../aisensy.logs.model';
import {
  apiLogQuery,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  pageOf,
  recordApiCall,
  recordWebhook,
  webhookLogQuery,
} from '../../aisensy.logs.service';

describe('pageOf', () => {
  it('defaults to the first page of the default size', () => {
    expect(pageOf({})).toEqual({ page: 1, page_size: DEFAULT_PAGE_SIZE });
    expect(pageOf({ page: null, page_size: null })).toEqual({ page: 1, page_size: DEFAULT_PAGE_SIZE });
  });

  it('keeps a real page and size, capping the size', () => {
    expect(pageOf({ page: 3, page_size: 10 })).toEqual({ page: 3, page_size: 10 });
    expect(pageOf({ page: 1, page_size: 500 })).toEqual({ page: 1, page_size: MAX_PAGE_SIZE });
  });

  it.each([0, -2, 1.5])('falls back to the defaults from a page and size of %s', (bad) => {
    expect(pageOf({ page: bad, page_size: bad })).toEqual({ page: 1, page_size: DEFAULT_PAGE_SIZE });
  });
});

describe('apiLogQuery', () => {
  it('is everything when nothing is asked', () => {
    expect(apiLogQuery()).toEqual({});
    expect(apiLogQuery({ from: '', to: 'not a date', operation: '  ', ok: null, search: ' ' })).toEqual({});
  });

  it('combines the window, operation, outcome and an exact id search', () => {
    expect(
      apiLogQuery({ from: '2026-12-01T00:00:00.000Z', to: '2026-12-05T23:59:59.000Z', operation: ' campaign.send ', ok: false, search: ' mid-1 ' })
    ).toEqual({
      at: { $gte: new Date('2026-12-01T00:00:00.000Z'), $lte: new Date('2026-12-05T23:59:59.000Z') },
      operation: 'campaign.send',
      ok: false,
      $or: [{ message_id: 'mid-1' }, { campaign_id: 'mid-1' }, { campaign_name: 'mid-1' }, { template_id: 'mid-1' }, { template_name: 'mid-1' }],
    });
  });

  it('takes a window open at either end', () => {
    expect(apiLogQuery({ from: '2026-12-01' })).toEqual({ at: { $gte: new Date('2026-12-01') } });
    expect(apiLogQuery({ to: '2026-12-01' })).toEqual({ at: { $lte: new Date('2026-12-01') } });
    expect(apiLogQuery({ ok: true })).toEqual({ ok: true });
  });
});

describe('webhookLogQuery', () => {
  it('is everything when nothing is asked', () => {
    expect(webhookLogQuery()).toEqual({});
    expect(webhookLogQuery({ event: ' ', result: null })).toEqual({});
  });

  it('combines the window, event, result and an exact id search', () => {
    expect(webhookLogQuery({ from: '2026-12-01', event: 'receipt.read', result: 'REJECTED', search: 'm1' })).toEqual({
      at: { $gte: new Date('2026-12-01') },
      event: 'receipt.read',
      result: 'REJECTED',
      $or: [{ message_id: 'm1' }, { campaign_id: 'm1' }, { wamid: 'm1' }],
    });
  });

  it('narrows to what processing did with an accepted post', () => {
    expect(webhookLogQuery({ result: 'ACCEPTED', processing_status: 'UNMATCHED' })).toEqual({ result: 'ACCEPTED', processing_status: 'UNMATCHED' });
    expect(webhookLogQuery({ processing_status: null })).toEqual({});
  });
});

describe('writing while the database is not connected', () => {
  it('drops the row with a diagnostic and never touches the model', async () => {
    const apiCreate = jest.spyOn(AisensyApiLogModel, 'create');
    const webhookCreate = jest.spyOn(AisensyWebhookLogModel, 'create');

    await expect(recordApiCall({ operation: 'campaign.send', method: 'POST', url: 'https://x/y', duration_ms: 3, ok: true })).resolves.toBeNull();
    await expect(recordWebhook({ event: 'message', result: 'ACCEPTED' })).resolves.toBeNull();

    expect(apiCreate).not.toHaveBeenCalled();
    expect(webhookCreate).not.toHaveBeenCalled();
    expect(logs.server.debug).toHaveBeenCalledWith('aisensy', 'apiLog', { msg: 'AiSensy log not stored: the database is not connected' });
    expect(logs.server.debug).toHaveBeenCalledWith('aisensy', 'webhookLog', { msg: 'AiSensy log not stored: the database is not connected' });
  });

  it('returns before the write is attempted, so the caller is never held up', () => {
    let settled = false;
    recordApiCall({ operation: 'campaign.send', method: 'POST', url: 'https://x/y', duration_ms: 1, ok: true }).then(() => {
      settled = true;
    });
    expect(settled).toBe(false);
    expect(logs.server.debug).not.toHaveBeenCalled();
  });
});
