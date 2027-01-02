/**
 * Where & when: which parts each pod gets. Guests are picked with the venue
 * offer, so a pod that sends none sizes itself here.
 */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import type { CreatePodScreen } from '@duncit/utils';

import WhereWhenStep from '../WhereWhenStep';
import { CreatePodScreenContext } from '../../ScreenGate';
import { blankCreatePodForm, type CreatePodFormValues } from '../../create-pod.types';

vi.mock('../LocationClubStep', () => ({ default: () => <div data-testid="place-part" /> }));
vi.mock('../VenueSlotStep', () => ({ default: () => <div data-testid="venue-part" /> }));
vi.mock('../PodSpotsField', () => ({ default: () => <div data-testid="spots-part" /> }));

function Harness({ values }: Readonly<{ values: Partial<CreatePodFormValues> }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, ...values } });
  return (
    <WhereWhenStep
      form={form}
      clubs={[]}
      cityClubs={[]}
      locations={[]}
      venues={[]}
      clubVenueIds={new Set()}
      venueNotice="NONE"
      spots={{ min: 1, max: 40, slidable: true }}
      offerMinGuests={0}
    />
  );
}

const draw = (values: Partial<CreatePodFormValues>, on: CreatePodScreen | null = null) =>
  render(
    <CreatePodScreenContext.Provider value={on}>
      <Harness values={values} />
    </CreatePodScreenContext.Provider>,
  );

const parts = () =>
  ['place-part', 'venue-part', 'spots-part'].filter((id) => screen.queryByTestId(id) !== null);

const booked = { pod_mode: 'PHYSICAL', club_id: 'club-1' } as const;

describe('WhereWhenStep', () => {
  it('waits for a club before listing a physical pod’s venues', () => {
    draw({ pod_mode: 'PHYSICAL', club_id: '' });
    expect(parts()).toEqual(['place-part']);
  });

  it.each([
    ['a pod sending its venue an offer', booked, ['place-part', 'venue-part']],
    ['a pod at an external venue', { ...booked, venue_source: 'OWN' }, ['place-part', 'venue-part', 'spots-part']],
    ['a Pod Request’s pod', { ...booked, partner_request_id: 'req-1' }, ['place-part', 'venue-part', 'spots-part']],
    ['a virtual pod', { pod_mode: 'VIRTUAL', club_id: '' }, ['place-part', 'venue-part', 'spots-part']],
  ] as const)('sizes %s in the right place', (_, values, expected) => {
    draw(values);
    expect(parts()).toEqual(expected);
  });

  it.each([
    ['place', ['place-part']],
    ['venue', ['venue-part']],
    ['time', ['venue-part', 'spots-part']],
  ] as const)('draws only the %s screen’s parts', (on, expected) => {
    draw({ ...booked, venue_source: 'OWN' }, on);
    expect(parts()).toEqual(expected);
  });
});
