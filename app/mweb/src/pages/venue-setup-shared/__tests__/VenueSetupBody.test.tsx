import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { logs } from '@duncit/logs';
import VenueSetupBody, { type LoadedSetup } from '../VenueSetupBody';
import { VENUE_ID, configErrorMock, configMock, saveMock, setupConfig, setupVenue, venueErrorMock, venueMock } from './fixtures';

const mount = (mocks: MockedResponse[], probe: (setup: LoadedSetup) => void = () => undefined) =>
  render(
    <MockedProvider mocks={mocks}>
      <VenueSetupBody venueId={VENUE_ID} testId="body">
        {(setup) => {
          probe(setup);
          return <p data-testid="body-ready">{setup.venue.amenities.join()}</p>;
        }}
      </VenueSetupBody>
    </MockedProvider>,
  );

describe('VenueSetupBody', () => {
  it('shows a loader until the venue and the catalogue arrive', () => {
    mount([venueMock(setupVenue(), 60_000), configMock()]);
    expect(screen.getByTestId('body-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('body-ready')).toBeNull();
  });

  it('draws the card for the loaded venue and catalogue', async () => {
    let seen: LoadedSetup | undefined;
    mount([venueMock(), configMock()], (setup) => (seen = setup));
    expect(await screen.findByTestId('body-ready')).toHaveTextContent('Wi-Fi');
    expect(seen?.config.amenities).toEqual(['Wi-Fi', 'Parking']);
  });

  it('says the server’s reason when the venue cannot be read, and reads again on Try again', async () => {
    mount([venueErrorMock('Not your venue'), configMock(), venueMock()]);
    expect(await screen.findByTestId('body-load-error')).toHaveTextContent('Not your venue');
    fireEvent.click(screen.getByTestId('body-retry'));
    expect(await screen.findByTestId('body-ready')).toBeInTheDocument();
  });

  it('keeps the loader while only the catalogue is still on its way', async () => {
    mount([venueMock(), configMock(setupConfig(), 60_000)]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByTestId('body-loading')).toBeInTheDocument();
  });

  it('says the server’s reason when the catalogue cannot be read', async () => {
    mount([venueMock(), configErrorMock('Catalogue unavailable')]);
    expect(await screen.findByTestId('body-load-error')).toHaveTextContent('Catalogue unavailable');
  });

  it('says the venue could not be loaded when there is no such venue', async () => {
    mount([venueMock(null), configMock()]);
    expect(await screen.findByTestId('body-load-error')).toHaveTextContent('Could not load this venue. Try again.');
  });

  it('saves only what the card sends, then reads the venue again', async () => {
    const sent: unknown[] = [];
    let seen: LoadedSetup | undefined;
    mount([venueMock(), configMock(), saveMock(sent), venueMock(setupVenue({ amenities: ['Parking'] }))], (setup) => (seen = setup));
    await screen.findByTestId('body-ready');
    await seen?.save({ amenities: ['Parking'] });
    expect(sent).toEqual([{ amenities: ['Parking'] }]);
    await waitFor(() => expect(screen.getByTestId('body-ready')).toHaveTextContent('Parking'));
  });

  it('logs a refused save and hands the refusal to the card', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    let seen: LoadedSetup | undefined;
    mount([venueMock(), configMock(), saveMock([], 'Venue is under review')], (setup) => (seen = setup));
    await screen.findByTestId('body-ready');
    await expect(seen?.save({ amenities: [] })).rejects.toThrow('Venue is under review');
    expect(warn).toHaveBeenCalledWith('venueSetup', 'save', expect.objectContaining({ venue_id: VENUE_ID }));
    warn.mockRestore();
  });
});
