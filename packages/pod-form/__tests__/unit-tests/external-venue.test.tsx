/** Editing a pod at an external venue: the edit books no Duncit venue and asks for none. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildPodInput, podToFormValues } from '../../src/build-input';
import { fallbackT } from '../../src/i18n/useTranslation';
import { makePodSchema } from '../../src/schema';
import WhenWhereSection from '../../src/sections/WhenWhereSection';
import { blankPodFormValues, type PodFormConfig, type PodFormValues } from '../../src/types';
import { Harness, makeData } from './helpers';

vi.mock('@apollo/client', () => ({ gql: (s: TemplateStringsArray) => s.join('') }));
vi.mock('@apollo/client/react', () => ({ useQuery: () => ({ data: undefined, loading: false }) }));
// The picker itself needs the console's date localisation, which is not what this spec is about.
vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label }: { label?: string }) => <span>{label}</span>,
}));

const config: PodFormConfig = {
  showHosts: false,
  showLocationZone: false,
  showVenueSlot: true,
  showPlaceCharges: false,
  showInventory: false,
  showFinance: false,
  showIsActive: false,
  showProducts: false,
  showReel: false,
};

const values = (over: Partial<PodFormValues> = {}): PodFormValues => ({
  ...blankPodFormValues,
  pod_mode: 'PHYSICAL',
  host_venue_name: 'Chai Courtyard',
  ...over,
});

const venueIssue = (form: PodFormValues) =>
  makePodSchema(config, fallbackT)
    .safeParse(form)
    .error?.issues.some((issue) => issue.path.join('.') === 'venue_id') ?? false;

describe('a pod at an external venue in the pod editor', () => {
  it('reads the venue’s name off the pod', () => {
    const row = { pod_mode: 'PHYSICAL', host_venue: { name: 'Chai Courtyard' } } as never;
    expect(podToFormValues(row).host_venue_name).toBe('Chai Courtyard');
    expect(podToFormValues({ pod_mode: 'PHYSICAL' } as never).host_venue_name).toBe('');
  });

  it('is not asked for a Duncit venue, and sends none', () => {
    expect(venueIssue(values())).toBe(false);
    expect(venueIssue(values({ host_venue_name: '' }))).toBe(true);

    const input = buildPodInput(values(), { draft: false, config });
    expect(input).not.toHaveProperty('venue_id');
    expect(input).not.toHaveProperty('venue_slot_id');
  });

  it('books a Duncit venue once one is picked', () => {
    const input = buildPodInput(values({ venue_id: 'v1' }), { draft: false, config });
    expect(input).toMatchObject({ venue_id: 'v1' });
  });

  it('says where the pod is until a Duncit venue is picked', () => {
    const show = (defaults: Partial<PodFormValues>) =>
      render(
        <Harness data={makeData()} defaultValues={defaults}>
          <WhenWhereSection />
        </Harness>,
      );
    const first = show({ pod_mode: 'PHYSICAL', host_venue_name: 'Chai Courtyard' });
    expect(screen.getByTestId('pod-form-host-venue')).toHaveTextContent('Chai Courtyard');
    first.unmount();

    show({ pod_mode: 'PHYSICAL' });
    expect(screen.queryByTestId('pod-form-host-venue')).not.toBeInTheDocument();
  });
});
