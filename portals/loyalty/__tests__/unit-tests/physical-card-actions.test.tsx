/**
 * Loyalty > Physical Gift Cards > one card — the two things a writer can do:
 * read the passcode behind an audited reveal, and cancel a live card with a
 * reason.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PhysicalCardDetailPage } from '../../src/pages/gift-cards/physical';
import PasscodeReveal from '../../src/pages/gift-cards/physical/card/PasscodeReveal';
import VoidCardForm from '../../src/pages/gift-cards/physical/card/void-card';
import { notifyError, notifySuccess } from './mocks/dialogs';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import {
  makeCardDetail,
  makePhysicalCard,
  makePhysicalEvent,
  physicalCardDetailMock,
  physicalPasscodeMock,
  voidCardMock,
} from '../mocks/physical.mock';

beforeEach(() => {
  resetUserContext();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
  notifySuccess.mockClear();
  notifyError.mockClear();
});

const PATH = '/gift-cards/physical/cards/:id';
const ENTRY = '/gift-cards/physical/cards/pc-1';
const voidedDetail = makeCardDetail({
  card: makePhysicalCard({ status: 'VOID', voided_at: '2026-10-03T10:00:00.000Z', voided_by_name: 'Neha Ops', void_reason: 'lost' }),
});

const openVoid = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel card' }));
  return screen.findByRole('dialog', { name: 'Cancel this card?' });
};
const typeReason = (dialog: HTMLElement, value: string) =>
  fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), { target: { value } });

describe('cancelling a card', () => {
  it('asks why, sends the trimmed reason, says so and shows the card as cancelled', async () => {
    renderWithProviders(<PhysicalCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [physicalCardDetailMock('pc-1'), voidCardMock('pc-1', 'lost'), physicalCardDetailMock('pc-1', voidedDetail)],
    });
    const dialog = await openVoid();
    expect(within(dialog).getByText('A cancelled card can never be redeemed. This cannot be undone.')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel card' }));
    expect(await within(dialog).findByText('Say why the card is being cancelled.')).toBeInTheDocument();

    typeReason(dialog, '  lost  ');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel card' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Card cancelled'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Cancelled by')).toBeInTheDocument();
  });

  it('keeps the dialog open with the server’s reason when it refuses', async () => {
    renderWithProviders(<PhysicalCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [physicalCardDetailMock('pc-1'), voidCardMock('pc-1', 'lost', 'This card was already redeemed.')],
    });
    const dialog = await openVoid();
    typeReason(dialog, 'lost');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel card' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This card was already redeemed.');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('falls back to its own words when the failure carries none, and starts clean when reopened', async () => {
    renderWithProviders(<PhysicalCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [physicalCardDetailMock('pc-1'), { request: voidCardMock('pc-1', 'lost').request, error: new Error('') }],
    });
    let dialog = await openVoid();
    typeReason(dialog, 'lost');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel card' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The card could not be cancelled. Please try again.');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep card' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    dialog = await openVoid();
    expect(within(dialog).getByRole('textbox', { name: /Reason/ })).toHaveValue('');
  });
});

describe('VoidCardForm', () => {
  it('refuses a reason longer than the server stores', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<VoidCardForm open busy={false} onCancel={vi.fn()} onSubmit={onSubmit} />);
    const dialog = screen.getByRole('dialog');
    typeReason(dialog, 'x'.repeat(301));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel card' }));
    expect(await within(dialog).findByText('Keep the reason to 300 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes on Escape when idle, and cannot be dismissed or kept while cancelling', () => {
    const onCancel = vi.fn();
    const { rerender } = renderWithProviders(<VoidCardForm open busy={false} onCancel={onCancel} onSubmit={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(<VoidCardForm open busy onCancel={onCancel} onSubmit={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Keep card' })).toBeDisabled();
  });
});

describe('revealing the passcode', () => {
  it('shows it after a fresh read, refreshes the history, and hides it again', async () => {
    const afterReveal = makeCardDetail({ events: [makePhysicalEvent({ id: 'pe-2', type: 'PASSCODE_VIEWED' })] });
    renderWithProviders(<PhysicalCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [physicalCardDetailMock('pc-1'), physicalPasscodeMock('pc-1', '1234567890124821'), physicalCardDetailMock('pc-1', afterReveal)],
    });
    expect(await screen.findByText('Every time a passcode is shown, the card history records who asked.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show passcode' }));
    expect(await screen.findByTestId('physical-passcode')).toHaveTextContent('1234567890124821');
    expect(await screen.findByTestId('card-event-pe-2')).toHaveTextContent('Passcode viewed');

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.queryByTestId('physical-passcode')).not.toBeInTheDocument();
    expect(screen.getByText('XXXX-XXXX-XXXX-4821')).toBeInTheDocument();
  });

  it('stays masked when the server answers with no passcode', async () => {
    const onRevealed = vi.fn();
    renderWithProviders(<PasscodeReveal cardId="pc-1" last4="4821" onRevealed={onRevealed} />, {
      mocks: [physicalPasscodeMock('pc-1', null)],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show passcode' }));
    await waitFor(() => expect(onRevealed).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('physical-passcode')).not.toBeInTheDocument();
    expect(screen.getByText('XXXX-XXXX-XXXX-4821')).toBeInTheDocument();
  });

  it('says the passcode could not be shown when the read fails', async () => {
    const onRevealed = vi.fn();
    renderWithProviders(<PasscodeReveal cardId="pc-1" last4="4821" onRevealed={onRevealed} />, {
      mocks: [physicalPasscodeMock('pc-1', new Error('forbidden'))],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show passcode' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The passcode could not be shown. Please try again.'));
    expect(onRevealed).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Show passcode' })).toBeEnabled();
  });
});
