/**
 * The external-venue entry points a client calls: Google search for an active
 * host only, the staff queue, the expiry job, the city a pod falls back to and
 * the records that carry only part of what a screen shows.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { financeResolvers } from '@modules/finance/finance/finance.resolver';
import * as geo from '@modules/platform/location/location.geo';
import { LocationModel } from '@modules/platform/location/location.model';
import { hostVenueForCreate, hostVenueForResubmit } from '@modules/pods/pod/pod.hostVenue';
import { PodModel } from '@modules/pods/pod/pod.model';
import { resolvePodPlace } from '@modules/pods/pod/pod.place';
import { logs } from '@observability/log';
import { HostModel } from '@modules/venues/host/host.model';
import * as emailService from '@services/email/email.service';
import * as clusterJob from '@utils/clusterJob';
import { externalVenue, externalVenuePodsTable, externalVenuesTable } from '../../externalVenue.service';
import * as checks from '../../hostVenue.checks';
import { runHostVenueExpirySweep, startHostVenueExpiryScheduler } from '../../hostVenue.expiry';
import { ownVenueRejections } from '../../hostVenue.hostUpdates';
import * as places from '../../hostVenue.places';
import { hostVenueResolvers } from '../../hostVenue.resolver';
import { decideHostVenueReview, hostVenueReview, hostVenueReviewsTable } from '../../hostVenue.review.service';
import { myHostVenues } from '../../hostVenue.saved';
import { DAY_MS, seedHost, seedPod } from './hostVenue.fixture';

const { Query, Mutation, HostVenueGooglePlace } = hostVenueResolvers;
let mail: jest.SpyInstance;

beforeEach(() => {
  jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  mail = jest.spyOn(emailService, 'sendEmail').mockResolvedValue({ skipped: false } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function activeHost() {
  const id = await seedHost();
  await HostModel.collection.insertOne({
    user_id: new Types.ObjectId(id),
    status: 'APPROVED',
    is_active: true,
  });
  return id;
}

/** A pod written as stored, holding only what the external venue needs to be listed. */
async function barePod(extra: Record<string, unknown> = {}, venue: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await PodModel.collection.insertOne({
    _id,
    pod_id: `bare-${_id}`,
    host_venue: {
      name: 'Bare Room',
      venue_key: 'address:bare',
      commission_pct: 18,
      review: { status: 'PENDING', submitted_at: new Date() },
      ...venue,
    },
    ...extra,
  });
  return String(_id);
}

describe('Google search for a host', () => {
  it('searches near the chosen city, within the caller’s allowance', async () => {
    const hostId = await activeHost();
    const allowance = jest.spyOn(places, 'assertPlacesAllowance').mockResolvedValue();
    const search = jest.spyOn(places, 'searchSuggestions').mockResolvedValue([]);
    jest.spyOn(geo, 'locationPoint').mockResolvedValue({ lat: 26.8, lng: 80.9 });
    const ctx = makeContext({ id: hostId });

    await Query.hostVenuePlaceSearch(null, { query: 'cafe', session_token: 's1', location_id: 'city' }, ctx);
    await Query.hostVenuePlaceSearch(null, { query: 'cafe', session_token: 's2' }, ctx);

    expect(allowance).toHaveBeenCalledWith(hostId, 'search', 60);
    expect(search).toHaveBeenNthCalledWith(1, 'cafe', 's1', {
      lat: 26.8,
      lng: 80.9,
    });
    expect(search).toHaveBeenNthCalledWith(2, 'cafe', 's2', null);
  });

  it('reads one place, refusing an id Google never issued', async () => {
    const hostId = await activeHost();
    jest.spyOn(places, 'assertPlacesAllowance').mockResolvedValue();
    const read = jest.spyOn(places, 'readPlace').mockResolvedValue({ place_id: 'ChIJ_1' } as never);
    const ctx = makeContext({ id: hostId });

    await expect(Query.hostVenuePlace(null, { place_id: 'ChIJ_1', session_token: 's' }, ctx)).resolves.toEqual({
      place_id: 'ChIJ_1',
    });
    expect(read).toHaveBeenCalledWith('ChIJ_1', 's');
    await expect(Query.hostVenuePlace(null, { place_id: '../secret' }, ctx)).rejects.toThrow(
      'Google search is not available',
    );
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('makes no paid call for somebody who is not an active host', async () => {
    const search = jest.spyOn(places, 'searchSuggestions').mockResolvedValue([]);
    const args = { query: 'cafe', session_token: 's' };
    await expect(Query.hostVenuePlaceSearch(null, args, makeContext({ id: await seedHost() }))).rejects.toThrow(
      'Host access',
    );
    await expect(Query.hostVenuePlaceSearch(null, args, makeContext(null))).rejects.toThrow();
    expect(search).not.toHaveBeenCalled();
  });

  it('fetches photo links only when a screen asks for them', async () => {
    const photos = jest.spyOn(places, 'placePhotos').mockResolvedValue([]);
    await expect(HostVenueGooglePlace.photos({ photo_refs: [{ name: 'a' }] } as never)).resolves.toEqual([]);
    expect(photos).toHaveBeenCalledWith([{ name: 'a' }]);
  });
});

describe('the staff entry points', () => {
  it('lists, opens, rechecks and decides a request, naming its city and reviewer', async () => {
    const city = await LocationModel.collection.insertOne({
      location_name: 'Lucknow',
    });
    const reviewer = await seedHost();
    const id = await seedPod(await seedHost(), { location_id: city.insertedId }, { google_place_id: 'p1' });
    const read = jest.spyOn(places, 'readPlaceOrNull').mockResolvedValue(null);
    const run = jest.spyOn(checks, 'runHostVenueChecks').mockResolvedValue();
    const staff = makeContext({ id: reviewer, roles: ['SUPER_ADMIN'] });

    await expect(Query.hostVenueReviewsTable(null, {}, staff)).resolves.toMatchObject({
      total: 1,
      rows: [expect.objectContaining({ city_name: 'Lucknow' })],
    });
    await expect(Query.hostVenueReview(null, { pod_doc_id: id }, staff)).resolves.toMatchObject({ google_place: null });
    expect(read).toHaveBeenCalledWith('p1');
    await Mutation.recheckHostVenueReview(null, { pod_doc_id: id }, staff);
    expect(run).toHaveBeenCalledWith(id);

    const decided = await Mutation.decideHostVenueReview(null, { pod_doc_id: id, approve: true }, staff);
    expect(decided).toMatchObject({
      decided_by_name: 'Asha Host',
      row: expect.objectContaining({ review_status: 'APPROVED' }),
    });
  });

  it('is closed to a member', () => {
    const member = makeContext({ roles: ['USER'] });
    expect(() => Query.hostVenueReview(null, { pod_doc_id: 'x' }, member)).toThrow();
    expect(() => Mutation.recheckHostVenueReview(null, { pod_doc_id: 'x' }, member)).toThrow();
  });

  it('shows blanks, not errors, for a request that stores little', async () => {
    const id = await barePod(
      { pod_id: null, pod_title: null, pod_date_time: null },
      {
        address: null,
        landmark: null,
        image_urls: null,
        review: {
          status: 'PENDING',
          submitted_at: new Date(),
          reason: null,
          reason_codes: null,
          note: null,
        },
        rounds: [
          {
            status: 'REJECTED',
            decided_at: new Date(),
            decided_by: null,
            reason_codes: null,
            note: null,
            name: null,
            address: null,
          },
        ],
      },
    );

    const table = await hostVenueReviewsTable();
    expect(table.rows[0]).toMatchObject({
      pod_code: '',
      pod_title: '',
      host_name: '',
      venue_address: '',
      city_name: '',
      pod_date_time: '',
    });
    const review = await hostVenueReview(id);
    expect(review).toMatchObject({
      landmark: '',
      image_urls: [],
      rejection_reason: '',
      reason_codes: [],
      note: '',
      decided_by_name: '',
    });
    expect(review.rounds).toMatchObject([
      {
        decided_by_name: '',
        reason_codes: [],
        note: '',
        venue_name: '',
        venue_address: '',
      },
    ]);
  });

  it('rejects in the app alone when the host has no email to write to', async () => {
    const id = await seedPod(new Types.ObjectId().toString());
    const review = await decideHostVenueReview(
      id,
      { approve: false, reasons: ['NO_PHOTOS'] },
      new Types.ObjectId().toString(),
    );
    expect(review.row.review_status).toBe('REJECTED');
    expect(mail).not.toHaveBeenCalled();
  });
});

describe('the expiry job', () => {
  it('runs the sweep on its timer', async () => {
    const start = jest.spyOn(clusterJob, 'startClusterJob').mockReturnValue(() => undefined);
    const id = await seedPod(await seedHost(), {
      pod_date_time: new Date(Date.now() - DAY_MS),
    });

    startHostVenueExpiryScheduler();
    const [job] = start.mock.calls[0];
    await job.run();

    expect(job).toMatchObject({
      component: 'host-venue-expiry',
      operation: 'sweep',
    });
    await expect(PodModel.findById(id).lean()).resolves.toMatchObject({
      venue_approval_status: 'DECLINED',
    });
  });

  it('leaves a pod that somebody else moved while the sweep was reading it', async () => {
    await seedPod(await seedHost(), {
      pod_date_time: new Date(Date.now() - DAY_MS),
    });
    jest.spyOn(PodModel, 'findById').mockResolvedValueOnce(null as never);
    await expect(runHostVenueExpirySweep()).resolves.toBe(0);
    jest.spyOn(PodModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    await expect(runHostVenueExpirySweep()).resolves.toBe(0);
    await expect(runHostVenueExpirySweep()).resolves.toBe(1);
  });
});

describe('the city of a pod that named none', () => {
  const typed = {
    name: 'Terrace Room',
    address: '14 Vipul Khand',
    image_urls: ['https://cdn.test/b.jpg'],
  };

  it('is the club’s, on create and on resubmit', async () => {
    const hostId = await seedHost({ own_venue_commission_pct: 18 });
    const cityId = new Types.ObjectId();
    const club = await ClubModel.collection.insertOne({
      club_name: 'Board Club',
      location_id: cityId,
    });
    const input = {
      host_venue: typed,
      pod_hosts_id: [hostId],
      club_id: club.insertedId,
      location_id: null as string | null,
    };

    await hostVenueForCreate(input, 'PHYSICAL', 'HOST');
    expect(input.location_id).toBe(String(cityId));

    const edit = { host_venue: typed, location_id: null as string | null };
    await hostVenueForResubmit({ club_id: club.insertedId }, edit, 'PHYSICAL', hostId);
    expect(edit.location_id).toBe(String(cityId));

    const stored = new Types.ObjectId();
    const kept = { host_venue: typed, location_id: null as string | null };
    await hostVenueForResubmit({ club_id: club.insertedId, location_id: stored }, kept, 'PHYSICAL', hostId);
    expect(kept.location_id).toBe(String(stored));
  });

  it('stays empty when the club has none either', async () => {
    const hostId = await seedHost({ own_venue_commission_pct: 18 });
    const input = {
      host_venue: typed,
      pod_hosts_id: [hostId],
      club_id: new Types.ObjectId(),
      location_id: null as string | null,
    };
    await hostVenueForCreate(input, 'PHYSICAL', 'HOST');
    expect(input.location_id).toBeNull();
  });
});

describe('where a pod at an external venue says it is', () => {
  const place = (venue: { name: string; address?: string }, zone?: string) =>
    resolvePodPlace({ pod_mode: 'PHYSICAL', zone_name: zone, host_venue: venue }, {});

  it('uses the host’s own words, then the zone, and never a Duncit venue', async () => {
    await expect(place({ name: 'Terrace Room', address: '14 Vipul Khand' }, 'Gomti Nagar')).resolves.toEqual({
      label: 'Terrace Room',
      detail: '14 Vipul Khand',
      locality: 'Gomti Nagar',
    });
    await expect(place({ name: 'Cafe' }, 'Hazratganj')).resolves.toEqual({
      label: 'Cafe',
      detail: 'Hazratganj',
      locality: 'Hazratganj',
    });
    await expect(place({ name: 'Cafe' })).resolves.toEqual({
      label: 'Cafe',
      detail: '',
      locality: null,
    });
  });
});

describe('records that store little', () => {
  it('lists a saved venue and an external venue with blanks for what is missing', async () => {
    const hostId = new Types.ObjectId();
    const club = await ClubModel.collection.insertOne({});
    const id = await barePod({
      pod_hosts_id: [hostId],
      club_id: club.insertedId,
    });

    await expect(myHostVenues(String(hostId))).resolves.toMatchObject([
      { address: '', landmark: '', google_place_id: null, image_urls: [] },
    ]);
    await expect(externalVenuesTable()).resolves.toMatchObject({
      rows: [
        {
          address: '',
          city_name: '',
          google_place_id: null,
          booked_seats: 0,
          attended_seats: 0,
        },
      ],
    });
    await expect(externalVenue(id)).resolves.toMatchObject({
      landmark: '',
      image_urls: [],
    });
    const pods = await externalVenuePodsTable(id);
    expect(pods.rows).toMatchObject([
      {
        pod_title: '',
        host_name: '',
        club_name: '',
        club_admin_names: [],
        pod_date_time: '',
        cancelled: false,
      },
    ]);
  });

  it('reports a rejection from whatever the pod holds', async () => {
    const hostId = new Types.ObjectId();
    const submitted = new Date('2027-01-01T10:00:00.000Z');
    const starts = new Date('2027-02-01T10:00:00.000Z');
    const id = await barePod(
      {
        pod_hosts_id: [hostId],
        venue_approval_status: 'DECLINED',
        pod_date_time: starts,
      },
      { review: { status: 'REJECTED', submitted_at: submitted } },
    );

    await expect(ownVenueRejections(String(hostId), new Date(0), id)).resolves.toMatchObject([
      {
        pod_title: '',
        pod_type: '',
        no_of_spots: 0,
        end_at: starts.toISOString(),
        reason: null,
        happened_at: submitted.toISOString(),
      },
    ]);
    await expect(UserModel.countDocuments({ _id: hostId })).resolves.toBe(0);
  });
});

describe('the external-venue commission in Finance', () => {
  const admin = () => makeContext({ roles: ['SUPER_ADMIN'] });
  const update = (input: Record<string, unknown>) =>
    financeResolvers.Mutation.updateFinanceSettings(null, { input }, admin());

  it('is set and cleared by Finance, and every move is logged', async () => {
    const info = jest.spyOn(logs.server, 'info');
    await update({ default_own_venue_commission_pct: 20 });
    await expect(financeResolvers.Query.defaultOwnVenueCommissionPct(null, {}, admin())).resolves.toBe(20);
    await update({ default_own_venue_commission_pct: null });
    await expect(financeResolvers.Query.defaultOwnVenueCommissionPct(null, {}, admin())).resolves.toBeNull();

    expect(info).toHaveBeenCalledWith(
      'finance',
      'hostCommissionRates',
      expect.objectContaining({
        before: expect.objectContaining({
          default_own_venue_commission_pct: 20,
        }),
        after: expect.objectContaining({
          default_own_venue_commission_pct: null,
        }),
      }),
    );
    await expect(update({ default_own_venue_commission_pct: 101 })).rejects.toThrow('between 0 and 100');
  });

  it('is set per host, within 0 to 100', async () => {
    const hostId = await seedHost();
    const set = (pct: number) =>
      financeResolvers.Mutation.setHostDeductions(null, { user_id: hostId, own_venue_commission_pct: pct }, admin());

    await set(25);
    await expect(UserModel.findById(hostId).lean()).resolves.toMatchObject({
      finance: { own_venue_commission_pct: 25 },
    });
    await expect(set(150)).rejects.toThrow('own_venue_commission_pct must be between 0 and 100');
  });

  it('prices a preview only where there is no Duncit venue', async () => {
    const hostId = await seedHost({ own_venue_commission_pct: 18 });
    const host = makeContext({ id: hostId });
    await expect(
      financeResolvers.Query.suggestedTicketPrices(null, { no_of_spots: 8, own_venue: true }, host),
    ).resolves.toBeTruthy();
    await expect(
      financeResolvers.Query.potentialPodEarnings(null, { pod_amount: 500, no_of_spots: 8, own_venue: true }, host),
    ).resolves.toBeTruthy();
    await expect(
      financeResolvers.Query.suggestedTicketPrices(
        null,
        {
          no_of_spots: 8,
          own_venue: true,
          venue_id: new Types.ObjectId().toString(),
        },
        admin(),
      ),
    ).rejects.toThrow('external venue has no Duncit venue');
  });
});
