const settle = jest.fn();
const secrets = jest.fn();
const applyValidation = jest.fn();
const announcePayoutReversed = jest.fn();

// Slack hooks: the webhook must only announce a reversal of money already PAID.
jest.mock("@modules/finance/finance/finance.slack", () => ({
  announcePayoutReversed: (...a: unknown[]) => announcePayoutReversed(...a),
  announceTransferFailed: jest.fn(),
  announceWithdrawalFailed: jest.fn(),
}));

jest.mock('@modules/access/verification/verification.bank', () => ({
  applyValidation: (...a: unknown[]) => applyValidation(...a),
}));

const applyRecordValidation = jest.fn();

// A partner record's check is answered by the bank-check service; every other answer falls through to the member's.
jest.mock('@modules/finance/bankCheck/bankCheck.service', () => ({
  applyRecordValidation: (...a: unknown[]) => applyRecordValidation(...a),
}));

jest.mock('../../payout.settle', () => ({
  ...jest.requireActual('../../payout.settle'),
  settlePayout: (...a: unknown[]) => settle(...a),
}));
jest.mock('../../razorpayX.gateway', () => ({
  ...jest.requireActual('../../razorpayX.gateway'),
  payoutWebhookSecrets: () => secrets(),
}));

import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { subjectOfReference } from '../../payout.settle';
import { buildPayoutWebhookRouter, payoutEventOf } from '../../payout.webhook';
import { verifyPayoutWebhookSignature } from '../../razorpayX.gateway';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { SendMoneyTransferModel } from '../../payout.model';

const SECRET = 'whsec_test_secret';
const sign = (raw: string, secret = SECRET) => crypto.createHmac('sha256', secret).update(raw).digest('hex');
const payoutEvent = (event: string, entity: Record<string, unknown>) => ({ event, payload: { payout: { entity } } });

const app = express();
app.use('/webhooks', buildPayoutWebhookRouter());

const post = (body: unknown, opts: { signature?: string; eventId?: string; raw?: string } = {}) => {
  const raw = opts.raw ?? JSON.stringify(body);
  let req = request(app).post('/webhooks/razorpay-payouts').set('Content-Type', 'application/json');
  req = req.set('x-razorpay-signature', opts.signature ?? sign(raw));
  if (opts.eventId) req = req.set('x-razorpay-event-id', opts.eventId);
  return req.send(raw);
};

beforeEach(() => {
  secrets.mockResolvedValue([SECRET]);
  settle.mockResolvedValue('APPLIED');
  applyValidation.mockResolvedValue('APPLIED');
  applyRecordValidation.mockResolvedValue(null);
});

describe('POST /webhooks/razorpay-payouts — ₹1 bank check answers', () => {
  const answer = {
    event: 'fund_account.validation.completed',
    payload: {
      'fund_account.validation': {
        entity: { id: 'fav_1', status: 'completed', results: { account_status: 'active', registered_name: 'ASHA RAO' } },
      },
    },
  };

  it('hands a signed answer to account verification and settles no payout', async () => {
    const res = await post(answer);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, applied: true });
    expect(applyValidation).toHaveBeenCalledWith({
      id: 'fav_1',
      status: 'completed',
      account_status: 'active',
      registered_name: 'ASHA RAO',
      failure_reason: '',
    });
    expect(settle).not.toHaveBeenCalled();
  });

  it('answers a redelivered answer 200 without applying it again', async () => {
    applyValidation.mockResolvedValue('IGNORED');
    const res = await post(answer);
    expect(res.body).toEqual({ ok: true, applied: false });
  });

  it('lets a partner record take its own answer, so the member check never sees it', async () => {
    applyRecordValidation.mockResolvedValue('APPLIED');
    const res = await post(answer);
    expect(res.body).toEqual({ ok: true, applied: true });
    expect(applyRecordValidation).toHaveBeenCalledWith(expect.objectContaining({ id: 'fav_1', registered_name: 'ASHA RAO' }));
    expect(applyValidation).not.toHaveBeenCalled();
  });

  it('refuses an unsigned answer — nobody may approve a bank account by posting to us', async () => {
    const res = await post(answer, { signature: sign('{}', 'wrong') });
    expect(res.status).toBe(400);
    expect(applyValidation).not.toHaveBeenCalled();
  });
});

describe('subjectOfReference', () => {
  it('maps our reference prefixes to the record kind', () => {
    expect(subjectOfReference('wd_ab12cd')).toEqual({ kind: 'WITHDRAWAL', recordId: 'wd_ab12cd' });
    expect(subjectOfReference('sm_ab12cd')).toEqual({ kind: 'SEND_MONEY', recordId: 'sm_ab12cd' });
  });

  it('ignores a reference that is not ours', () => {
    expect(subjectOfReference('fpc_abc_1')).toBeNull();
    expect(subjectOfReference('')).toBeNull();
  });
});

describe('verifyPayoutWebhookSignature', () => {
  const raw = Buffer.from('{"event":"payout.processed"}');

  it('accepts the HMAC of the raw body under any known secret', () => {
    expect(verifyPayoutWebhookSignature(raw, sign(raw.toString()), ['other', SECRET])).toBe(true);
  });

  it('refuses a wrong secret, a tampered body, an empty signature, and a signature of the wrong length', () => {
    expect(verifyPayoutWebhookSignature(raw, sign(raw.toString(), 'wrong'), [SECRET])).toBe(false);
    expect(verifyPayoutWebhookSignature(Buffer.from('{"event":"payout.failed"}'), sign(raw.toString()), [SECRET])).toBe(false);
    expect(verifyPayoutWebhookSignature(raw, '', [SECRET])).toBe(false);
    expect(verifyPayoutWebhookSignature(raw, 'abc', [SECRET])).toBe(false);
    expect(verifyPayoutWebhookSignature(raw, sign(raw.toString()), [''])).toBe(false);
    expect(verifyPayoutWebhookSignature(raw, sign(raw.toString()), [])).toBe(false);
  });
});

describe('payoutEventOf', () => {
  it('reads a processed payout as PAID with its bank reference', () => {
    expect(payoutEventOf(payoutEvent('payout.processed', { id: 'pout_1', reference_id: 'wd_a', utr: 'UTR7', status: 'processed' }))).toEqual({
      kind: 'WITHDRAWAL',
      recordId: 'wd_a',
      outcome: 'PAID',
      razorpayPayoutId: 'pout_1',
      utr: 'UTR7',
      failureReason: 'Razorpay reported the payout as processed.',
    });
  });

  it.each(['payout.failed', 'payout.rejected', 'payout.reversed'])('reads %s as FAILED', (event) => {
    expect(payoutEventOf(payoutEvent(event, { id: 'p', reference_id: 'sm_a', status: 'failed' }))?.outcome).toBe('FAILED');
  });

  it('prefers failure_reason, then the status description, then the status', () => {
    const reason = (entity: Record<string, unknown>) =>
      payoutEventOf(payoutEvent('payout.failed', { id: 'p', reference_id: 'wd_a', ...entity }))?.failureReason;
    expect(reason({ failure_reason: 'IMPS limit', status_details: { description: 'x' } })).toBe('IMPS limit');
    expect(reason({ status_details: { description: 'Account closed' } })).toBe('Account closed');
    expect(reason({ status: 'reversed' })).toBe('Razorpay reported the payout as reversed.');
  });

  it('is null for an event we do not act on, a foreign reference, or a payout with no id', () => {
    expect(payoutEventOf(payoutEvent('payout.initiated', { id: 'p', reference_id: 'wd_a' }))).toBeNull();
    expect(payoutEventOf(payoutEvent('payout.processed', { id: 'p', reference_id: 'other_1' }))).toBeNull();
    expect(payoutEventOf(payoutEvent('payout.processed', { reference_id: 'wd_a' }))).toBeNull();
    expect(payoutEventOf({ event: 'payout.processed' })).toBeNull();
  });
});

describe('POST /webhooks/razorpay-payouts', () => {
  const processed = payoutEvent('payout.processed', { id: 'pout_1', reference_id: 'wd_a', utr: 'UTR7', status: 'processed' });

  it('settles a signed processed payout as PAID, keyed by Razorpay’s event id', async () => {
    const res = await post(processed, { eventId: 'evt_1' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, applied: true });
    expect(settle).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'WITHDRAWAL', recordId: 'wd_a', outcome: 'PAID', razorpayPayoutId: 'pout_1', utr: 'UTR7', dedupeKey: 'evt:evt_1' })
    );
  });

  it('falls back to a key made of the payout and its outcome when no event id header is sent', async () => {
    await post(processed);
    expect(settle).toHaveBeenCalledWith(expect.objectContaining({ dedupeKey: 'evt:pout_1:PAID' }));
  });

  it('answers a redelivery 200 without applying anything new', async () => {
    settle.mockResolvedValue('IGNORED');
    const res = await post(processed, { eventId: 'evt_1' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, applied: false });
  });

  it('refuses a bad signature with 400 and settles nothing', async () => {
    const res = await post(processed, { signature: sign('{}', 'wrong') });
    expect(res.status).toBe(400);
    expect(settle).not.toHaveBeenCalled();
  });

  it('refuses a body that was changed after it was signed', async () => {
    const original = JSON.stringify(processed);
    const res = await post(null, { raw: original.replace('wd_a', 'wd_b'), signature: sign(original) });
    expect(res.status).toBe(400);
    expect(settle).not.toHaveBeenCalled();
  });

  it('refuses everything with 503 while no webhook secret is configured', async () => {
    secrets.mockResolvedValue([]);
    const res = await post(processed);
    expect(res.status).toBe(503);
    expect(settle).not.toHaveBeenCalled();
  });

  it('refuses a signed body that is not JSON', async () => {
    const res = await post(null, { raw: 'not json' });
    expect(res.status).toBe(400);
    expect(settle).not.toHaveBeenCalled();
  });

  it('acknowledges, and ignores, an event that is not a payout outcome of ours', async () => {
    const res = await post(payoutEvent('payout.initiated', { id: 'pout_1', reference_id: 'wd_a' }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, ignored: true });
    expect(settle).not.toHaveBeenCalled();
  });

  it('answers 500 when applying throws, so Razorpay retries it', async () => {
    settle.mockRejectedValue(new Error('database down'));
    const res = await post(processed, { eventId: 'evt_2' });
    expect(res.status).toBe(500);
  });
});

describe('POST /webhooks/razorpay-payouts — a failure for a payout already settled', () => {
  const failed = (reference: string, extra: Record<string, unknown> = {}) =>
    payoutEvent('payout.reversed', { id: 'pout_9', reference_id: reference, status: 'reversed', failure_reason: 'Beneficiary bank reversed', ...extra });
  const found = (row: unknown) => ({ select: () => ({ lean: async () => row }) }) as never;

  beforeEach(() => {
    settle.mockResolvedValue('IGNORED');
    announcePayoutReversed.mockReset();
  });
  afterEach(() => jest.restoreAllMocks());

  it('announces a reversal of a withdrawal we had marked PAID', async () => {
    const findOne = jest.spyOn(WalletWithdrawalModel, 'findOne').mockReturnValue(found({ status: 'PAID', amount: 500, beneficiary_name: 'Asha' }));
    const res = await post(failed('wd_r1'), { eventId: 'evt_r1' });
    expect(res.body).toEqual({ ok: true, applied: false });
    expect(findOne).toHaveBeenCalledWith({ withdrawal_id: 'wd_r1' });
    expect(announcePayoutReversed).toHaveBeenCalledWith('WITHDRAWAL', 'wd_r1', 'Beneficiary bank reversed', 'Asha', 500);
  });

  it('stays quiet for a duplicate failure of a withdrawal that already FAILED, or one not found', async () => {
    jest.spyOn(WalletWithdrawalModel, 'findOne').mockReturnValueOnce(found({ status: 'FAILED', amount: 1, beneficiary_name: 'x' })).mockReturnValueOnce(found(null));
    await post(failed('wd_r2'), { eventId: 'evt_r2' });
    await post(failed('wd_r3'), { eventId: 'evt_r3' });
    expect(announcePayoutReversed).not.toHaveBeenCalled();
  });

  it('announces a reversal of a PAID send-money transfer', async () => {
    jest.spyOn(SendMoneyTransferModel, 'findOne').mockReturnValue(found({ payout: { status: 'PAID' }, amount: 75, recipient_name: 'Vendor' }));
    await post(failed('sm_r1'), { eventId: 'evt_r4' });
    expect(announcePayoutReversed).toHaveBeenCalledWith('SEND_MONEY', 'sm_r1', 'Beneficiary bank reversed', 'Vendor', 75);
  });

  it('stays quiet for a send-money transfer whose payout is not PAID or has no payout block', async () => {
    jest.spyOn(SendMoneyTransferModel, 'findOne').mockReturnValueOnce(found({ payout: { status: 'FAILED' } })).mockReturnValueOnce(found({}));
    await post(failed('sm_r2'), { eventId: 'evt_r5' });
    await post(failed('sm_r3'), { eventId: 'evt_r6' });
    expect(announcePayoutReversed).not.toHaveBeenCalled();
  });

  it('leaves payroll lines to the payroll notices', async () => {
    const w = jest.spyOn(WalletWithdrawalModel, 'findOne');
    const s = jest.spyOn(SendMoneyTransferModel, 'findOne');
    await post(failed('pr_r1'), { eventId: 'evt_r7' });
    expect(w).not.toHaveBeenCalled();
    expect(s).not.toHaveBeenCalled();
    expect(announcePayoutReversed).not.toHaveBeenCalled();
  });

  it('still answers 200 when the record lookup fails', async () => {
    jest.spyOn(WalletWithdrawalModel, 'findOne').mockImplementation(() => {
      throw new Error('db down');
    });
    const res = await post(failed('wd_r4'), { eventId: 'evt_r8' });
    expect(res.status).toBe(200);
    expect(announcePayoutReversed).not.toHaveBeenCalled();
  });

  it('does not look anything up for a PAID event that was ignored', async () => {
    const w = jest.spyOn(WalletWithdrawalModel, 'findOne');
    await post(payoutEvent('payout.processed', { id: 'pout_1', reference_id: 'wd_a', status: 'processed' }), { eventId: 'evt_r9' });
    expect(w).not.toHaveBeenCalled();
  });
});
