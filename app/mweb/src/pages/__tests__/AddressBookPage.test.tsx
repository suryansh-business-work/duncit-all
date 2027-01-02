import { describe, expect, it } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import AddressBookPage from '../AddressBookPage';
import { MY_ADDRESSES } from '../account-page/AddressBookSection';

const emptyMock = {
  request: { query: MY_ADDRESSES },
  result: { data: { myAddresses: [] } },
};

describe('AddressBookPage', () => {
  it('renders the Address Book section as a standalone page', async () => {
    render(
      <MemoryRouter>
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[emptyMock]}>
          <AddressBookPage />
        </MockedProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Address Book' })).toBeInTheDocument();
    expect(screen.getByTestId('studio-page-header-back')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/save delivery addresses here/i)).toBeInTheDocument(),
    );
  });
});
