import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { BookingOffersForm, type BookingOffersFormProps } from '@/forms/venue-settings';
import { renderWithProviders } from '@/utils/test-utils';

const mount = (over: Partial<BookingOffersFormProps> = {}) => {
  const onSubmit = jest.fn();
  renderWithProviders(
    <BookingOffersForm
      stored={{
        min_guests: 0,
        response_hours: 36,
        min_business: [{ model: 'FLAT', amount: 5000 }],
        min_spend: 2500,
      }}
      effective={{ min_guests: 8, response_hours: 36 }}
      saving={false}
      saved={false}
      error={null}
      onSubmit={onSubmit}
      {...over}
    />,
  );
  return onSubmit;
};

describe('BookingOffersForm', () => {
  it('splits the minimums and the two switches into cards, with Save outside both', () => {
    mount();
    const minimums = within(screen.getByTestId('venue-offer-settings-minimums'));
    const switches = within(screen.getByTestId('venue-offer-settings-switches'));
    expect(minimums.getByTestId('field-min_guests')).toBeOnTheScreen();
    expect(switches.getByTestId('venue-offer-settings-auto-accept')).toBeOnTheScreen();
    expect(switches.queryByTestId('field-min_guests')).toBeNull();
    expect(minimums.queryByTestId('venue-offer-settings-save')).toBeNull();
    expect(switches.queryByTestId('venue-offer-settings-save')).toBeNull();
    expect(screen.getByTestId('venue-offer-settings-save')).toBeOnTheScreen();
  });

  it('starts from the stored numbers and says what is in effect now', () => {
    mount();
    expect(screen.getByText('Booking offers & minimum spend')).toBeOnTheScreen();
    expect(screen.getByTestId('field-min_spend').props.value).toBe('2500');
    expect(screen.getByTestId('field-min_guests').props.value).toBe('0');
    expect(screen.getByTestId('field-response_hours').props.value).toBe('36');
    // The venue left the minimum to Duncit's default, which is 8 guests right now.
    expect(screen.getByText('0 uses Duncit’s default. In effect now: 8 guests.')).toBeOnTheScreen();
    expect(screen.getByText('0 uses Duncit’s default. In effect now: 36 hours.')).toBeOnTheScreen();
    expect(screen.getByText('Save booking offers')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-offer-settings-error')).toBeNull();
    expect(screen.queryByTestId('venue-offer-settings-saved')).toBeNull();
  });

  it('keeps one line under Minimum spend and the business amounts, with the longer rules behind their ⓘ', async () => {
    mount();
    expect(
      screen.getByText('The least one booking must bring you. 0 means no minimum.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('venue-offer-settings-min-spend-info'));
    expect(
      await screen.findByText(/Create Pod does not let a host send an offer below it/),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('venue-min-business-info'));
    expect(await screen.findByText(/Hosts see these amounts on Create Pod/)).toBeOnTheScreen();
  });

  it('starts a venue that stored nothing at the defaults', () => {
    mount({ stored: null });
    expect(screen.getByTestId('field-min_guests').props.value).toBe('0');
    expect(screen.getByTestId('field-response_hours').props.value).toBe('0');
  });

  it('sends what the owner typed', async () => {
    const onSubmit = mount();
    fireEvent.changeText(screen.getByTestId('field-min_guests'), '12');
    fireEvent.changeText(screen.getByTestId('field-response_hours'), '48');
    fireEvent.changeText(screen.getByTestId('field-min_spend'), '3000');
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        min_guests: '12',
        response_hours: '48',
        min_business: [{ model: 'FLAT', amount: '5000' }],
        min_spend: '3000',
        free_booking: false,
        auto_accept: false,
      }),
    );
  });

  it('opens the venue to free bookings for initiatives with the switch, saying what a free booking is', async () => {
    const onSubmit = mount();
    const toggle = screen.getByTestId('venue-offer-settings-free-booking-switch');
    expect(toggle.props.value).toBe(false);
    expect(
      screen.getByText('Hosts can book your venue free for community initiatives.'),
    ).toBeOnTheScreen();
    // What a free booking is sits behind the ⓘ, in a sheet.
    fireEvent.press(screen.getByTestId('venue-offer-settings-free-booking-info'));
    expect(
      await screen.findByText(
        /A free booking is ₹0: no venue charges, no Duncit commission and no earnings/,
      ),
    ).toBeOnTheScreen();
    fireEvent(toggle, 'valueChange', true);
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].free_booking).toBe(true);
  });

  it('starts a venue already open to free bookings with the switch on, and locks it while saving', () => {
    mount({ stored: { min_guests: 0, response_hours: 0, free_booking: true }, saving: true });
    const toggle = screen.getByTestId('venue-offer-settings-free-booking-switch');
    expect(toggle.props.value).toBe(true);
    expect(toggle.props.disabled).toBe(true);
  });

  it('warns before turning auto-accept on, and stays off when the owner keeps it off', async () => {
    const onSubmit = mount();
    const toggle = screen.getByTestId('venue-offer-settings-auto-accept-switch');
    expect(toggle.props.value).toBe(false);
    expect(screen.getByText(/the pod is booked and goes live at once/)).toBeOnTheScreen();
    fireEvent(toggle, 'valueChange', true);
    expect(await screen.findByText('Turn on auto-accept?')).toBeOnTheScreen();
    expect(screen.getByText(/booked straight away/)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('venue-offer-settings-auto-accept-warn-cancel'));
    await waitFor(() => expect(screen.queryByText('Turn on auto-accept?')).toBeNull());
    expect(screen.getByTestId('venue-offer-settings-auto-accept-switch').props.value).toBe(false);
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(false);
  });

  it('turns auto-accept on once the warning is confirmed, and explains it behind its ⓘ', async () => {
    const onSubmit = mount();
    fireEvent.press(screen.getByTestId('venue-offer-settings-auto-accept-info'));
    expect(await screen.findByText(/counter-offers still wait for you/)).toBeOnTheScreen();
    fireEvent(screen.getByTestId('venue-offer-settings-auto-accept-switch'), 'valueChange', true);
    fireEvent.press(await screen.findByTestId('venue-offer-settings-auto-accept-warn-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('venue-offer-settings-auto-accept-switch').props.value).toBe(true),
    );
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(true);
  });

  it('turns auto-accept off at once with no warning', async () => {
    const onSubmit = mount({
      stored: {
        min_guests: 0,
        response_hours: 0,
        min_business: [{ model: 'FLAT', amount: 5000 }],
        auto_accept: true,
      },
    });
    const toggle = screen.getByTestId('venue-offer-settings-auto-accept-switch');
    expect(toggle.props.value).toBe(true);
    fireEvent(toggle, 'valueChange', false);
    expect(screen.queryByText('Turn on auto-accept?')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(false);
  });

  it('locks the auto-accept switch while saving', () => {
    mount({ saving: true });
    expect(screen.getByTestId('venue-offer-settings-auto-accept-switch').props.disabled).toBe(true);
  });

  // The boxes keep digits only, so what can still be wrong is a number past the server's bound.
  it('refuses numbers past the bounds, with the shared sentences, and sends nothing', async () => {
    const onSubmit = mount();
    fireEvent.changeText(screen.getByTestId('field-min_guests'), '1001');
    fireEvent.changeText(screen.getByTestId('field-response_hours'), '721');
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    expect(
      await screen.findByText('Enter a whole number of guests from 0 to 1000'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Enter a whole number of hours from 0 to 720')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('starts a venue with no amounts at one empty row, and holds the save until it is filled', async () => {
    const onSubmit = mount({ stored: { min_guests: 0, response_hours: 0 } });
    expect(screen.getByTestId('venue-min-business-0-PER_GUEST')).toHaveProp('aria-checked', true);
    // One row is the least there can be: it cannot be removed.
    expect(screen.queryByTestId('venue-min-business-remove-0')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    expect(await screen.findByText('Enter an amount above 0, up to 10000000')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('field-min_business.0.amount'), '200');
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ min_business: [{ model: 'PER_GUEST', amount: '200' }] }),
      ),
    );
  });

  it('adds a row per basis up to three, and removes one again', () => {
    mount();
    fireEvent.press(screen.getByTestId('venue-min-business-add'));
    // Per booking is taken by the first row, so the new one starts per guest.
    expect(screen.getByTestId('venue-min-business-1-PER_GUEST')).toHaveProp('aria-checked', true);
    fireEvent.press(screen.getByTestId('venue-min-business-add'));
    expect(screen.getByTestId('venue-min-business-2-PER_HOUR')).toHaveProp('aria-checked', true);
    // Every basis is listed: nothing more to add.
    expect(screen.queryByTestId('venue-min-business-add')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-min-business-remove-1'));
    expect(screen.queryByTestId('venue-min-business-row-2')).toBeNull();
    expect(screen.getByTestId('venue-min-business-add')).toBeOnTheScreen();
  });

  it('refuses the same basis twice', async () => {
    const onSubmit = mount();
    fireEvent.press(screen.getByTestId('venue-min-business-add'));
    fireEvent.changeText(screen.getByTestId('field-min_business.1.amount'), '300');
    fireEvent.press(screen.getByTestId('venue-min-business-1-FLAT'));
    fireEvent.press(screen.getByTestId('venue-offer-settings-save'));
    expect(await screen.findByText('List each basis once')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps only the digits typed', () => {
    mount();
    fireEvent.changeText(screen.getByTestId('field-min_guests'), '1-2.a');
    expect(screen.getByTestId('field-min_guests').props.value).toBe('12');
  });

  it('shows the save in flight, a refused save and a saved one', () => {
    mount({ saving: true, error: 'Not your venue', saved: true });
    // The button spins while the save is with the server, still named for what it does.
    expect(screen.getByLabelText('Saving…')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-offer-settings-save-spinner')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-offer-settings-error')).toHaveTextContent('Not your venue');
    expect(screen.getByTestId('venue-offer-settings-saved')).toHaveTextContent(
      'Booking offers saved.',
    );
  });
});
