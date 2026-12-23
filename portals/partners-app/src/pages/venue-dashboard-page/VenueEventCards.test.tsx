import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import VenueEventCards from './VenueEventCards';
import { renderWithProviders } from '../../__tests__/render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../../__tests__/groupC-link';

afterEach(cleanup);

const answer = (events_conducted: number, upcoming: number, ongoing: number) => ({
  venuePodsSummary: { __typename: 'VenuePodSummary', events_conducted, upcoming, ongoing },
});
const mount = (venueId: string | null, scripted: ScriptedAnswer, sent: SentOperation[] = []) =>
  renderWithProviders(<VenueEventCards venueId={venueId} />, {
    link: scriptedLink({ VenueEventFigures: scripted }, sent),
  });
const card = (key: string) => screen.getByTestId(`venue-events-${key}`).textContent;

describe('VenueEventCards', () => {
  it('prints the server figures of the picked venue', async () => {
    const sent: SentOperation[] = [];
    mount('v1', answer(12, 3, 1), sent);
    await waitFor(() => expect(card('conducted')).toContain('12'));
    expect(card('upcoming')).toContain('Upcoming3');
    expect(card('live')).toContain('Live now1');
    expect(sent.find((op) => op.name === 'VenueEventFigures')?.variables).toEqual({ venue_id: 'v1' });
  });

  it('shows zeros for a new venue, and no figure before the server answers', async () => {
    mount(null, answer(0, 0, 0));
    expect(card('conducted')).not.toContain('0');
    await waitFor(() => expect(card('conducted')).toContain('Events conducted0'));
    expect(card('upcoming')).toContain('Upcoming0');
    expect(card('live')).toContain('Live now0');
  });

  it('shows the server message, not zeros, when the figures cannot be read', async () => {
    mount('v1', new Error('You do not own this venue'));
    expect(await screen.findByText('You do not own this venue')).toBeTruthy();
    expect(screen.queryByTestId('venue-events-conducted')).toBeNull();
  });
});
