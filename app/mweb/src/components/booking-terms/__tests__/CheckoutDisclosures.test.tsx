import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { auth } from '@duncit/auth-tokens';
import { GRIEVANCE_OFFICER_SDL } from '@duncit/utils';
import { describe, expect, it } from 'vitest';
import CheckoutDisclosures from '../CheckoutDisclosures';
import GrievanceContact from '../GrievanceContact';

const officer = { name: 'Officer A', designation: 'Grievance Officer', email: 'o@example.test', phone: '', address: '' };
const named = [{ request: { query: gql(GRIEVANCE_OFFICER_SDL) }, result: { data: { grievanceOfficer: officer } } }];

describe('CheckoutDisclosures', () => {
  it('names the officer with a way to complain, and says the total includes GST', async () => {
    render(
      <MockedProvider mocks={named}>
        <CheckoutDisclosures gstCharged />
      </MockedProvider>,
    );
    expect(screen.getByTestId('pay-total-note')).toHaveTextContent('It includes GST.');
    expect(screen.getByTestId('pay-privacy')).toHaveTextContent('for this booking, its ticket');
    expect(screen.getByTestId('pay-privacy-link')).toHaveAttribute('href', auth.legal.privacyUrl);
    expect(await screen.findByTestId('pay-grievance')).toHaveTextContent('Officer A, Grievance Officer, o@example.test');
    expect(screen.getByTestId('pay-grievance-link')).toHaveAttribute('href', '/support/grievance');
  });

  it('says no GST is charged, and shows no officer when the read fails', async () => {
    render(
      <MockedProvider mocks={[{ request: { query: gql(GRIEVANCE_OFFICER_SDL) }, error: new Error('down') }]}>
        <CheckoutDisclosures gstCharged={false} />
      </MockedProvider>,
    );
    expect(screen.getByTestId('pay-total-note')).toHaveTextContent('No GST is charged.');
    await waitFor(() => expect(screen.queryByTestId('pay-grievance')).toBeNull());
  });

  it('gives a guest who is not signed in the contact alone', async () => {
    render(
      <MockedProvider mocks={named}>
        <GrievanceContact />
      </MockedProvider>,
    );
    expect(await screen.findByTestId('pay-grievance')).toHaveTextContent('o@example.test');
    expect(screen.queryByTestId('pay-grievance-link')).toBeNull();
  });
});
