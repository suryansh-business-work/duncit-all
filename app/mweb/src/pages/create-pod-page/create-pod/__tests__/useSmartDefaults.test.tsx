/** One-answer choices are made for the host, but never a Duncit venue for a pod at their own. */
import { renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { useSmartDefaults } from '../CreatePodStepper/useSmartDefaults';
import {
  blankCreatePodForm,
  type CreatePodClub,
  type CreatePodFormValues,
  type CreatePodLocation,
  type CreatePodVenue,
} from '../create-pod.types';

const venue = { id: 'v1', location_id: 'l1', capacity: 25, capacity_items: [] } as unknown as CreatePodVenue;
const club = { id: 'c1' } as unknown as CreatePodClub;

const run = (values: Partial<CreatePodFormValues>, locations: CreatePodLocation[] = []) =>
  renderHook(() => {
    const form = useForm<CreatePodFormValues>({
      defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', location_id: 'l1', ...values },
    });
    useSmartDefaults(form, { clubs: [club], cityClubs: [], locations, venues: [venue], clubVenueIds: new Set(['v1']) });
    return form;
  }).result.current;

describe('useSmartDefaults', () => {
  it('picks the sole club, its sole venue and that venue’s capacity', () => {
    const form = run({ venue_source: 'DUNCIT' });
    expect(form.getValues('club_id')).toBe('c1');
    expect(form.getValues('venue_id')).toBe('v1');
    expect(Number(form.getValues('no_of_spots'))).toBe(25);
  });

  it('books no Duncit venue for a pod at the host’s own venue', () => {
    const form = run({ venue_source: 'OWN' });
    expect(form.getValues('club_id')).toBe('c1');
    expect(form.getValues('venue_id')).toBe('');
    expect(form.getValues('venue_space_label')).toBe(blankCreatePodForm.venue_space_label);
  });

  it('waits for a locality before picking a club where the city has localities', () => {
    const zoned = { id: 'l1', location_zones: [{ zone_name: 'Gomti Nagar' }] } as unknown as CreatePodLocation;
    const form = run({}, [zoned]);
    expect(form.getValues('club_id')).toBe('');
    expect(form.getValues('venue_id')).toBe('');
  });
});
