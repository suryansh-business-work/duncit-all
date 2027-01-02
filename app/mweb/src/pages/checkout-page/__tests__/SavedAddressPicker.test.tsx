import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import SavedAddressPicker from '../SavedAddressPicker';
import { MY_ADDRESSES } from '../../account-page/AddressBookSection';
import type { UserAddress } from '../../account-page/address-book-form';

const home = {
  __typename: 'UserAddress',
  id: 'a1',
  label: 'Home',
  name: 'Jane Doe',
  phone: '9876543210',
  email: 'jane@example.com',
  line1: '12 Baker Street',
  line2: '',
  landmark: '',
  city: 'Mumbai',
  state: 'MH',
  pincode: '400001',
  country: 'India',
  is_default: true,
};

const work = {
  ...home,
  id: 'a2',
  label: 'Work',
  line1: '99 Tech Park',
  city: 'Pune',
  is_default: false,
};

const listMock = (addresses: unknown[]) => ({
  request: { query: MY_ADDRESSES },
  result: { data: { myAddresses: addresses } },
});

function renderPicker(addresses: unknown[], onPick = vi.fn()) {
  const view = render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[listMock(addresses), listMock(addresses)]}>
      <SavedAddressPicker onPick={onPick} />
    </MockedProvider>,
  );
  return { ...view, onPick };
}

describe('SavedAddressPicker', () => {
  it('renders nothing while the address book is empty', async () => {
    const { container } = renderPicker([]);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('shows the default address as the selected card and fires onPick with it', async () => {
    const { onPick } = renderPicker([home, work]);

    const current = await screen.findByTestId('checkout-address-current');
    expect(screen.getByRole('heading', { name: 'Deliver to' })).toBeInTheDocument();
    expect(current).toHaveTextContent('Home (default)12 Baker Street, Mumbai');
    expect(current).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(onPick).toHaveBeenCalled());
    expect((onPick.mock.calls[0][0] as UserAddress).id).toBe('a1');
  });

  it('opens the address sheet and re-fires onPick with the chosen address', async () => {
    const { onPick } = renderPicker([home, work]);

    fireEvent.click(await screen.findByRole('button', { name: /Choose a saved address/ }));
    const sheet = screen.getByRole('dialog', { name: /^Select address/ });
    const second = within(sheet).getByTestId('checkout-address-option-a2');
    expect(second).toHaveTextContent('Work99 Tech Park, Pune');
    expect(second).toHaveAttribute('aria-pressed', 'false');
    expect(within(sheet).getByTestId('checkout-address-option-a1')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(second);

    await waitFor(() => expect((onPick.mock.calls.at(-1)?.[0] as UserAddress).id).toBe('a2'));
    expect(screen.getByTestId('checkout-address-current')).toHaveTextContent('Work');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens the sheet from the selected card too, and closes without a new pick', async () => {
    const { onPick } = renderPicker([home, work]);

    fireEvent.click(await screen.findByTestId('checkout-address-current'));
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId('checkout-sheet-address-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
