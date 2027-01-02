/**
 * Where & when at an external venue: the venue step hands over to the venue's
 * own details and a hand-picked window, each on its own screen.
 */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import type { CreatePodScreen } from '@duncit/utils';

import VenueSlotStep from '../VenueSlotStep';
import { CreatePodScreenContext } from '../../ScreenGate';
import { blankCreatePodForm, type CreatePodFormValues } from '../../create-pod.types';

vi.mock('../../own-venue/VenueSourceChoice', () => ({ default: () => <div data-testid="source-choice" /> }));
vi.mock('../../own-venue/OwnVenueFields', () => ({ default: () => <div data-testid="venue-fields" /> }));
vi.mock('../../PodScheduleFields', () => ({ default: () => <div data-testid="schedule-fields" /> }));
vi.mock('../../VenuePicker', () => ({ default: () => <div data-testid="venue-picker" /> }));

interface Props {
  values?: Partial<CreatePodFormValues>;
  venueLocked?: boolean;
}

function Harness({ values, venueLocked }: Readonly<Props>) {
  const form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', ...values },
  });
  return (
    <VenueSlotStep
      form={form}
      venues={[]}
      clubVenueIds={new Set()}
      venueNotice="NONE"
      spots={{ min: 1, max: 40, slidable: true }}
      venueLocked={venueLocked}
    />
  );
}

const draw = (props: Props, on: CreatePodScreen | null = null) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
      <CreatePodScreenContext.Provider value={on}>
        <Harness {...props} />
      </CreatePodScreenContext.Provider>
    </MockedProvider>,
  );

const shown = (id: string) => screen.queryByTestId(id) !== null;
const parts = () => ['source-choice', 'venue-fields', 'schedule-fields', 'venue-picker'].filter(shown);

describe('VenueSlotStep at an external venue', () => {
  it('asks for the venue’s details and its window instead of a Duncit venue', () => {
    draw({ values: { venue_source: 'OWN' } });
    expect(screen.getByTestId('create-pod-own-venue-step')).toBeInTheDocument();
    expect(screen.queryByTestId('create-pod-venue-slot-step')).not.toBeInTheDocument();
    expect(parts()).toEqual(['source-choice', 'venue-fields', 'schedule-fields']);
  });

  it('keeps the details on the venue screen and the window on the time screen', () => {
    const venue = draw({ values: { venue_source: 'OWN' } }, 'venue');
    expect(parts()).toEqual(['source-choice', 'venue-fields']);
    venue.unmount();
    draw({ values: { venue_source: 'OWN' } }, 'time');
    expect(parts()).toEqual(['schedule-fields']);
  });
});

describe('VenueSlotStep offering the external venue', () => {
  it('offers the choice beside the Duncit venues', () => {
    draw({});
    expect(parts()).toEqual(['source-choice', 'venue-picker']);
  });

  it.each([
    ['a venue picked from Venue Details', { venueLocked: true }],
    ['a Pod Request’s pod', { values: { partner_request_id: 'req-1' } }],
  ] as const)('offers no choice on %s', (_, props) => {
    draw(props);
    expect(parts()).toEqual(['venue-picker']);
  });
});
