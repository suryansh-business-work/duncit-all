import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import {
  blankCreatePodForm,
  type CreatePodForm,
  type CreatePodFormValues,
} from '@/components/create-pod/create-pod.types';
import { DateTimeField } from '@/components/create-pod/DateTimeField';
import { PodMinAdvanceContext } from '@/components/create-pod/PodMinAdvance';
import { PodScheduleFields } from '@/components/create-pod/PodScheduleFields';
import { BookingGuestFields } from '@/components/create-pod/steps/VenueSlotStep/BookingGuestFields';
import { PodSpotsField } from '@/components/create-pod/steps/PodSpotsField';
import { VirtualMeetingFields } from '@/components/create-pod/VirtualMeetingFields';
import type { PodMinAdvance } from '@/hooks/usePodMinAdvance';
import { renderWithProviders } from '@/utils/test-utils';

/** Draws `children` over a real form and reads its values back as text. */
function Harness({
  values,
  children,
}: Readonly<{
  values: Partial<CreatePodFormValues>;
  children: (form: CreatePodForm) => ReactNode;
}>) {
  const form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, ...values },
  });
  return (
    <>
      {children(form)}
      <Text testID="pets">{String(form.watch('venue_booking_pets'))}</Text>
    </>
  );
}

const show = (values: Partial<CreatePodFormValues>, children: (form: CreatePodForm) => ReactNode) =>
  renderWithProviders(<Harness values={values}>{children}</Harness>);

describe('PodScheduleFields', () => {
  it('blocks every day before the host’s first allowed start', () => {
    const startMs = Date.now() + 3 * 24 * 3_600_000;
    show({}, (form) => (
      <PodMinAdvanceContext.Provider value={{ days: 3, startMs } as PodMinAdvance}>
        <PodScheduleFields control={form.control} startDateTime={null} duration={null} />
      </PodMinAdvanceContext.Provider>
    ));
    const [start] = screen.UNSAFE_getAllByType(DateTimeField);
    expect(start?.props.minDateTime.getTime()).toBe(startMs);
    expect(screen.getByTestId('create-pod-min-advance-note')).toBeOnTheScreen();
  });
});

describe('VirtualMeetingFields', () => {
  it('draws no platform as picked while a stored pod has none', () => {
    show({ meeting_platform: undefined }, (form) => (
      <VirtualMeetingFields control={form.control} startDateTime={null} duration={null} />
    ));
    expect(screen.getByTestId('field-meeting_url')).toBeOnTheScreen();
  });
});

describe('PodSpotsField', () => {
  const fixed = { min: 4, max: 4, slidable: false };

  it('fixes the spots when a Duncit venue leaves no room to choose', () => {
    show({ pod_mode: 'PHYSICAL', venue_source: 'DUNCIT', no_of_spots_text: '4' }, (form) => (
      <PodSpotsField form={form} spots={fixed} />
    ));
    expect(screen.getByTestId('create-pod-spots-readonly')).toHaveTextContent('4');
  });

  it('leaves them to the host at their own venue', () => {
    show({ pod_mode: 'PHYSICAL', venue_source: 'OWN', no_of_spots_text: '4' }, (form) => (
      <PodSpotsField form={form} spots={fixed} />
    ));
    expect(screen.queryByTestId('create-pod-spots-readonly')).toBeNull();
  });
});

describe('BookingGuestFields', () => {
  it('records that pets are coming', async () => {
    show({ no_of_spots_text: '6' }, (form) => (
      <BookingGuestFields form={form} spots={{ min: 2, max: 10, slidable: true }} minGuests={0} />
    ));
    expect(screen.getByTestId('pets')).toHaveTextContent('false');
    fireEvent.press(screen.getByTestId('create-pod-booking-more-toggle'));
    await act(async () => {
      fireEvent(screen.getByTestId('create-pod-booking-pets-switch'), 'valueChange', true);
    });
    expect(screen.getByTestId('pets')).toHaveTextContent('true');
  });
});
