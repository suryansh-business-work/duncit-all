import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import VenueRegistration, { type VenueRegistrationProps } from '../src/VenueRegistration';
import { MY_VENUE, REGISTRATION_CONFIG } from '../src/queries';
import { sectionConfig } from './sections/sectionHarness';
import { shapeOf } from './doc-shape';
import { renderWithProviders } from './render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from './scripted-link';

/** The form and the publish card have their own suites; they print what this page hands them. */
vi.mock('../src/register-venue', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  RegisterVenueForm: (props: {
    venue: { id: string } | null;
    mode: string;
    account: { name: string; email: string };
    config: { capacity_item_limit: number; venue_types: string[] };
    locations: unknown[];
    onPersisted: () => void;
    onSubmitted: (id: string) => void;
    intro?: ReactNode;
  }) => (
    <section data-testid="stub-form">
      <p data-testid="form-intro">{props.intro}</p>
      <output data-testid="form-props">
        {JSON.stringify({
          venue: props.venue?.id ?? null,
          mode: props.mode,
          account: props.account,
          limit: props.config.capacity_item_limit,
          types: props.config.venue_types,
          locations: props.locations.length,
        })}
      </output>
      <button type="button" onClick={props.onPersisted}>
        persisted
      </button>
      <button type="button" onClick={() => props.onSubmitted('v9')}>
        submitted
      </button>
    </section>
  ),
}));

vi.mock('@duncit/public-page', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  PublishPageCard: (props: { kind: string; refId: string; title: string }) => (
    <div data-testid="publish-card">{`${props.kind}:${props.refId}:${props.title}`}</div>
  ),
}));

beforeEach(() => {
  globalThis.localStorage.clear();
});
afterEach(cleanup);

const venueRecord = (over: Record<string, unknown> = {}) => ({
  __typename: 'Venue',
  id: 'v1',
  status: 'DRAFT',
  venue_name: 'Cafe Mocha',
  reviewer_notes: null,
  ...over,
});

const detail = (venue: Record<string, unknown> | null, me: Record<string, unknown> = {}) =>
  shapeOf(MY_VENUE, {
    me: { full_name: 'Asha Rao', first_name: 'Asha', last_name: 'Rao', email: 'asha@duncit.com', ...me },
    myVenue: venue,
    locations: [{ id: 'loc-1' }, { id: 'loc-2' }],
  });

const onSubmitted = vi.fn();

const mount = (
  props: Pick<VenueRegistrationProps, 'venueId' | 'current' | 'intro'>,
  data: ReturnType<typeof detail>,
  answers: Record<string, ScriptedAnswer> = {},
  sent: SentOperation[] = [],
) =>
  renderWithProviders(
    <VenueRegistration
      {...props}
      header={({ title, status }) => (
        <header>
          <h1>{title}</h1>
          {status && <span>{status}</span>}
        </header>
      )}
      onSubmitted={onSubmitted}
    />,
    {
    link: scriptedLink(
      {
        MyVenue: data,
        VenueRegistrationConfig: shapeOf(REGISTRATION_CONFIG, { venueRegistrationConfig: sectionConfig }),
        ...answers,
      },
      sent,
    ),
    },
  );

const formProps = async () => JSON.parse((await screen.findByTestId('form-props')).textContent ?? '{}');

describe('VenueRegistration', () => {
  it('hands the form the line on how to fill it, for under its section tabs', async () => {
    mount({ intro: 'Complete each section.' }, detail(null));
    expect(await screen.findByTestId('form-intro')).toHaveTextContent('Complete each section.');
  });

  it('shows a spinner while the venue or the registration config loads', async () => {
    mount({}, detail(null), { MyVenue: STAY_PENDING });
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    expect(screen.queryByTestId('stub-form')).toBeNull();
  });

  it('opens a blank registration when the partner has no open draft', async () => {
    mount({}, detail(null, { full_name: '', first_name: 'Asha', last_name: 'Rao' }));
    expect(await formProps()).toMatchObject({
      venue: null,
      mode: 'register',
      account: { name: 'Asha Rao', email: 'asha@duncit.com' },
      limit: sectionConfig.capacity_item_limit,
      types: sectionConfig.venue_types,
      locations: 2,
    });
    expect(screen.getByText('Register your venue')).toBeTruthy();
    expect(screen.queryByTestId('publish-card')).toBeNull();
  });

  it('resumes an open draft, under its own name', async () => {
    mount({}, detail(venueRecord()));
    expect(await formProps()).toMatchObject({ venue: 'v1', mode: 'register' });
    expect(screen.getByRole('heading', { name: 'Cafe Mocha' })).toBeTruthy();
    expect(screen.getByText('DRAFT')).toBeTruthy();
  });

  it('calls a resumed draft that has no name yet Your venue', async () => {
    mount({}, detail(venueRecord({ venue_name: null })));
    await formProps();
    expect(screen.getByRole('heading', { name: 'Your venue' })).toBeTruthy();
  });

  it('does not reopen an approved venue for a new application — that registration is finished', async () => {
    mount({}, detail(venueRecord({ status: 'APPROVED' })));
    expect(await formProps()).toMatchObject({ venue: null, mode: 'register' });
    expect(screen.queryByText('APPROVED')).toBeNull();
  });

  it('opens an approved venue for the edits that stay allowed, and offers its public page', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord({ status: 'APPROVED' })));
    expect(await formProps()).toMatchObject({ venue: 'v1', mode: 'edit-approved' });
    expect(screen.getByText('APPROVED')).toBeTruthy();
    expect(screen.getByText(/Type, capacity, hours, amenities and food are set up from Venue Options/)).toBeTruthy();
    expect(screen.getByTestId('publish-card').textContent).toBe('VENUE:v1:Cafe Mocha');
  });

  it('offers the public page an approved venue with no name under an empty title', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord({ status: 'APPROVED', venue_name: null })));
    await formProps();
    expect(screen.getByTestId('publish-card').textContent).toBe('VENUE:v1:');
  });

  it('shows a venue under review read-only and says so', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord({ status: 'SUBMITTED' })));
    expect(await formProps()).toMatchObject({ mode: 'view' });
    expect(screen.getByRole('alert').textContent).toContain('Application under review');
  });

  it('shows the reviewer’s notes on a rejected venue, which can be edited and resubmitted', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord({ status: 'REJECTED', reviewer_notes: 'Photos are blurry' })));
    expect(await formProps()).toMatchObject({ mode: 'register' });
    expect(screen.getByText(/Rejected: Photos are blurry Update and resubmit\./)).toBeTruthy();
  });

  it('points a rejected venue with no notes at the notes', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord({ status: 'REJECTED', reviewer_notes: null })));
    await formProps();
    expect(screen.getByText(/Rejected: See notes\. Update and resubmit\./)).toBeTruthy();
  });

  it('always opens the current venue, even a finished one', async () => {
    mount({ current: true }, detail(venueRecord({ status: 'APPROVED' })));
    expect(await formProps()).toMatchObject({ venue: 'v1', mode: 'edit-approved' });
  });

  it('says a venue that is not the partner’s was not found and shows no form', async () => {
    mount({ venueId: 'other' }, detail(null));
    expect(await screen.findByText('This venue registration was not found in your account.')).toBeTruthy();
    expect(screen.queryByTestId('stub-form')).toBeNull();
  });

  it('opens with an empty config when the registration config cannot be read', async () => {
    mount({}, detail(null), { VenueRegistrationConfig: new Error('config down') });
    expect(await formProps()).toMatchObject({ limit: 50, types: [] });
  });

  it('still opens a blank form, with no account details, when the venue cannot be read', async () => {
    mount({}, detail(null), { MyVenue: new Error('venue down') });
    expect(await formProps()).toMatchObject({ venue: null, account: { name: '', email: '' }, locations: 0 });
  });

  it('re-reads the venue after the form saves a section', async () => {
    const sent: SentOperation[] = [];
    mount({ venueId: 'v1' }, detail(venueRecord()), {}, sent);
    await formProps();
    const reads = () => sent.filter((op) => op.name === 'MyVenue').length;
    const before = reads();
    fireEvent.click(screen.getByRole('button', { name: 'persisted' }));
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
  });

  it('hands the submitted venue to the page that mounts it', async () => {
    mount({ venueId: 'v1' }, detail(venueRecord()));
    await formProps();
    fireEvent.click(screen.getByRole('button', { name: 'submitted' }));
    expect(onSubmitted).toHaveBeenCalledWith('v9');
  });
});
