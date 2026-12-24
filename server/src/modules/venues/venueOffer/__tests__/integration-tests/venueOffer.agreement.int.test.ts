/**
 * The booking contract, end to end against the database: once both sides have
 * agreed, the agreed terms are written on the pod ONCE (agreement number,
 * min paid guests, booking cutoff, each side's payout at the fewest and the
 * most paid guests) and each side is sent its own copy — the PDF by email and
 * on WhatsApp, plus an in-app note. Each reader sees only their own payout,
 * a stranger sees nothing, and the PDF link opens only with a valid token.
 */
import express from 'express';
import request from 'supertest';
import { Types } from 'mongoose';
import { venueSlotService } from '../../../venueSlot/venueSlot.service';
import { VenueSlotModel } from '../../../venueSlot/venueSlot.model';
import { VenueModel } from '../../../venue/venue.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import * as email from '@services/email/email.service';
import { logs } from '@observability/log';
import * as finance from '@modules/finance/finance/finance.model';
import { agreementNo, bookingCutoff, finaliseVenueAgreement } from '../../venueOffer.agreement';
import {
  agreementPdfData,
  agreementPdfFor,
  buildAgreementRouter,
  signAgreementToken,
  verifyAgreementToken,
  AGREEMENT_PDF_TTL_MS,
} from '../../venueOffer.agreement.document';
import * as agreementNotify from '../../venueOffer.agreement.notify';
import { goAheadLine, payoutRange, sendVenueAgreement } from '../../venueOffer.agreement.notify';
import { agreementPod, agreementViewFor, readerSide } from '../../venueOffer.agreement.view';
import type { VenueAgreement } from '../../venueOffer.types';
import { eventually, placeOffer, seedWorld, stubOfferMessages, type OfferMessages, type World } from './offerWorld.fixture';

const HOUR_MS = 3_600_000;

let messages: OfferMessages;
let mail: jest.SpyInstance;
let logError: jest.SpyInstance;

beforeEach(() => {
  messages = stubOfferMessages();
  mail = jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const waCalls = (event: string) => (whatsappService.send as unknown as jest.Mock).mock.calls.filter(([input]) => input.event === event);

/**
 * The venue accepts. The copies go out after the move returns, so they are
 * waited for here: left running, they would land in the next test's spies.
 */
async function accept(w: World, slotId: string): Promise<void> {
  const send = jest.spyOn(agreementNotify, 'sendVenueAgreement');
  await venueSlotService.approveRequest(w.ownerId, slotId, 1);
  await Promise.allSettled(send.mock.results.map((result) => result.value));
}

/** The host's offer, accepted by the venue as it stands, with the host's minimum of paid guests on the pod. */
async function agreedWorld(minPaid: number | null = 8): Promise<{ w: World; slotId: string }> {
  const w = await seedWorld();
  await PodModel.updateOne({ _id: w.podId }, { $set: { min_paid_guests: minPaid } });
  const slotId = await placeOffer(messages, w);
  await accept(w, slotId);
  return { w, slotId };
}

const agreementOf = async (podId: string) => (await PodModel.findById(podId).select('venue_agreement').lean())?.venue_agreement as VenueAgreement | null;

describe('the booking cutoff and the agreement number', () => {
  const start = new Date('2027-03-10T18:00:00.000Z');

  it('counts paid guests the set hours before the start', () => {
    expect(bookingCutoff(start, new Date('2027-03-01T10:00:00.000Z'), 24)).toEqual(new Date('2027-03-09T18:00:00.000Z'));
  });

  it('a late agreement gets halfway between agreeing and the start, never a cutoff already past', () => {
    const agreed = new Date(start.getTime() - 10 * HOUR_MS);
    expect(bookingCutoff(start, agreed, 24)).toEqual(new Date(start.getTime() - 5 * HOUR_MS));
  });

  it('an agreement after the start is counted at once, and hours below one count as one', () => {
    const after = new Date(start.getTime() + HOUR_MS);
    expect(bookingCutoff(start, after, 24)).toEqual(after);
    expect(bookingCutoff(start, new Date('2027-03-01T00:00:00.000Z'), 0)).toEqual(new Date(start.getTime() - HOUR_MS));
  });

  it('numbers the agreement by its day and the booking’s own id', () => {
    expect(agreementNo('65f0aa11bb22cc33dd44ee55', new Date('2027-03-01T10:00:00.000Z'))).toBe('AGR-20270301-DD44EE55');
  });
});

describe('the venue accepts the host’s offer', () => {
  it('writes the agreed terms on the pod and sends each side its own copy', async () => {
    const { w, slotId } = await agreedWorld(8);
    const slot = await VenueSlotModel.findById(slotId).lean();
    const record = await agreementOf(w.podId);

    expect(record).toMatchObject({
      closed_by: 'VENUE',
      auto_accepted: false,
      model: 'PER_GUEST',
      rate: 500,
      venue_min_guests: 6,
      ticket_price: 1500,
      min_paid_guests: 8,
      confirm_at_paid_guests: 8,
      outcome: null,
    });
    expect(String(record?.venue_slot_id)).toBe(slotId);
    expect(String(record?.venue_owner_user_id)).toBe(w.ownerId);
    expect(record?.agreement_no).toMatch(new RegExp(`^AGR-\\d{8}-${slotId.slice(-8).toUpperCase()}$`));
    // Default Pod Settings: counted 24 hours before the start.
    expect(record?.booking_cutoff_at).toEqual(new Date(slot!.start_at.getTime() - 24 * HOUR_MS));
    expect(record?.host_payout_min).toBeGreaterThan(0);
    expect(record?.host_payout_max).toBeGreaterThan(record!.host_payout_min);
    expect(record?.venue_payout_max).toBeGreaterThanOrEqual(record!.venue_payout_min);

    await eventually(() => {
      expect(waCalls('HOST_VENUE_AGREEMENT')).toHaveLength(1);
      expect(waCalls('VENUE_BOOKING_AGREEMENT')).toHaveLength(1);
      expect(mail).toHaveBeenCalledTimes(2);
    });
    const hostMail = mail.mock.calls.find(([opts]) => opts.template === 'host-venue-agreement')?.[0];
    expect(hostMail).toMatchObject({ subject: 'Agreed terms for Rooftop Jam', category: 'transactional' });
    expect(hostMail.attachments[0]).toMatchObject({ contentType: 'application/pdf', filename: expect.stringContaining(record!.agreement_no) });
    expect(Buffer.isBuffer(hostMail.attachments[0].content)).toBe(true);
    expect(hostMail.vars.go_ahead).toContain('8 paid guests by');
    const venueMail = mail.mock.calls.find(([opts]) => opts.template === 'venue-booking-agreement')?.[0];
    // The owner's own address on the venue wins over their login email.
    expect(venueMail.to).toBe('deck@x.com');
    // Each copy carries only its own side's payout.
    expect(hostMail.vars.payout_range).not.toBe(venueMail.vars.payout_range);
    const [hostWa] = waCalls('HOST_VENUE_AGREEMENT')[0];
    expect(hostWa.assets.DOCUMENT).toMatchObject({ url: expect.stringContaining('/agreements/'), filename: expect.any(String) });
    expect(hostWa.entityId).toBe(`${record!.agreement_no}:HOST:${w.hostId}`);
    await eventually(() =>
      expect(messages.inApp).toHaveBeenCalledWith(expect.objectContaining({ title: 'Booking agreed', target_user_ids: [w.ownerId] }))
    );
  });

  it('writes the agreement once: a retried finalise finds it written and sends nothing more', async () => {
    const { w } = await agreedWorld(8);
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    const first = await agreementOf(w.podId);

    await expect(finaliseVenueAgreement(w.podId, { closedBy: 'VENUE' })).resolves.toBeNull();

    expect(await agreementOf(w.podId)).toEqual(first);
    expect(mail).toHaveBeenCalledTimes(2);
  });

  it('with no minimum of paid guests there is no cutoff, and the copy says so', async () => {
    const { w } = await agreedWorld(null);
    const record = await agreementOf(w.podId);
    // The venue's minimum of 6 guests counts the host's seat: the pod goes ahead at 5 paid guests.
    expect(record).toMatchObject({ min_paid_guests: null, booking_cutoff_at: null, confirm_at_paid_guests: 5 });
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    expect(mail.mock.calls[0][0].vars.go_ahead).toBe('—');
  });

  it('a free pod is agreed with no payouts', async () => {
    const w = await seedWorld();
    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_type: 'FREE', pod_amount: 0 } });
    const slotId = await placeOffer(messages, w);
    await accept(w, slotId);
    expect(await agreementOf(w.podId)).toMatchObject({
      ticket_price: 0,
      host_payout_min: 0,
      host_payout_max: 0,
      venue_payout_min: 0,
      venue_payout_max: 0,
    });
    // Both copies still go: the contract stands for a free pod too.
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    expect(mail.mock.calls.map(([opts]) => opts.vars.payout_range)).toEqual(['₹0', '₹0']);
  });
});

describe('nothing to agree', () => {
  it('no pod, no booking, a booking not yet confirmed, or the host’s own venue: no record and nothing sent', async () => {
    await expect(finaliseVenueAgreement(String(new Types.ObjectId()), { closedBy: 'VENUE' })).resolves.toBeNull();

    const w = await seedWorld();
    await expect(finaliseVenueAgreement(w.podId, { closedBy: 'VENUE' })).resolves.toBeNull();

    const slotId = await placeOffer(messages, w);
    // Placed, not accepted: the offer is still open.
    await expect(finaliseVenueAgreement(w.podId, { closedBy: 'VENUE' })).resolves.toBeNull();

    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { status: 'BOOKED', 'offer.status': 'ACCEPTED' } });
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { owner_user_id: w.hostId } });
    await expect(finaliseVenueAgreement(w.podId, { closedBy: 'VENUE' })).resolves.toBeNull();

    await VenueModel.deleteOne({ _id: w.venueId });
    await expect(finaliseVenueAgreement(w.podId, { closedBy: 'VENUE' })).resolves.toBeNull();
    expect(await agreementOf(w.podId)).toBeFalsy();
    expect(mail).not.toHaveBeenCalled();
  });

  it('copies that fail to go out are logged; the agreement is written all the same', async () => {
    jest.spyOn(agreementNotify, 'sendVenueAgreement').mockRejectedValueOnce(new Error('mailer down'));
    const { w } = await agreedWorld(8);
    expect(await agreementOf(w.podId)).toMatchObject({ min_paid_guests: 8 });
    await eventually(() =>
      expect(logError).toHaveBeenCalledWith('venueOffer', 'sendVenueAgreement', expect.objectContaining({ pod_id: w.podId }))
    );
  });

  it('a read that fails is logged, never thrown: the booking stands', async () => {
    jest.spyOn(PodModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(finaliseVenueAgreement(String(new Types.ObjectId()), { closedBy: 'HOST' })).resolves.toBeNull();
    expect(logError).toHaveBeenCalledWith('venueOffer', 'finaliseVenueAgreement', expect.objectContaining({ error: expect.any(Error) }));
  });
});

describe('who reads the agreement', () => {
  it('the host reads the host side, the owner the venue side, anyone else nothing', async () => {
    const { w } = await agreedWorld(8);
    const pod = await agreementPod({}, w.podId);
    const record = (await agreementOf(w.podId))!;

    const host = await agreementViewFor(pod, w.hostId);
    expect(host).toMatchObject({
      side: 'HOST',
      agreement_no: record.agreement_no,
      payout_min: record.host_payout_min,
      payout_max: record.host_payout_max,
      min_paid_guests: 8,
      booking_cutoff_at: record.booking_cutoff_at!.toISOString(),
      outcome: null,
      pdf_url: expect.stringContaining('/agreements/'),
    });
    expect(await agreementViewFor(pod, w.ownerId)).toMatchObject({
      side: 'VENUE',
      payout_min: record.venue_payout_min,
      payout_max: record.venue_payout_max,
    });
    expect(await agreementViewFor(pod, String(new Types.ObjectId()))).toBeNull();
    expect(await agreementViewFor(pod, null)).toBeNull();
    expect(await agreementViewFor(null, w.hostId)).toBeNull();
  });

  it('a pod with no agreement has no reader side; a missing cutoff reads as null', () => {
    expect(readerSide({ _id: 'p', pod_hosts_id: ['h'], venue_agreement: null }, 'h')).toBeNull();
    const record = { venue_owner_user_id: 'o', booking_cutoff_at: null, agreed_at: null } as unknown as VenueAgreement;
    expect(readerSide({ _id: 'p', venue_agreement: record }, 'o')).toBe('VENUE');
    return expect(agreementViewFor({ _id: 'p', venue_agreement: record }, 'o')).resolves.toMatchObject({
      booking_cutoff_at: null,
      agreed_at: '',
      min_paid_guests: null,
      outcome: null,
      auto_accepted: false,
    });
  });

  it('a pod is read once per request, however many offers ask for it; a bad id is read as nothing', async () => {
    const w = await seedWorld();
    const ctx = {};
    const find = jest.spyOn(PodModel, 'findById');
    const [a, b] = await Promise.all([agreementPod(ctx, w.podId), agreementPod(ctx, w.podId)]);
    expect(a).toBe(b);
    expect(find).toHaveBeenCalledTimes(1);
    await expect(agreementPod(ctx, 'not-an-id')).resolves.toBeNull();
    await expect(agreementPod(ctx, null)).resolves.toBeNull();
  });
});

describe('the copy as a file', () => {
  const app = () => express().use('/agreements', buildAgreementRouter());

  it('a valid link opens the reader’s PDF, never cached or indexed', async () => {
    const { w } = await agreedWorld(8);
    const res = await request(app()).get(`/agreements/${signAgreementToken(w.podId, 'HOST')}/agreement.pdf`).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['cache-control']).toBe('no-store, max-age=0');
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(Buffer.from(res.body).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('a forged link and a pod with no agreement get the same 404', async () => {
    const w = await seedWorld();
    for (const token of ['forged', signAgreementToken(w.podId, 'VENUE')]) {
      const res = await request(app()).get(`/agreements/${token}/agreement.pdf`);
      expect(res.status).toBe(404);
      expect(res.text).toBe('Not found\n');
    }
  });

  it('a read that fails answers 500 and is logged', async () => {
    jest.spyOn(PodModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    const res = await request(app()).get(`/agreements/${signAgreementToken(String(new Types.ObjectId()), 'HOST')}/agreement.pdf`);
    expect(res.status).toBe(500);
    expect(logError).toHaveBeenCalledWith('venueOffer', 'serveAgreementPdf', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('a send that dies after the headers went out is logged and answered no second time', async () => {
    const { w } = await agreedWorld(8);
    jest.spyOn(express.response, 'send').mockImplementationOnce(function (this: express.Response) {
      this.writeHead(200).end();
      throw new Error('socket closed');
    });
    const res = await request(app()).get(`/agreements/${signAgreementToken(w.podId, 'HOST')}/agreement.pdf`);
    expect(res.status).toBe(200);
    expect(logError).toHaveBeenCalledWith('venueOffer', 'serveAgreementPdf', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('a token names one pod and one side, and expires after seven days', () => {
    const podId = String(new Types.ObjectId());
    const now = Date.now();
    expect(verifyAgreementToken(signAgreementToken(podId, 'VENUE', now), now)).toEqual({ podId, side: 'VENUE' });
    expect(verifyAgreementToken(signAgreementToken(podId, 'HOST', now), now + AGREEMENT_PDF_TTL_MS + 60_000)).toBeNull();
    expect(verifyAgreementToken(signAgreementToken(podId, 'GUEST' as never, now), now)).toBeNull();
    expect(verifyAgreementToken(signAgreementToken('' as never, 'HOST', now), now)).toBeNull();
  });

  it('a copy whose venue, host or booking has gone still prints, with blanks', async () => {
    const { w, slotId } = await agreedWorld(8);
    await Promise.all([
      VenueModel.deleteOne({ _id: w.venueId }),
      UserModel.deleteOne({ _id: w.hostId }),
      VenueSlotModel.deleteOne({ _id: slotId }),
    ]);
    expect(await agreementPdfData(w.podId, 'HOST')).toMatchObject({ venue_name: '', host_name: 'Host', date: '', time: '' });
    await expect(agreementPdfFor(String(new Types.ObjectId()), 'HOST')).resolves.toBeNull();
  });
});

describe('sending the copies', () => {
  it('a pod or venue gone sends nothing; a failed email or WhatsApp is logged and the rest still go', async () => {
    const { w } = await agreedWorld(8);
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    const record = (await agreementOf(w.podId))!;
    mail.mockClear();

    await sendVenueAgreement(String(new Types.ObjectId()), record);
    expect(mail).not.toHaveBeenCalled();

    mail.mockRejectedValueOnce(new Error('smtp down'));
    (whatsappService.send as unknown as jest.Mock).mockRejectedValueOnce(new Error('aisensy down'));
    await sendVenueAgreement(w.podId, record);
    expect(mail).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledWith('venueOffer', 'agreementEmail', expect.objectContaining({ side: 'HOST' }));
    expect(logError).toHaveBeenCalledWith('venueOffer', 'agreementCopy', expect.objectContaining({ side: 'HOST' }));
    expect(waCalls('VENUE_BOOKING_AGREEMENT').length).toBeGreaterThanOrEqual(2);
  });

  it('an owner with no venue contact is reached at their own name and login email; a reader with no email gets WhatsApp only', async () => {
    const { w } = await agreedWorld(8);
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    const record = (await agreementOf(w.podId))!;
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { owner_email: '', owner_name: '' } });
    await UserModel.updateOne({ _id: w.hostId }, { $set: { 'auth.email': '' } });
    const owner = await UserModel.findById(w.ownerId).lean();
    mail.mockClear();
    (whatsappService.send as unknown as jest.Mock).mockClear();

    await sendVenueAgreement(w.podId, record);

    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail.mock.calls[0][0]).toMatchObject({ to: owner?.auth?.email, vars: expect.objectContaining({ name: 'Olu Owner' }) });
    expect(waCalls('HOST_VENUE_AGREEMENT')).toHaveLength(1);
  });

  it('a send that fails before any copy goes is logged', async () => {
    jest.spyOn(VenueModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await sendVenueAgreement(String(new Types.ObjectId()), { venue_id: new Types.ObjectId() } as unknown as VenueAgreement);
    expect(logError).toHaveBeenCalledWith('venueOffer', 'sendVenueAgreement', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('a pod missing its title, hosts and ticket price, and an owner who has gone, still get a record and a copy', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { status: 'BOOKED', 'offer.status': 'ACCEPTED' } });
    await PodModel.collection.updateOne({ _id: new Types.ObjectId(w.podId) }, { $unset: { pod_amount: '', pod_hosts_id: '', pod_title: '' } });
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { owner_name: '' } });
    await UserModel.deleteOne({ _id: w.ownerId });
    jest.spyOn(finance, 'getFinanceSettings').mockResolvedValue({ currency_symbol: '' } as never);

    const record = await finaliseVenueAgreement(w.podId, { closedBy: 'HOST' });

    expect(record).toMatchObject({ closed_by: 'HOST', ticket_price: 0 });
    // No hosts to send to: only the venue's copy goes, to the venue's own address, under the venue's name.
    await eventually(() => expect(mail).toHaveBeenCalledTimes(1));
    expect(mail.mock.calls[0][0]).toMatchObject({ to: 'deck@x.com', subject: 'Agreed terms for ', vars: expect.objectContaining({ name: 'Sky Deck', host: 'Host' }) });
    expect(waCalls('VENUE_BOOKING_AGREEMENT')[0][0]).toMatchObject({ user: null, entityId: `${record!.agreement_no}:VENUE:deck@x.com` });
    expect(await agreementPdfData(w.podId, 'VENUE')).toMatchObject({ pod_title: '', host_name: 'Host', currency_symbol: '₹' });
  });

  it('a host with no name or email is greeted as Host on WhatsApp only; an owner with no address anywhere gets no email', async () => {
    const { w } = await agreedWorld(8);
    await eventually(() => expect(mail).toHaveBeenCalledTimes(2));
    const record = (await agreementOf(w.podId))!;
    await UserModel.collection.updateOne({ _id: new Types.ObjectId(w.hostId) }, { $unset: { profile: '', 'auth.email': '' } });
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(w.venueId) }, { $unset: { owner_name: '', owner_email: '' } });
    await UserModel.deleteOne({ _id: w.ownerId });
    mail.mockClear();
    (whatsappService.send as unknown as jest.Mock).mockClear();

    await sendVenueAgreement(w.podId, record);

    expect(mail).not.toHaveBeenCalled();
    expect(waCalls('HOST_VENUE_AGREEMENT')[0][0]).toMatchObject({ name: 'Host' });
    expect(waCalls('VENUE_BOOKING_AGREEMENT')[0][0]).toMatchObject({ name: 'Sky Deck', user: null });
  });

  it('reads each side its own payout range, one figure when the range is a point', () => {
    const record = { host_payout_min: 916, host_payout_max: 2136, venue_payout_min: 3000, venue_payout_max: 3000 } as VenueAgreement;
    expect(payoutRange(record, 'HOST', '₹')).toBe('₹916 – ₹2,136');
    expect(payoutRange(record, 'VENUE', '₹')).toBe('₹3,000');
  });

  it('states the go-ahead rule only when there is a minimum and a cutoff', () => {
    const data = (min: number | null, cutoff: string | null) => ({ record: { min_paid_guests: min }, cutoff }) as never;
    expect(goAheadLine(data(8, '9 Mar, 6:00 pm'))).toBe('8 paid guests by 9 Mar, 6:00 pm, else a 100% refund to every guest');
    expect(goAheadLine(data(8, null))).toBe('—');
    expect(goAheadLine(data(null, '9 Mar'))).toBe('—');
  });
});
