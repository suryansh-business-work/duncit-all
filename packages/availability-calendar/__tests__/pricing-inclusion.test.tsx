import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { GraphQLError } from 'graphql';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { notifySuccess } from '@duncit/dialogs';
import type {
  PricingInclusionFormValues,
  PricingInclusionLevel,
  VenuePricingInclusion,
  VenuePricingInclusionDefaults,
} from '@duncit/utils';
import {
  MY_VENUE_PRICING_INCLUSION,
  MyPricingInclusionCard,
  PricingInclusionFields,
  PricingInclusionForm,
  SET_MY_VENUE_PRICING_INCLUSION,
  SET_VENUE_PRICING_INCLUSION,
  VENUE_PRICING_INCLUSION_DEFAULTS,
  VenuePricingInclusionCard,
  usePricingInclusionDefaults,
} from '../src/pricing-inclusion';

vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<object>()), notifySuccess: vi.fn() }));

const GST = 'Venue GST included in the price';
const COMMISSION = 'Duncit commission included in the price';
const GST_ON = 'On: the offered price already includes the venue’s GST.';
const GST_OFF = 'Off: the venue’s GST is added on top of the offered price.';
const FEE_ON = 'On: Duncit’s commission comes out of the offered price.';
const FEE_OFF = 'Off: Duncit’s commission is added on top of the offered price.';
const SAVE = 'Save pricing';
const LOAD_FAILED = 'Could not load the pricing settings. Please try again.';

const INCLUDED: VenuePricingInclusionDefaults = { gst_inclusive: true, commission_inclusive: true };
const MIXED: VenuePricingInclusionDefaults = { gst_inclusive: false, commission_inclusive: true };
const SETTLED = { timeout: 3000 };

const choice = (follow: boolean, included: boolean) => ({ follow, included });
const switchFor = (name: string) => screen.getByRole('switch', { name });
const save = () => screen.getByRole('button', { name: SAVE });

/** The fields at the form's root, as a level's own form holds them. */
function RootFields(props: Readonly<{ level: PricingInclusionLevel; inherited: VenuePricingInclusionDefaults; values: PricingInclusionFormValues; disabled?: boolean; onSubmit: (v: PricingInclusionFormValues) => void }>) {
  const form = useForm<PricingInclusionFormValues>({ defaultValues: props.values });
  return (
    <form noValidate onSubmit={form.handleSubmit(props.onSubmit)}>
      <PricingInclusionFields control={form.control} level={props.level} inherited={props.inherited} idPrefix="pi" disabled={props.disabled} />
      <button type="submit">Submit</button>
    </form>
  );
}

type Embedded = { venue_name: string; pricing_inclusion: PricingInclusionFormValues };

/** The fields inside a bigger form (a console's venue editor), under `prefix`. */
function EmbeddedFields({ values, onSubmit }: Readonly<{ values: PricingInclusionFormValues; onSubmit: (v: Embedded) => void }>) {
  const form = useForm<Embedded>({ defaultValues: { venue_name: 'Skyline Banquets', pricing_inclusion: values } });
  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <PricingInclusionFields control={form.control} level="VENUE" inherited={INCLUDED} prefix="pricing_inclusion" idPrefix="venue" />
      <button type="submit">Submit</button>
    </form>
  );
}

const submitted = async (onSubmit: ReturnType<typeof vi.fn>, call = 0) => {
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(call + 1));
  return onSubmit.mock.calls[call][0];
};

describe('PricingInclusionFields', () => {
  it('draws both switches in their positions, each with the hint for that position tied to it', () => {
    render(<RootFields level="DEFAULT" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(false, false) }} onSubmit={vi.fn()} />);
    expect(switchFor(GST)).toBeChecked();
    expect(switchFor(GST)).toHaveAccessibleDescription(GST_ON);
    expect(switchFor(COMMISSION)).not.toBeChecked();
    expect(switchFor(COMMISSION)).toHaveAccessibleDescription(FEE_OFF);
    expect(screen.getByTestId('pi-venue_gst_inclusive-hint')).toHaveTextContent(GST_ON);
  });

  it('moves a switch and its hint together, and submits the new position', async () => {
    const onSubmit = vi.fn();
    render(<RootFields level="DEFAULT" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(false, false) }} onSubmit={onSubmit} />);
    fireEvent.click(switchFor(GST));
    fireEvent.click(switchFor(COMMISSION));
    expect(screen.getByTestId('pi-venue_gst_inclusive-hint')).toHaveTextContent(GST_OFF);
    expect(screen.getByTestId('pi-venue_commission_inclusive-hint')).toHaveTextContent(FEE_ON);
    expect(await submitted(onSubmit)).toEqual({ venue_gst_inclusive: choice(false, false), venue_commission_inclusive: choice(false, true) });
  });

  it("offers Finance's defaults nothing to follow", () => {
    render(<RootFields level="DEFAULT" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(false, true) }} onSubmit={vi.fn()} />);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it("names an info button on each switch, whose tip says why the setting exists", async () => {
    render(<RootFields level="DEFAULT" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(false, true) }} onSubmit={vi.fn()} />);
    const infos = screen.getAllByRole('button', { name: 'Why this setting?' });
    expect(infos).toHaveLength(2);
    fireEvent.mouseOver(infos[1]);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Duncit keeps a commission on every venue booking/);
  });

  it("locks a followed venue switch on the default's position, and frees it on its own position once unticked", async () => {
    const onSubmit = vi.fn();
    // The venue's own GST position is "on top", but it follows Finance's "on top" default for GST
    // and "included" for the commission.
    render(<RootFields level="VENUE" inherited={MIXED} values={{ venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(true, false) }} onSubmit={onSubmit} />);
    const followGst = screen.getByRole('checkbox', { name: 'Follow Duncit’s default (on top)' });
    const followFee = screen.getByRole('checkbox', { name: 'Follow Duncit’s default (included)' });
    expect(followGst).toBeChecked();
    expect(followFee).toBeChecked();
    // Each switch shows what it follows, not its stored own position, and cannot move.
    expect(switchFor(GST)).not.toBeChecked();
    expect(switchFor(GST)).toBeDisabled();
    expect(switchFor(GST)).toHaveAccessibleDescription(GST_OFF);
    expect(switchFor(COMMISSION)).toBeChecked();
    expect(switchFor(COMMISSION)).toBeDisabled();

    fireEvent.click(followGst);
    expect(switchFor(GST)).toBeEnabled();
    expect(switchFor(GST)).toBeChecked();
    expect(switchFor(GST)).toHaveAccessibleDescription(GST_ON);
    expect(await submitted(onSubmit)).toEqual({ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(true, false) });
  });

  it("offers a host the venue's setting, naming Finance's default it falls back to", () => {
    render(<RootFields level="HOST" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, false), venue_commission_inclusive: choice(true, true) }} onSubmit={vi.fn()} />);
    expect(screen.getAllByRole('checkbox', { name: 'Follow the venue’s setting (Duncit’s default: included)' })).toHaveLength(2);
    expect(switchFor(GST)).toBeEnabled();
    expect(switchFor(COMMISSION)).toBeDisabled();
  });

  it('locks every switch and follow box when read-only', () => {
    render(<RootFields level="VENUE" inherited={INCLUDED} values={{ venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(true, true) }} disabled onSubmit={vi.fn()} />);
    expect(switchFor(GST)).toBeDisabled();
    expect(switchFor(COMMISSION)).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox')) expect(box).toBeDisabled();
  });

  it('reads and writes its values under the prefix inside a bigger form, leaving the rest alone', async () => {
    const onSubmit = vi.fn();
    render(<EmbeddedFields values={{ venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(false, true) }} onSubmit={onSubmit} />);
    expect(within(screen.getByTestId('venue-switches')).getAllByRole('switch')).toHaveLength(2);
    fireEvent.click(switchFor(COMMISSION));
    expect(await submitted(onSubmit)).toEqual({
      venue_name: 'Skyline Banquets',
      pricing_inclusion: { venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(false, false) },
    });
  });
});

const renderForm = (over: Partial<Parameters<typeof PricingInclusionForm>[0]> = {}) => {
  const onSave = vi.fn<(input: VenuePricingInclusion) => Promise<void>>().mockResolvedValue(undefined);
  const props = { level: 'VENUE' as const, own: { venue_gst_inclusive: true, venue_commission_inclusive: null }, inherited: INCLUDED, onSave, idPrefix: 'venue-pi', ...over };
  const view = render(<PricingInclusionForm {...props} />);
  return { ...view, onSave, props };
};

describe('PricingInclusionForm', () => {
  beforeEach(() => vi.mocked(notifySuccess).mockClear());

  it("names the form and says what the level is for and that only new offers change", () => {
    renderForm();
    expect(screen.getByRole('form', { name: 'Venue offer pricing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Venue offer pricing' })).toBeInTheDocument();
    expect(screen.getByText(/Whether prices offered for this venue already include its GST/)).toBeInTheDocument();
    expect(screen.getByText('Changes apply to new offers. Offers already sent or agreed keep their price.')).toBeInTheDocument();
  });

  it('keeps Save off until something changes, then saves the input and confirms it', async () => {
    const { onSave } = renderForm();
    expect(save()).toBeDisabled();
    fireEvent.click(switchFor(GST));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    // The GST is now the venue's own "on top"; the commission still follows Finance.
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ venue_gst_inclusive: false, venue_commission_inclusive: null }));
    expect(notifySuccess).toHaveBeenCalledWith('Pricing settings saved');
  });

  it("saves Finance's defaults as positions, and says what they are for", async () => {
    const { onSave } = renderForm({ level: 'DEFAULT', own: null, inherited: MIXED });
    expect(screen.getByText('Used for every venue offer when neither the host nor the venue has its own setting.')).toBeInTheDocument();
    fireEvent.click(switchFor(COMMISSION));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ venue_gst_inclusive: false, venue_commission_inclusive: false }));
  });

  it("shows the server's reason when the save is refused, and confirms nothing", async () => {
    const { onSave } = renderForm({ level: 'HOST', own: null });
    onSave.mockRejectedValueOnce(new Error('Only a host can set this'));
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Only a host can set this');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('falls back to its own message when the refusal carries none', async () => {
    const { onSave } = renderForm();
    onSave.mockRejectedValueOnce(Object.assign(new Error(''), { errors: [{ message: '' }] }));
    fireEvent.click(switchFor(GST));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the pricing settings. Please try again.');
  });

  it('shows the switches with no Save when read-only', () => {
    renderForm({ disabled: true });
    expect(switchFor(GST)).toBeDisabled();
    expect(screen.queryByRole('button', { name: SAVE })).not.toBeInTheDocument();
  });

  it('starts over from the saved switches once the page hands them back', async () => {
    const { rerender, props } = renderForm();
    fireEvent.click(switchFor(GST));
    await waitFor(() => expect(save()).toBeEnabled());
    rerender(<PricingInclusionForm {...props} own={{ venue_gst_inclusive: false, venue_commission_inclusive: null }} />);
    await waitFor(() => expect(save()).toBeDisabled());
    expect(switchFor(GST)).not.toBeChecked();
  });

  it('shows Save busy while the page saves', async () => {
    const { rerender, props } = renderForm();
    fireEvent.click(switchFor(GST));
    await waitFor(() => expect(save()).toBeEnabled());
    rerender(<PricingInclusionForm {...props} saving />);
    expect(save()).toBeDisabled();
  });
});

const defaultsMock = (defaults: VenuePricingInclusionDefaults | null, delay?: number): MockedResponse => ({
  request: { query: VENUE_PRICING_INCLUSION_DEFAULTS },
  delay,
  ...(defaults
    ? { result: { data: { venuePricingInclusionDefaults: { __typename: 'VenuePricingInclusionDefaults', ...defaults } } } }
    : { result: { errors: [new GraphQLError('Not signed in')] } }),
});

const mine = (own: VenuePricingInclusion) => ({ __typename: 'VenuePricingInclusion', ...own });

const myMock = (own: VenuePricingInclusion | null, delay?: number): MockedResponse => ({
  request: { query: MY_VENUE_PRICING_INCLUSION },
  delay,
  ...(own
    ? { result: { data: { myVenuePricingInclusion: mine(own), venuePricingInclusionDefaults: { __typename: 'VenuePricingInclusionDefaults', ...INCLUDED } } } }
    : { result: { errors: [new GraphQLError('Only a host has venue offer pricing')] } }),
});

const withApollo = (mocks: MockedResponse[], ui: ReactNode) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>,
  );

describe('VenuePricingInclusionCard', () => {
  beforeEach(() => vi.mocked(notifySuccess).mockClear());

  it("shows a loader until Finance's defaults arrive", () => {
    withApollo([defaultsMock(INCLUDED, 60_000)], <VenuePricingInclusionCard venueId="venue-1" own={null} />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
  });

  it('says the settings could not load when the defaults are missing', async () => {
    withApollo([defaultsMock(null)], <VenuePricingInclusionCard venueId="venue-1" own={null} />);
    expect(await screen.findByRole('alert', {}, SETTLED)).toHaveTextContent(LOAD_FAILED);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it("saves the venue's switches with setVenuePricingInclusion for that venue", async () => {
    const sent: unknown[] = [];
    const saved: MockedResponse = {
      request: { query: SET_VENUE_PRICING_INCLUSION, variables: () => true },
      result: (variables: Record<string, unknown>) => {
        sent.push(variables);
        return { data: { setVenuePricingInclusion: { __typename: 'Venue', id: 'venue-1', venue_gst_inclusive: null, venue_commission_inclusive: false } } };
      },
    };
    withApollo([defaultsMock(INCLUDED), saved], <VenuePricingInclusionCard venueId="venue-1" own={{ venue_gst_inclusive: null, venue_commission_inclusive: null }} />);
    expect(await screen.findByTestId('venue-pricing-inclusion', {}, SETTLED)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.click(switchFor(COMMISSION));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Pricing settings saved'), SETTLED);
    expect(sent).toEqual([{ venue_doc_id: 'venue-1', input: { venue_gst_inclusive: null, venue_commission_inclusive: false } }]);
  });

  it("shows the server's refusal under the form", async () => {
    const refused: MockedResponse = {
      request: { query: SET_VENUE_PRICING_INCLUSION, variables: () => true },
      result: { errors: [new GraphQLError('You do not manage this venue', { extensions: { code: 'FORBIDDEN' } })] },
    };
    withApollo([defaultsMock(INCLUDED), refused], <VenuePricingInclusionCard venueId="venue-1" own={{ venue_gst_inclusive: true, venue_commission_inclusive: true }} />);
    fireEvent.click(await screen.findByRole('switch', { name: GST }, SETTLED));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    expect(await screen.findByRole('alert', {}, SETTLED)).toHaveTextContent('You do not manage this venue');
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('MyPricingInclusionCard', () => {
  beforeEach(() => vi.mocked(notifySuccess).mockClear());

  it("shows a loader until the host's switches arrive", () => {
    withApollo([myMock({ venue_gst_inclusive: null, venue_commission_inclusive: null }, 60_000)], <MyPricingInclusionCard />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
  });

  it('says the settings could not load when the read fails', async () => {
    withApollo([myMock(null)], <MyPricingInclusionCard />);
    expect(await screen.findByRole('alert', {}, SETTLED)).toHaveTextContent(LOAD_FAILED);
  });

  it("saves the host's own switches and starts over from the answer", async () => {
    const sent: unknown[] = [];
    const saved: MockedResponse = {
      request: { query: SET_MY_VENUE_PRICING_INCLUSION, variables: () => true },
      result: (variables: Record<string, unknown>) => {
        sent.push(variables);
        return { data: { setMyVenuePricingInclusion: mine({ venue_gst_inclusive: null, venue_commission_inclusive: false }) } };
      },
    };
    withApollo([myMock({ venue_gst_inclusive: null, venue_commission_inclusive: true }), saved], <MyPricingInclusionCard />);
    expect(await screen.findByTestId('host-pricing-inclusion', {}, SETTLED)).toBeInTheDocument();
    expect(screen.getByText(/Your setting wins over the venue’s/)).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
    fireEvent.click(switchFor(COMMISSION));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(sent).toEqual([{ input: { venue_gst_inclusive: null, venue_commission_inclusive: false } }]), SETTLED);
    expect(notifySuccess).toHaveBeenCalledWith('Pricing settings saved');
    // The answer is written over the cached read, so the form is clean on the saved switches.
    await waitFor(() => expect(save()).toBeDisabled(), SETTLED);
    expect(switchFor(COMMISSION)).not.toBeChecked();
  });

  it("keeps the host's edit on screen when the server answers with nothing to cache", async () => {
    const empty: MockedResponse = {
      request: { query: SET_MY_VENUE_PRICING_INCLUSION, variables: () => true },
      result: { data: { setMyVenuePricingInclusion: null } },
    };
    withApollo([myMock({ venue_gst_inclusive: true, venue_commission_inclusive: true }), empty], <MyPricingInclusionCard />);
    fireEvent.click(await screen.findByRole('switch', { name: GST }, SETTLED));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled(), SETTLED);
    expect(switchFor(GST)).not.toBeChecked();
    expect(save()).toBeEnabled();
  });
});

describe('usePricingInclusionDefaults', () => {
  const wrapper = (mocks: MockedResponse[]) =>
    function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
      return (
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
          {children}
        </MockedProvider>
      );
    };

  it("is loading, then answers with Finance's defaults", async () => {
    const { result } = renderHook(() => usePricingInclusionDefaults(), { wrapper: wrapper([defaultsMock(MIXED)]) });
    expect(result.current).toMatchObject({ defaults: null, loading: true });
    await waitFor(() => expect(result.current.defaults).toEqual({ __typename: 'VenuePricingInclusionDefaults', ...MIXED }), SETTLED);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeUndefined();
  });

  it('answers with the error and no defaults when the read fails', async () => {
    const { result } = renderHook(() => usePricingInclusionDefaults(), { wrapper: wrapper([defaultsMock(null)]) });
    await waitFor(() => expect(result.current.error?.message).toContain('Not signed in'), SETTLED);
    expect(result.current).toMatchObject({ defaults: null, loading: false });
  });
});
