import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { VenueFeatures, useHiddenVenueFlags } from '../../src/features';
import { MY_HIDDEN_VENUE_OPTIONS, SET_MY_VENUE_OPTION } from '../../src/features/features.documents';

const OWNER = ['VENUE_OWNER'];
const stored = (...keys: string[]): MockedResponse => ({
  request: { query: MY_HIDDEN_VENUE_OPTIONS },
  result: { data: { myHiddenVenueOptions: keys } },
});
const save = (sent: unknown[], answer: string[] | GraphQLError): MockedResponse => ({
  request: { query: SET_MY_VENUE_OPTION, variables: () => true },
  result: (variables) => {
    sent.push(variables);
    return answer instanceof GraphQLError ? { errors: [answer] } : { data: { setMyVenueOption: answer } };
  },
});

/** The menu beside the page, as a sidebar would be. */
function Menu({ roles }: Readonly<{ roles?: readonly string[] | null }>) {
  return <output data-testid="menu">{useHiddenVenueFlags(roles).map((flag) => flag.key).join(',')}</output>;
}

const mount = (mocks: MockedResponse[], over: Partial<Parameters<typeof VenueFeatures>[0]> = {}) => {
  const onError = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <>
        <Menu roles={OWNER} />
        <VenueFeatures roles={OWNER} autoPods onError={onError} {...over} />
      </>
    </MockedProvider>,
  );
  return { onError };
};
const row = async (key: string) => within(await screen.findByTestId(`venue-feature-${key}`));

describe('VenueFeatures', () => {
  it('waits, then lists the menu in its groups with each switch as stored', async () => {
    mount([stored('banners')]);
    expect(screen.getByTestId('venue-features-loading')).toBeInTheDocument();
    expect((await row('banners')).getByRole('switch', { name: 'Banners' })).not.toBeChecked();
    expect((await row('food-menu')).getByRole('switch')).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Food' })).toBeInTheDocument();
  });

  it('titles the same groups and switches in the member look', async () => {
    mount([stored('banners')], { appearance: 'member' });
    expect((await row('banners')).getByRole('switch', { name: 'Banners' })).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 2, name: 'Food' })).toBeInTheDocument();
  });

  it('keeps what a venue cannot run without on, and says so', async () => {
    mount([stored()]);
    const withdrawal = await row('withdrawal');
    expect(withdrawal.getByText('Always on')).toBeInTheDocument();
    expect(withdrawal.getByRole('switch')).toBeChecked();
    expect(withdrawal.getByRole('switch')).toBeDisabled();
  });

  it('names the plan a Venue Smart feature comes with', async () => {
    mount([stored()], { flags: [{ key: VENUE_SMART_FLAGS.POS, enabled: true }] });
    expect((await row('smart-pos')).getByText('Comes with Smart')).toBeInTheDocument();
  });

  it('switches a page off, and it leaves the menu at once', async () => {
    const sent: unknown[] = [];
    mount([stored(), save(sent, ['food-menu'])]);
    fireEvent.click((await row('food-menu')).getByRole('switch'));
    await waitFor(() => expect(screen.getByTestId('menu')).toHaveTextContent('studio_venue_food_menu'));
    expect(sent).toEqual([{ option_key: 'food-menu', shown: false }]);
    expect((await row('food-menu')).getByRole('switch')).not.toBeChecked();
  });

  it('shows the refusal and leaves the switch where it was', async () => {
    const { onError } = mount([stored(), save([], new GraphQLError('Access Denied'))]);
    fireEvent.click((await row('nearby')).getByRole('switch'));
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(onError).toHaveBeenCalledTimes(1);
    expect((await row('nearby')).getByRole('switch')).toBeChecked();
  });

  it('has its own words when the refusal has none', async () => {
    mount([stored(), save([], new GraphQLError(''))]);
    fireEvent.click((await row('nearby')).getByRole('switch'));
    expect(await screen.findByText('Could not save. Try again.')).toBeInTheDocument();
  });

  it('leaves the menu alone when the server answers with nothing', async () => {
    mount([stored('banners'), { request: { query: SET_MY_VENUE_OPTION, variables: () => true }, result: { data: null } }]);
    fireEvent.click((await row('nearby')).getByRole('switch'));
    await waitFor(async () => expect((await row('nearby')).getByRole('switch')).toBeEnabled());
    expect(screen.getByTestId('menu')).toHaveTextContent('studio_venue_banners');
  });

  it('says when it could not be read, hides nothing meanwhile, and reads again on Try again', async () => {
    const down: MockedResponse = { request: { query: MY_HIDDEN_VENUE_OPTIONS }, result: { errors: [new GraphQLError('offline')] } };
    const { onError } = mount([down, down, stored('banners')]);
    expect(await screen.findByText('Could not load your features. Try again.')).toBeInTheDocument();
    expect(screen.getByTestId('menu')).toHaveTextContent('');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await row('banners')).getByRole('switch')).not.toBeChecked();
  });
});

describe('useHiddenVenueFlags', () => {
  it.each([[['HOST']], [undefined], [null]])('asks nothing for roles %j', async (roles) => {
    const asked = vi.fn(() => ({ data: { myHiddenVenueOptions: ['banners'] } }));
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[{ request: { query: MY_HIDDEN_VENUE_OPTIONS }, result: asked }]}>
        <Menu roles={roles} />
      </MockedProvider>,
    );
    await new Promise((done) => setTimeout(done, 20));
    expect(asked).not.toHaveBeenCalled();
    expect(screen.getByTestId('menu')).toHaveTextContent('');
  });
});
