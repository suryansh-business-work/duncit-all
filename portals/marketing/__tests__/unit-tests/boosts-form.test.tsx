import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { BoostPostForm, boostInitialValues, buildBoostSchema, postKey, toBoostInput, type BoostFormValues } from '../../src/forms/boost-post';
import { SOCIAL_BOOST_CITIES } from '../../src/pages/boosts-page/queries';
import { CITY, boostablePost } from './boosts.fixtures';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const valid = (over: Partial<BoostFormValues> = {}): BoostFormValues => ({
  ...boostInitialValues(200),
  post: 'acc1|m1',
  cities: [{ key: '101', name: 'Ghaziabad', region: 'Uttar Pradesh' }],
  ...over,
});

const errorsOf = (values: BoostFormValues) =>
  buildBoostSchema(t, 200)
    .safeParse(values)
    .error?.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) ?? [];

describe('boost form rules', () => {
  it('starts with a small budget that never passes the daily limit', () => {
    expect(boostInitialValues(200).daily_budget).toBe('150');
    expect(boostInitialValues(100).daily_budget).toBe('100');
    expect(errorsOf(valid())).toEqual([]);
  });

  it('asks for a post and a city', () => {
    expect(errorsOf(valid({ post: '', cities: [] }))).toEqual(['post: Pick a post', 'cities: Pick at least one city']);
  });

  it('keeps the budget, the days and the ages inside their limits', () => {
    expect(errorsOf(valid({ daily_budget: '201' }))).toEqual(['daily_budget: Enter a whole amount from 1 to 200']);
    expect(errorsOf(valid({ days: '31' }))).toEqual(['days: Enter 1 to 30 days']);
    expect(errorsOf(valid({ days: '1.5' }))).toEqual(['days: Enter 1 to 30 days']);
    expect(errorsOf(valid({ age_min: '17' }))).toEqual(['age_min: Ages go from 18 to 65']);
    expect(errorsOf(valid({ age_min: '40', age_max: '30' }))).toEqual(['age_max: Must not be below the youngest age']);
  });

  it('takes only an https link, and needs one to send people to it', () => {
    expect(errorsOf(valid({ link_url: 'http://duncit.com' }))).toEqual(['link_url: Enter a link that starts with https://']);
    expect(errorsOf(valid({ goal: 'TRAFFIC' }))).toEqual(['link_url: Add the link people should visit']);
    expect(errorsOf(valid({ goal: 'TRAFFIC', link_url: 'https://duncit.com' }))).toEqual([]);
  });

  it('sends the server the account, the post and numbers', () => {
    const picked = valid({ link_url: ' https://duncit.com ', days: '5' });
    picked.cities = [CITY];
    expect(toBoostInput(picked, 'request-1')).toEqual({
      request_id: 'request-1',
      account_id: 'acc1',
      media_id: 'm1',
      goal: 'REACH',
      link_url: 'https://duncit.com',
      daily_budget: 150,
      days: 5,
      cities: [{ key: '101', name: 'Ghaziabad', region: 'Uttar Pradesh' }],
      age_min: 18,
      age_max: 45,
    });
    expect(postKey(boostablePost())).toBe('acc1|m1');
  });
});

const renderForm = (onSubmit = vi.fn(), mocks: Parameters<typeof renderWithProviders>[1] = {}) => {
  renderWithProviders(
    <BoostPostForm
      posts={[boostablePost(), boostablePost({ media_id: 'm2', caption: '' })]}
      currency="INR"
      dailyCap={200}
      submitting={false}
      onSubmit={onSubmit}
    />,
    mocks
  );
  return onSubmit;
};

const cityMock = (result: object) => ({
  request: { query: SOCIAL_BOOST_CITIES, variables: { q: 'gh' } },
  result,
});

const pickPost = (name: RegExp) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Post$/ }));
  fireEvent.click(screen.getByRole('option', { name }));
};

/** Focused first, as a person typing is: an unfocused Autocomplete clears what was typed. */
const typeCity = (value: string) => {
  const city = screen.getByRole('combobox', { name: /Cities/ });
  fireEvent.focus(city);
  fireEvent.change(city, { target: { value } });
  return city;
};

describe('boost post form', () => {
  it('sends the picked post and city, with the total said first', async () => {
    const onSubmit = renderForm(vi.fn(), { mocks: [cityMock({ data: { socialBoostCities: [CITY] } })] });
    expect(screen.getByText(/Total: ₹450/)).toBeInTheDocument();

    pickPost(/Earn with Duncit · duncit\._/);
    const city = typeCity('gh');
    fireEvent.click(await screen.findByRole('option', { name: 'Ghaziabad, Uttar Pradesh' }));
    fireEvent.blur(city);
    fireEvent.click(screen.getByRole('button', { name: /Create/ }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ post: 'acc1|m1', daily_budget: 150, days: 3 });
    expect(onSubmit.mock.calls[0][0].cities).toEqual([expect.objectContaining({ key: '101' })]);
  });

  it('names a post by its link when it has no text', () => {
    renderForm();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Post$/ }));
    expect(screen.getByRole('option', { name: /https:\/\/www\.instagram\.com\/p\/abc\/ · duncit/ })).toBeInTheDocument();
  });

  it('refuses to send an unfinished form and hides the total', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: /Number of days/ }), { target: { value: '' } });
    expect(screen.queryByText(/Total:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Create/ }));
    expect(await screen.findByText('Pick at least one city')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says what Meta answered when the city search fails', async () => {
    renderForm(vi.fn(), { mocks: [cityMock({ errors: [new GraphQLError('Token expired')] })] });
    typeCity('gh');
    expect(await screen.findByText('Token expired')).toBeInTheDocument();
  });
});
