import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { PricingInclusionForm, type PricingInclusionFormProps } from '@/forms/pricing-inclusion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@duncit/logs', () => ({
  logs: { mobileApp: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() } },
}));

const ID = 'pi';
const GST = `${ID}-venue_gst_inclusive`;
const FEE = `${ID}-venue_commission_inclusive`;
const BOTH_INCLUDED = { gst_inclusive: true, commission_inclusive: true };

function mount(over: Partial<PricingInclusionFormProps> = {}) {
  const onSave = jest.fn<Promise<void>, [unknown]>().mockResolvedValue(undefined);
  const view = renderWithProviders(
    <PricingInclusionForm
      level="VENUE"
      own={{ venue_gst_inclusive: false, venue_commission_inclusive: null }}
      inherited={BOTH_INCLUDED}
      onSave={onSave}
      testID={ID}
      {...over}
    />,
  );
  return { onSave, view };
}

const switchOf = (id: string) => screen.getByTestId(`${id}-row-switch`);

describe('PricingInclusionForm', () => {
  it("shows the venue's own position, and a followed switch at the default it follows, locked", () => {
    mount();
    expect(screen.getByText('Venue offer pricing')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Whether prices offered for this venue already include its GST and Duncit’s commission. A host’s own setting wins for the offers they send.',
      ),
    ).toBeOnTheScreen();
    expect(switchOf(GST).props.value).toBe(false);
    expect(switchOf(GST).props.disabled).toBe(false);
    expect(
      screen.getByText('Off: the venue’s GST is added on top of the offered price.'),
    ).toBeOnTheScreen();
    expect(switchOf(FEE).props.value).toBe(true);
    expect(switchOf(FEE).props.disabled).toBe(true);
    expect(
      screen.getByText('On: Duncit’s commission comes out of the offered price.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId(`${FEE}-follow`).props['aria-checked']).toBe(true);
    expect(screen.getAllByText('Follow Duncit’s default (included)')).toHaveLength(2);
    expect(
      screen.getByText(
        'Changes apply to new offers. Offers already sent or agreed keep their price.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId(`${ID}-save`)).toBeDisabled();
  });

  it('turns a switch on, updates its hint and saves its position with the followed one as null', async () => {
    const { onSave } = mount();
    fireEvent(switchOf(GST), 'valueChange', true);
    expect(
      screen.getByText('On: the offered price already includes the venue’s GST.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId(`${ID}-save`)).not.toBeDisabled();
    fireEvent.press(screen.getByTestId(`${ID}-save`));
    expect(await screen.findByTestId(`${ID}-saved`)).toHaveTextContent('Pricing settings saved');
    expect(onSave).toHaveBeenCalledWith({
      venue_gst_inclusive: true,
      venue_commission_inclusive: null,
    });
    // What was saved is the new baseline: nothing to save until the next change.
    expect(screen.getByTestId(`${ID}-save`)).toBeDisabled();
    expect(screen.queryByTestId(`${ID}-error`)).toBeNull();
  });

  it('stops following, unlocking the switch at the position it showed, and saves that position', async () => {
    const { onSave } = mount();
    fireEvent.press(screen.getByTestId(`${FEE}-follow`));
    expect(switchOf(FEE).props.disabled).toBe(false);
    fireEvent(switchOf(FEE), 'valueChange', false);
    expect(
      screen.getByText('Off: Duncit’s commission is added on top of the offered price.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId(`${ID}-save`));
    await screen.findByTestId(`${ID}-saved`);
    expect(onSave).toHaveBeenCalledWith({
      venue_gst_inclusive: false,
      venue_commission_inclusive: false,
    });
  });

  it('says why a save failed, logs it and keeps the change to try again', async () => {
    const { onSave } = mount();
    onSave.mockRejectedValueOnce(new Error('Only the venue owner can do that'));
    fireEvent(switchOf(GST), 'valueChange', true);
    fireEvent.press(screen.getByTestId(`${ID}-save`));
    expect(await screen.findByTestId(`${ID}-error`)).toHaveTextContent(
      'Only the venue owner can do that',
    );
    expect(screen.queryByTestId(`${ID}-saved`)).toBeNull();
    expect(screen.getByTestId(`${ID}-save`)).not.toBeDisabled();
    expect(logs.mobileApp.warn).toHaveBeenCalledWith(
      'PricingInclusionForm',
      'save',
      expect.objectContaining({ level: 'VENUE' }),
    );
  });

  it('names the venue as what a host follows, and starts an unset host at the default', () => {
    mount({
      level: 'HOST',
      own: null,
      inherited: { gst_inclusive: false, commission_inclusive: true },
    });
    expect(
      screen.getByText(
        'Whether the prices you offer venues already include the venue’s GST and Duncit’s commission. Your setting wins over the venue’s.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Follow the venue’s setting (Duncit’s default: on top)'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Follow the venue’s setting (Duncit’s default: included)'),
    ).toBeOnTheScreen();
    expect(switchOf(GST).props.value).toBe(false);
    expect(switchOf(FEE).props.value).toBe(true);
  });

  it("offers no follow box for Duncit's own defaults, which have nothing above them", () => {
    mount({
      level: 'DEFAULT',
      own: { venue_gst_inclusive: true, venue_commission_inclusive: false },
    });
    expect(screen.queryByTestId(`${GST}-follow`)).toBeNull();
    expect(screen.queryByTestId(`${FEE}-follow`)).toBeNull();
    expect(switchOf(GST).props.value).toBe(true);
    expect(switchOf(FEE).props.value).toBe(false);
  });

  it('opens why each setting exists from its info button', async () => {
    mount();
    fireEvent.press(screen.getByTestId(`${GST}-info`));
    const dialog = await screen.findByTestId(`${GST}-info-dialog`);
    expect(within(dialog).getByText('Why this setting?')).toBeOnTheScreen();
    expect(screen.getByTestId(`${GST}-info-text`)).toHaveTextContent(
      /a venue that charges GST pays it to the government out of what it is paid/,
    );
    expect(screen.getByTestId(`${GST}-info`).props['aria-label']).toBe('Why this setting?');
  });

  it('shows the switches read-only, with nothing to save, when disabled', () => {
    mount({ disabled: true });
    expect(switchOf(GST).props.disabled).toBe(true);
    expect(screen.getByTestId(`${FEE}-follow`).props['aria-disabled']).toBe(true);
    expect(screen.queryByTestId(`${ID}-save`)).toBeNull();
  });

  it('takes a stored change from its caller without losing the form', async () => {
    const { view, onSave } = mount();
    await act(async () => {
      view.rerender(
        <PricingInclusionForm
          level="VENUE"
          own={{ venue_gst_inclusive: true, venue_commission_inclusive: false }}
          inherited={BOTH_INCLUDED}
          onSave={onSave}
          testID={ID}
        />,
      );
    });
    expect(switchOf(GST).props.value).toBe(true);
    expect(switchOf(FEE).props.value).toBe(false);
    expect(screen.getByTestId(`${FEE}-follow`).props['aria-checked']).toBe(false);
  });
});
