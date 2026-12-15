import { screen } from '@testing-library/react-native';

import { FieldErrorContext, createFieldErrorRegistry } from '@/components/Field';
import { SlotPicker } from '@/components/create-pod/SlotPicker';
import { VenueSpaceCard } from '@/components/create-pod/steps/VenueSlotStep/VenueSpaceCard';
import type { CreatePodSlot, CreatePodVenue } from '@/components/create-pod/create-pod.types';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * "Show me" can only scroll to an error line that joined the form's registry, so
 * every line that can hold a step back has to — not just the ones under a Field.
 */
const tracked = () => {
  const registry = createFieldErrorRegistry();
  return { registry, add: jest.spyOn(registry, 'add') };
};

const slot = {
  id: 's1',
  start_at: '2030-05-10T10:00:00.000Z',
  end_at: '2030-05-10T12:00:00.000Z',
  whole_day: false,
  price: 400,
} as CreatePodSlot;

describe('the booking calendar error', () => {
  const picker = (
    registry: ReturnType<typeof tracked>['registry'],
    slots: CreatePodSlot[],
    error?: string,
  ) => (
    <FieldErrorContext.Provider value={registry}>
      <SlotPicker
        slots={slots}
        loading={false}
        selectedSlotId=""
        onPick={jest.fn()}
        error={error}
      />
    </FieldErrorContext.Provider>
  );

  it.each([
    ['under the times', [slot]],
    ['with no times to show', []],
  ])('is a place Show me can reach, %s', (_where, slots) => {
    const { registry, add } = tracked();
    renderWithProviders(picker(registry, slots, 'Pick a time'));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a time');
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('registers nothing while there is no error', () => {
    const { registry, add } = tracked();
    renderWithProviders(picker(registry, [slot]));
    expect(add).not.toHaveBeenCalled();
  });
});

describe('the space and capacity error', () => {
  const card = (registry: ReturnType<typeof tracked>['registry'], spaceError?: string) => (
    <FieldErrorContext.Provider value={registry}>
      <VenueSpaceCard
        venue={{ id: 'v1', venue_type: 'Cafe', capacity: 20 } as CreatePodVenue}
        spaces={[]}
        spaceLabel=""
        spaceError={spaceError}
        onPick={jest.fn()}
      />
    </FieldErrorContext.Provider>
  );

  it('is a place Show me can reach', () => {
    const { registry, add } = tracked();
    renderWithProviders(card(registry, 'Pick a space'));
    expect(screen.getByTestId('create-pod-space-error')).toHaveTextContent('Pick a space');
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('shows the plain hint, registering nothing, while the space is fine', () => {
    const { registry, add } = tracked();
    renderWithProviders(card(registry));
    expect(screen.queryByTestId('create-pod-space-error')).toBeNull();
    expect(add).not.toHaveBeenCalled();
  });
});
