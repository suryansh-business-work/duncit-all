import { SocialBoostModel, type SocialBoostDoc } from '../../boost.model';
import { boostView, viewStatus } from '../../boost.view';

const NOW = new Date('2026-12-28T00:00:00.000Z');
const fields = {
  request_id: 'req-12345678',
  account_id: 'a1',
  media_id: 'm1',
  goal: 'REACH',
  daily_budget: 150,
  days: 3,
  currency: 'INR',
  age_min: 18,
  age_max: 40,
  created_by: 'u1',
};

it('stores a new boost as being created, with nothing read yet', () => {
  const doc = new SocialBoostModel(fields).toObject() as SocialBoostDoc;
  expect(doc).toMatchObject({ status: 'CREATING', error: '', campaign_id: '', metrics: null, segments: [], cities: [] });
  expect(new SocialBoostModel({}).validateSync()?.errors).toHaveProperty('request_id');
});

it('shows an active boost past its end as ended', () => {
  expect(viewStatus({ status: 'ACTIVE', end_at: new Date('2026-12-27T00:00:00.000Z') }, NOW)).toBe('ENDED');
  expect(viewStatus({ status: 'ACTIVE', end_at: new Date('2026-12-29T00:00:00.000Z') }, NOW)).toBe('ACTIVE');
  expect(viewStatus({ status: 'PAUSED', end_at: null })).toBe('PAUSED');
});

it('adds the total, the city names and the verdict', () => {
  const doc = new SocialBoostModel({
    ...fields,
    status: 'ACTIVE',
    cities: [{ key: '1', name: 'Ghaziabad' }, { key: '2', name: 'Noida' }],
    activated_at: new Date('2026-12-27T00:00:00.000Z'),
    end_at: new Date('2026-12-30T00:00:00.000Z'),
    read_at: new Date('2026-12-27T20:00:00.000Z'),
    delivery_status: 'ACTIVE',
    metrics: { spend: 90, impressions: 2000, reach: 1500, link_clicks: 4, frequency: 1.2 },
    segments: [{ kind: 'PLACEMENT', label: 'feed', spend: 90, impressions: 2000, reach: 1500, link_clicks: 4 }],
  }).toObject() as SocialBoostDoc;
  const view = boostView(doc, NOW);
  expect(view).toMatchObject({
    total_budget: 450,
    city_names: 'Ghaziabad, Noida',
    status: 'ACTIVE',
    activated_at: '2026-12-27T00:00:00.000Z',
    read_at: '2026-12-27T20:00:00.000Z',
    spend: 90,
    reach: 1500,
    verdict: 'GOOD',
  });
  expect(view.segments).toEqual([{ kind: 'PLACEMENT', label: 'feed', spend: 90, impressions: 2000, reach: 1500, link_clicks: 4 }]);
});

it('shows the budget of the whole run when there is one', () => {
  const doc = new SocialBoostModel({ ...fields, daily_budget: 167, total_budget: 500 }).toObject() as SocialBoostDoc;
  expect(boostView(doc, NOW)).toMatchObject({ daily_budget: 167, days: 3, total_budget: 500 });
});

it('shows zeroes and no dates for a boost that never ran', () => {
  const view = boostView({ _id: 'b1', ...fields, status: 'PAUSED' } as unknown as SocialBoostDoc);
  expect(view).toMatchObject({ id: 'b1', city_names: '', created_at: null, end_at: null, spend: 0, frequency: 0, segments: [], verdict: 'NOT_STARTED' });
});
