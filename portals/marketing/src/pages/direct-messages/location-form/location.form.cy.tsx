import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { LocationForm } from '.';

const renderForm = () => {
  const props = { onSubmit: vi.fn(), onCancel: vi.fn() };
  renderWithProviders(<LocationForm {...props} />);
  return props;
};
const type = (name: RegExp, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const fakeGeolocation = (getCurrentPosition: (ok: (position: unknown) => void, no: () => void) => void) =>
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('LocationForm', () => {
  it('hands back the place as numbers with its name trimmed', async () => {
    const { onSubmit } = renderForm();
    type(/Latitude/, ' 12.97 ');
    type(/Longitude/, '-77.59');
    type(/Name of the place/, ' HSR Court ');
    fireEvent.click(screen.getByTestId('chat-location-add'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ latitude: 12.97, longitude: -77.59, label: 'HSR Court' }));
  });

  it.each([
    ['', '', ''],
    ['91', '181', ''],
    ['north', 'east', ''],
  ])('refuses %j, %j: not a place on the map', async (latitude, longitude) => {
    const { onSubmit } = renderForm();
    type(/Latitude/, latitude);
    type(/Longitude/, longitude);
    fireEvent.click(screen.getByTestId('chat-location-add'));
    expect(await screen.findByText('Enter a latitude between -90 and 90.')).toBeInTheDocument();
    expect(screen.getByText('Enter a longitude between -180 and 180.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes the edges of the map and refuses a name that is too long', async () => {
    const { onSubmit } = renderForm();
    type(/Latitude/, '-90');
    type(/Longitude/, '180');
    type(/Name of the place/, 'x'.repeat(201));
    fireEvent.click(screen.getByTestId('chat-location-add'));
    expect(await screen.findByText('Keep it under 200 characters.')).toBeInTheDocument();
    type(/Name of the place/, 'x'.repeat(200));
    fireEvent.click(screen.getByTestId('chat-location-add'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('fills in this device’s position', async () => {
    fakeGeolocation((ok) => ok({ coords: { latitude: 1.5, longitude: 2.5 } }));
    renderForm();
    fireEvent.click(screen.getByTestId('chat-locate'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /Latitude/ })).toHaveValue('1.5'));
    expect(screen.getByRole('textbox', { name: /Longitude/ })).toHaveValue('2.5');
  });

  it('says when the browser does not give the position, until it is asked again', async () => {
    const answers: (() => void)[] = [];
    fakeGeolocation((_ok, no) => answers.push(no));
    const { onCancel } = renderForm();
    fireEvent.click(screen.getByTestId('chat-locate'));
    act(() => answers[0]());
    expect(await screen.findByText(/The browser did not give the location/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-locate'));
    await waitFor(() => expect(screen.queryByText(/The browser did not give the location/)).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
