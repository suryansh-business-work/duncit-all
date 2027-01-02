import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import GstTaxPage from '../../src/pages/finance/gst-tax-page';
import { notifySuccess } from './mocks/dialogs';
import { renderWithProviders } from '../testkit';
import { gstRegistrationMock, makeGstRegistration, updateGstRegistrationMock } from '../mocks/deductions.mock';
import {
  gstCategoriesMock,
  gstCategory,
  gstSetupMock,
  gstType,
  makeGstSetup,
  updateGstSetupMock,
} from '../mocks/gst-tax.mock';

const saved = notifySuccess as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  saved.mockClear();
});

// A save re-reads the setup, so a read mock with no use limit of its own answers every time.
const open = (tab: string, mocks: any[]) =>
  renderWithProviders(<GstTaxPage />, {
    mocks: mocks.map((mock) => ({ maxUsageCount: 5, ...mock })),
    initialEntries: [`/gst-tax?selectedtab=${tab}`],
  });

const textbox = (name: RegExp) => screen.getByRole('textbox', { name });
const saveButton = () => screen.getByRole('button', { name: 'Save' });
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

describe('GstTaxPage — reading', () => {
  it('shows it is loading, with the CA and registration threshold notes up already', () => {
    open('business', [gstSetupMock({ delay: 60_000 })]);
    expect(screen.getByRole('status', { name: 'Loading the GST and tax setup' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'GST & tax' })).toBeInTheDocument();
    expect(screen.getByText(/Have a chartered accountant confirm every rate.*CGST Act s\.22/)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it("shows the server's reason when it cannot load, and reads again on Try again", async () => {
    open('business', [
      { ...gstSetupMock({ fail: 'Finance access needed' }), maxUsageCount: 1 },
      { ...gstSetupMock({ fail: 'Still no access' }), maxUsageCount: 1 },
      gstSetupMock(),
    ]);
    expect(await screen.findByText('Finance access needed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Still no access')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('tablist', { name: 'GST and tax sections' })).toBeInTheDocument();
  });

  it('warns about every government rule the saved setup breaks', async () => {
    const row = makeGstSetup({
      types: [gstType('POD_BOOKING', 12, true), gstType('VENUE_RENT', 18, true), gstType('SHOP_PRODUCT', 18, true)],
      event_rates: [gstCategory('c-music', 'Music', '', 28)],
      // Two shop rows with one name and rate are warned about once.
      shop_rates: [gstCategory('', 'Beds', '9404', 12), gstCategory('', 'Beds', '9403', 12)],
    });
    open('business', [gstSetupMock({ row })]);
    expect(
      await screen.findByText(/not marked GST-registered.*Pod and event booking, Shop product\. .*s\.32/),
    ).toBeInTheDocument();
    expect(screen.getByText('Pod and event booking: 12% is not one of the valid GST slabs.')).toBeInTheDocument();
    expect(screen.getByText('Music: 28% is not one of the valid GST slabs.')).toBeInTheDocument();
    expect(screen.getAllByText('Beds: 12% is not one of the valid GST slabs.')).toHaveLength(1);
    expect(screen.queryByText(/no GSTIN is on file/)).not.toBeInTheDocument();
  });

  it('warns about a registration with no GSTIN, and says nothing of a clean setup', async () => {
    open('business', [gstSetupMock({ row: makeGstSetup({ registered: true }) })]);
    expect(await screen.findByText(/no GSTIN is on file.*s\.31/)).toBeInTheDocument();
    expect(screen.queryByText(/not marked GST-registered/)).not.toBeInTheDocument();
    expect(screen.queryByText(/valid GST slabs/)).not.toBeInTheDocument();
  });

  it('re-reads the setup after the registration tab saves', async () => {
    const registered = makeGstRegistration({ registered: true });
    const off = makeGstRegistration({ registered: false, gstin: '27AAAAA0000A1Z5', effective_gst_pct: 0 });
    const types = [gstType('POD_BOOKING', 18, true)];
    open('registration', [
      { ...gstSetupMock({ row: makeGstSetup({ types, registered: true, gstin: '27AAAAA0000A1Z5' }) }), maxUsageCount: 1 },
      gstSetupMock({ row: makeGstSetup({ types }) }),
      { ...gstRegistrationMock({ row: registered }), maxUsageCount: 1 },
      updateGstRegistrationMock({ row: off }).mock,
      gstRegistrationMock({ row: off }),
    ]);
    fireEvent.click(await screen.findByRole('switch', { name: 'Duncit is GST-registered' }));
    const save = screen.getByRole('button', { name: 'Save GST settings' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    expect(await screen.findByText(/not marked GST-registered/)).toBeInTheDocument();
  });

  it('opens on the registration tab and moves between tabs', async () => {
    open('nonsense', [gstSetupMock(), gstRegistrationMock()]);
    expect(await screen.findByRole('tab', { name: 'Registration' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Business details' }));
    expect(await screen.findByRole('form', { name: 'Business details' })).toBeInTheDocument();
  });
});

// The business tab holds two forms, each with its own Save.
const saveIn = (form: string) => within(screen.getByRole('form', { name: form })).getByRole('button', { name: 'Save' });
const saveDetails = () => saveIn('Business details');

describe('GstTaxPage — business details', () => {
  it('starts empty, each field with a hint and an info button naming the law', async () => {
    open('business', [gstSetupMock()]);
    const form = await screen.findByRole('form', { name: 'Business details' });
    expect(textbox(/Legal name/)).toHaveValue('');
    expect(textbox(/GSTIN/)).toHaveValue('');
    expect(textbox(/^TAN/)).toHaveValue('');
    expect(textbox(/Registered address/)).toHaveValue('');
    for (const field of ['Legal name', 'GSTIN', 'TAN', 'Registered address']) {
      expect(within(form).getByRole('button', { name: `About ${field}` })).toBeInTheDocument();
    }
    expect(within(form).getByText('Optional. 10 characters, for example PNEA12345B.')).toBeInTheDocument();
    expect(saveDetails()).toBeDisabled();
  });

  it('refuses malformed tax ids without sending anything', async () => {
    const update = updateGstSetupMock();
    open('business', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'Business details' });
    type(textbox(/GSTIN/), '27AAAA');
    type(textbox(/^TAN/), 'TAN1');
    fireEvent.click(saveDetails());
    expect(await screen.findByText('Enter a valid 15-character GSTIN')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid 10-character TAN')).toBeInTheDocument();
    expect(update.sent).toEqual([]);
  });

  it('saves what was typed and re-opens on what the server stored', async () => {
    const after = makeGstSetup({ legal_name: 'Duncit Pvt Ltd', tan: 'PNEA12345B' });
    const update = updateGstSetupMock({ row: after });
    open('business', [{ ...gstSetupMock(), maxUsageCount: 1 }, update.mock, gstSetupMock({ row: after })]);
    await screen.findByRole('form', { name: 'Business details' });
    type(textbox(/Legal name/), ' Duncit Pvt Ltd ');
    type(textbox(/^TAN/), 'pnea12345b');
    fireEvent.click(saveDetails());
    await waitFor(() => expect(saved).toHaveBeenCalledWith('GST and tax setup saved'));
    expect(update.sent).toEqual([{ legal_name: 'Duncit Pvt Ltd', gstin: '', tan: 'PNEA12345B', address: '' }]);
    await waitFor(() => expect(textbox(/^TAN/)).toHaveValue('PNEA12345B'));
    await waitFor(() => expect(saveDetails()).toBeDisabled());
  });

  it("shows the server's refusal and announces no save", async () => {
    const update = updateGstSetupMock({ fail: 'GSTIN is required while registered' });
    open('business', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'Business details' });
    type(textbox(/Legal name/), 'Duncit');
    fireEvent.click(saveDetails());
    expect(await screen.findByText('GSTIN is required while registered')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });
});

describe('GstTaxPage — pod shop ordering', () => {
  const holdSwitch = () => screen.getByRole('switch', { name: /Hold the pod shop until GSTIN and TAN are on file/ });

  it('reads open and off, then saves the hold and shows the shop as view only', async () => {
    const after = makeGstSetup({ shop_needs_tax_ids: true, shop_open: false });
    const update = updateGstSetupMock({ row: after });
    open('business', [{ ...gstSetupMock(), maxUsageCount: 1 }, update.mock, gstSetupMock({ row: after })]);
    await screen.findByRole('form', { name: 'Pod shop ordering' });
    expect(screen.getByText('Open: buyers can order from the pod shop.')).toBeInTheDocument();
    expect(screen.getByText('Off: the pod shop sells as normal.')).toBeInTheDocument();
    expect(saveIn('Pod shop ordering')).toBeDisabled();

    fireEvent.click(holdSwitch());
    expect(screen.getByText(/^On: view only until Duncit is GST-registered/)).toBeInTheDocument();
    fireEvent.click(saveIn('Pod shop ordering'));

    await waitFor(() => expect(saved).toHaveBeenCalledWith('GST and tax setup saved'));
    expect(update.sent).toEqual([{ shop_needs_tax_ids: true }]);
    expect(await screen.findByText(/^View only: the pod shop and pod products show Coming soon/)).toBeInTheDocument();
  });

  it("shows the server's refusal under the switch", async () => {
    const update = updateGstSetupMock({ fail: 'Finance access needed' });
    open('business', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'Pod shop ordering' });
    fireEvent.click(holdSwitch());
    fireEvent.click(saveIn('Pod shop ordering'));
    const form = screen.getByRole('form', { name: 'Pod shop ordering' });
    expect(await within(form).findByText('Finance access needed')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });
});

describe('GstTaxPage — rates', () => {
  it('shows every type switched off, and marks the one not yet applied', async () => {
    open('rates', [gstSetupMock()]);
    const form = await screen.findByRole('form', { name: 'GST rates by payment type' });
    const switches = within(form).getAllByRole('switch');
    // Six payment types and the choice of how commission GST is billed.
    expect(switches).toHaveLength(7);
    switches.forEach((toggle) => expect(toggle).not.toBeChecked());
    expect(textbox(/Cafe and restaurant order GST/)).toHaveValue('5');
    expect(textbox(/Valid GST slabs/)).toHaveValue('0, 5, 18, 40');
    expect(within(form).getAllByText('Recorded only. This rate is not yet added to any bill.')).toHaveLength(1);
    expect(within(form).getAllByRole('button', { name: /^About / })).toHaveLength(7);
  });

  it('refuses a restaurant rate the food bill cannot carry', async () => {
    const update = updateGstSetupMock();
    open('rates', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'GST rates by payment type' });
    type(textbox(/Cafe and restaurant order GST/), '12.5');
    fireEvent.click(saveButton());
    expect(await screen.findByText('Restaurant GST must be a whole number from 0 to 28')).toBeInTheDocument();
    expect(update.sent).toEqual([]);
  });

  it('sends every switch and rate with the slabs', async () => {
    const row = makeGstSetup({ types: [gstType('POD_BOOKING', 18)] });
    const update = updateGstSetupMock({ row });
    open('rates', [gstSetupMock({ row }), update.mock]);
    await screen.findByRole('form', { name: 'GST rates by payment type' });
    fireEvent.click(screen.getByRole('switch', { name: 'Use this rate for Pod and event booking' }));
    type(textbox(/Pod and event booking GST/), '5');
    type(textbox(/Valid GST slabs/), '0,5');
    type(textbox(/SAC on commission invoices/), ' 998599 ');
    fireEvent.click(saveButton());
    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toEqual({
      types: [{ type: 'POD_BOOKING', enabled: true, rate: 5 }],
      valid_slabs: [0, 5],
      commission_sac: '998599',
      commission_gst_on_top: false,
    });
  });

  it('warns that brands receive less before GST is charged on top of the commission, and sends the choice', async () => {
    const update = updateGstSetupMock();
    open('rates', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'GST rates by payment type' });
    const toggle = screen.getByRole('switch', { name: 'Charge GST on top of the commission' });
    expect(toggle).not.toBeChecked();
    expect(screen.queryByText(/Brands receive less/)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(await screen.findByText(/Brands receive less.*Earlier payouts and invoices do not change/)).toBeInTheDocument();
    fireEvent.click(saveButton());

    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toMatchObject({ commission_gst_on_top: true });
  });

  it('shows the warning and the switch on for a setup that already charges on top', async () => {
    open('rates', [gstSetupMock({ row: makeGstSetup({ commission_gst_on_top: true }) })]);
    await screen.findByRole('form', { name: 'GST rates by payment type' });
    expect(screen.getByRole('switch', { name: 'Charge GST on top of the commission' })).toBeChecked();
    expect(screen.getByText(/Brands receive less/)).toBeInTheDocument();
  });

  it('refuses a malformed commission SAC without sending anything', async () => {
    const update = updateGstSetupMock();
    open('rates', [gstSetupMock(), update.mock]);
    await screen.findByRole('form', { name: 'GST rates by payment type' });
    type(textbox(/SAC on commission invoices/), '2309');
    fireEvent.click(saveButton());
    expect(await screen.findByText('A SAC is 6 digits starting 99')).toBeInTheDocument();
    expect(update.sent).toEqual([]);
  });
});

describe('GstTaxPage — category rates', () => {
  const form = () => screen.findByRole('form', { name: 'GST rates by category' });

  it('adds an event category from the list, without sub-categories, and stores its name', async () => {
    const update = updateGstSetupMock();
    open('categories', [gstSetupMock(), gstCategoriesMock(), update.mock]);
    await form();
    expect(screen.getByText('No category rates. The payment type rate applies.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add event category' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Event category/ }));
    const options = within(await screen.findByRole('listbox'));
    await options.findByRole('option', { name: 'Food walks' });
    expect(options.queryByRole('option', { name: 'Jazz' })).not.toBeInTheDocument();
    fireEvent.click(options.getByRole('option', { name: 'Music' }));
    type(screen.getAllByRole('textbox', { name: /SAC/ })[0], '999623');
    type(screen.getAllByRole('textbox', { name: /GST \(%\)/ })[0], '18');
    fireEvent.click(saveButton());
    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toEqual({
      event_rates: [{ category_id: 'c-music', code: '999623', rate: 18, label: 'Music' }],
      shop_rates: [{ label: 'Toys', code: '9503', rate: 5 }],
    });
  });

  it('adds and removes shop rows, refusing a repeated HSN', async () => {
    const update = updateGstSetupMock();
    open('categories', [gstSetupMock(), gstCategoriesMock(), update.mock]);
    await form();
    fireEvent.click(screen.getByRole('button', { name: 'Add shop category' }));
    type(screen.getAllByRole('textbox', { name: /Category name/ })[1], 'Beds');
    type(screen.getAllByRole('textbox', { name: /HSN/ })[1], '9503');
    type(screen.getAllByRole('textbox', { name: /GST \(%\)/ })[1], '18');
    fireEvent.click(saveButton());
    expect(await screen.findByText('This HSN already has a rate')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 1 of Shop categories' }));
    fireEvent.click(saveButton());
    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toEqual({ event_rates: [], shop_rates: [{ label: 'Beds', code: '9503', rate: 18 }] });
  });

  it('names a saved event category even when the list cannot load, and says so', async () => {
    const row = makeGstSetup({ event_rates: [gstCategory('c-old', 'Old category', '', 18)] });
    const update = updateGstSetupMock({ row });
    open('categories', [gstSetupMock({ row }), gstCategoriesMock({ fail: 'nope' }), update.mock]);
    await form();
    expect(await screen.findByText('The event categories could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Event category/ })).toHaveTextContent('Old category');
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 1 of Shop categories' }));
    type(screen.getAllByRole('textbox', { name: /GST \(%\)/ })[0], '5');
    fireEvent.click(saveButton());
    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toMatchObject({ event_rates: [{ category_id: 'c-old', label: 'Old category', rate: 5 }] });
  });
});

describe('GstTaxPage — hotel premises', () => {
  const form = () => screen.findByRole('form', { name: 'Restaurants in hotels (specified premises)' });
  const threshold = () => screen.getByRole('spinbutton', { name: /Room charge threshold/ });
  const rate = () => screen.getByRole('spinbutton', { name: /Food GST at specified premises/ });

  it('opens on the saved threshold and rate, and sends what Finance changes them to', async () => {
    const update = updateGstSetupMock();
    open('premises', [gstSetupMock(), update.mock]);
    await form();
    expect(threshold()).toHaveValue(7500);
    expect(rate()).toHaveValue(18);
    type(threshold(), '10000');
    type(rate(), '12');
    fireEvent.click(saveButton());
    await waitFor(() => expect(update.sent).toHaveLength(1));
    expect(update.sent[0]).toEqual({ specified_premises: { tariff_threshold: 10000, restaurant_rate: 12 } });
  });

  it('refuses a threshold of zero and a part rate', async () => {
    const update = updateGstSetupMock();
    open('premises', [gstSetupMock(), update.mock]);
    await form();
    type(threshold(), '0');
    type(rate(), '12.5');
    fireEvent.click(saveButton());
    expect(await screen.findByText('Enter a room charge above 0 and up to 10000000')).toBeInTheDocument();
    expect(screen.getByText('Restaurant GST must be a whole number from 0 to 28')).toBeInTheDocument();
    expect(update.sent).toEqual([]);
  });

  it('names the notification, and warns on a figure that differs from it', async () => {
    open('premises', [gstSetupMock()]);
    await form();
    expect(screen.getByText(/^Rule: specified premises means.*05\/2025/)).toBeInTheDocument();
    expect(screen.queryByText(/sets the limit at ₹7,500/)).not.toBeInTheDocument();

    type(threshold(), '5000');
    type(rate(), '5');
    expect(screen.getByText(/sets the limit at ₹7,500/)).toBeInTheDocument();
    expect(screen.getByText(/Have your CA confirm another rate/)).toBeInTheDocument();
  });

  it('names the rule behind the category rates', async () => {
    open('categories', [gstSetupMock(), gstCategoriesMock()]);
    expect(await screen.findByText(/^Rule: services carry a SAC/)).toBeInTheDocument();
  });
});
