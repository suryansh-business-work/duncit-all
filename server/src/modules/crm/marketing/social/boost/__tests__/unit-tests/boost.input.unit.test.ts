import { parsedBoost } from '../../boost.input';

const good = {
  request_id: 'req-12345678',
  account_id: 'acc1',
  media_id: 'm1',
  goal: 'REACH',
  daily_budget: 150,
  days: 3,
  cities: [{ key: '1017', name: 'Ghaziabad' }],
  age_min: 18,
  age_max: 40,
};

it('accepts a whole boost and fills the blanks', () => {
  expect(parsedBoost(good)).toEqual({ ...good, link_url: '', cities: [{ key: '1017', name: 'Ghaziabad', region: '' }] });
});

it('accepts a budget for all its days, and one it shares', () => {
  const shared = { ...good, total_budget: 450, budget_key: 'workflow:w1', budget_limit: 500 };
  expect(parsedBoost(shared)).toMatchObject({ total_budget: 450, budget_key: 'workflow:w1', budget_limit: 500 });
});

it('accepts a traffic boost with an https link', () => {
  expect(parsedBoost({ ...good, goal: 'TRAFFIC', link_url: 'https://duncit.com' }).link_url).toBe('https://duncit.com');
});

it.each([
  [{ goal: 'TRAFFIC' }, 'link_url'],
  [{ link_url: 'http://duncit.com' }, 'link_url'],
  [{ days: 0 }, 'days'],
  [{ days: 31 }, 'days'],
  [{ daily_budget: 0 }, 'daily_budget'],
  [{ daily_budget: 10.5 }, 'daily_budget'],
  [{ cities: [] }, 'cities'],
  [{ age_min: 17 }, 'age_min'],
  [{ age_max: 66 }, 'age_max'],
  [{ age_min: 30, age_max: 29 }, 'age_max'],
  [{ request_id: 'short' }, 'request_id'],
  [{ total_budget: 451 }, 'total_budget'],
  [{ total_budget: 0 }, 'total_budget'],
  [{ budget_key: 'workflow:w1' }, 'budget_limit'],
  [{ budget_limit: 500 }, 'budget_limit'],
])('refuses %j naming %s', (over, field) => {
  expect(() => parsedBoost({ ...good, ...over })).toThrow(new RegExp(`^${field}:`));
});

it('refuses something that is not an input at all', () => {
  expect(() => parsedBoost(null)).toThrow(/^boost:/);
});
