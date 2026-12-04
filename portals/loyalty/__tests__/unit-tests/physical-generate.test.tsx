/**
 * Loyalty > Physical Gift Cards > Generate Cards — the batch form checked
 * against the server's own policy, what it sends for bulk and for chosen
 * members, and every way a run can fail.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { PhysicalGeneratePage } from '../../src/pages/gift-cards/physical';
import { notifySuccess } from './mocks/dialogs';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import { coinUserSearchMock, makeCoinUser } from '../mocks/coin.mock';
import {
  generateCardsMock,
  makePhysicalBatch,
  physicalPolicyErrorMock,
  physicalPolicyMock,
} from '../mocks/physical.mock';

beforeEach(() => {
  resetUserContext();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
  notifySuccess.mockClear();
});

const BULK_INPUT = { label: 'Diwali 2026', coins: 500, quantity: 2, user_ids: null, expires_on: null };

const renderPage = (mocks: MockedResponse[] = []) =>
  renderWithProviders(<PhysicalGeneratePage />, {
    path: '/gift-cards/physical/generate',
    entry: '/gift-cards/physical/generate',
    mocks: [physicalPolicyMock(), ...mocks],
    extra: <Route path="/gift-cards/physical/batches/:id" element={<div data-testid="at-batch">batch</div>} />,
  });

const input = (name: RegExp) => screen.getByRole('textbox', { name });
const type = (name: RegExp, value: string) => fireEvent.change(input(name), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Generate cards' }));
const fillBulk = async () => {
  await screen.findByTestId('generate-cards-form');
  type(/^Batch name/, '  Diwali 2026 ');
  type(/^Duncit Coins on each card/, '500');
  type(/^Number of cards/, '2');
};

describe('PhysicalGeneratePage — access and policy', () => {
  it('tells a reading seat it cannot generate, and shows no form', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderPage();
    expect(await screen.findByText('Your seat can read this console but not change anything in it.')).toBeInTheDocument();
    expect(screen.queryByTestId('generate-cards-form')).not.toBeInTheDocument();
  });

  it('waits for the policy, then states its limits on the form', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Generate physical gift cards' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByText('Between 1 and 5,000 coins.')).toBeInTheDocument();
    expect(screen.getByText('Up to 2 cards in one batch.')).toBeInTheDocument();
    expect(screen.getByText('Optional. Left empty, the cards stay valid for 12 months from today.')).toBeInTheDocument();
    expect(screen.getByTestId('generate-cards-summary')).toHaveTextContent('0 cards × 0 coins = 0 coins');
  });

  it('offers a retry when the policy cannot be read, and shows the form once it answers', async () => {
    renderWithProviders(<PhysicalGeneratePage />, { mocks: [physicalPolicyErrorMock(), physicalPolicyMock()] });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('generate-cards-form')).toBeInTheDocument();
  });
});

describe('PhysicalGeneratePage — bulk', () => {
  it('flags every missing field before asking the server', async () => {
    renderPage();
    await screen.findByTestId('generate-cards-form');
    submit();
    expect(await screen.findByText('Give the batch a name.')).toBeInTheDocument();
    expect(screen.getByText('Enter how many coins each card carries.')).toBeInTheDocument();
    expect(screen.getByText('Generate a whole number of cards between 1 and 2.')).toBeInTheDocument();
  });

  it('refuses coins above the cap, too many cards and an expiry in the past', async () => {
    renderPage();
    await screen.findByTestId('generate-cards-form');
    type(/^Batch name/, 'Diwali');
    type(/^Duncit Coins on each card/, '5001');
    type(/^Number of cards/, '3');
    fireEvent.change(screen.getByLabelText('Valid until'), { target: { value: '2020-01-01T12:00:00' } });
    submit();
    expect(await screen.findByText('Each card carries a whole number of coins between 1 and 5000.')).toBeInTheDocument();
    expect(screen.getByText('Generate a whole number of cards between 1 and 2.')).toBeInTheDocument();
    expect(screen.getByText('The expiry date cannot be in the past.')).toBeInTheDocument();
  });

  it('sums the run, generates it and lands on the new batch', async () => {
    renderPage([generateCardsMock(BULK_INPUT, { batch: makePhysicalBatch({ id: 'pb-7', quantity: 2 }) })]);
    await fillBulk();
    expect(screen.getByTestId('generate-cards-summary')).toHaveTextContent('2 cards × 500 coins = 1,000 coins');
    submit();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('2 cards generated'));
    expect(await screen.findByTestId('at-batch')).toBeInTheDocument();
  });

  it('shows the server’s reason when it refuses the run', async () => {
    renderPage([generateCardsMock(BULK_INPUT, { error: 'Batch cap reached for today.' })]);
    await fillBulk();
    submit();
    expect(await screen.findByTestId('generate-cards-error')).toHaveTextContent('Batch cap reached for today.');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('uses its own words when the server answers no batch', async () => {
    renderPage([generateCardsMock(BULK_INPUT, { batch: null })]);
    await fillBulk();
    submit();
    expect(await screen.findByTestId('generate-cards-error')).toHaveTextContent('The cards could not be generated. Please try again.');
  });

  it('uses its own words when the failure carries none', async () => {
    renderPage([generateCardsMock(BULK_INPUT, { networkError: true })]);
    await fillBulk();
    submit();
    expect(await screen.findByTestId('generate-cards-error')).toHaveTextContent('The cards could not be generated. Please try again.');
  });
});

describe('PhysicalGeneratePage — chosen members', () => {
  const users = [
    makeCoinUser(),
    makeCoinUser({ id: 'u-2', full_name: 'Ravi Kumar', email: 'ravi@duncit.com', phone: '+919800000002', balance: 40 }),
    makeCoinUser({ id: 'u-3', full_name: '', email: 'meera@duncit.com', balance: 0 }),
  ];
  const chooseMembers = async () => {
    fireEvent.click(screen.getByRole('radio', { name: 'Chosen members' }));
    const box = await screen.findByRole('combobox', { name: /^Members/ });
    expect(screen.getByText('Search by name, email or phone. One card is made for each member.')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'a' } });
    expect(await screen.findByText('Type a name, email or phone to search')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'as' } });
    return box;
  };
  const pick = async (box: HTMLElement, text: string) => {
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.click(await within(await screen.findByRole('listbox')).findByText(text));
  };

  it('asks for at least one member, then caps the batch at the policy', async () => {
    renderPage([coinUserSearchMock('as', users)]);
    await screen.findByTestId('generate-cards-form');
    type(/^Batch name/, 'VIP');
    type(/^Duncit Coins on each card/, '2000');
    const box = await chooseMembers();
    submit();
    expect(await screen.findByText('Choose at least one member.')).toBeInTheDocument();

    await pick(box, 'Asha Rao');
    await pick(box, 'Ravi Kumar');
    await pick(box, 'meera@duncit.com');
    expect(screen.getByTestId('generate-cards-summary')).toHaveTextContent('3 cards × 2,000 coins = 6,000 coins');
    submit();
    expect(await screen.findByText('Choose up to 2 members in one batch.')).toBeInTheDocument();
  });

  it('sends one card per chosen member with the expiry day', async () => {
    renderPage([
      coinUserSearchMock('as', users),
      generateCardsMock(
        { label: 'VIP', coins: 2000, quantity: null, user_ids: ['u-2'], expires_on: '2099-12-31' },
        { batch: makePhysicalBatch({ id: 'pb-8', quantity: 1, assigned: true }) },
      ),
    ]);
    await screen.findByTestId('generate-cards-form');
    type(/^Batch name/, 'VIP');
    type(/^Duncit Coins on each card/, '2000');
    fireEvent.change(screen.getByLabelText('Valid until'), { target: { value: '2099-12-31T12:00:00' } });
    const box = await chooseMembers();
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(await screen.findByText('ravi@duncit.com · +919800000002 · holds 40 coins')).toBeInTheDocument();
    await pick(box, 'Ravi Kumar');
    submit();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('1 cards generated'));
    expect(await screen.findByTestId('at-batch')).toBeInTheDocument();
  });
});
