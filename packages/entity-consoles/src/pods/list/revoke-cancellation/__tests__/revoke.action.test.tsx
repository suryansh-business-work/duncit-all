import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import RevokeCancellationAction from '..';
import { needsReplacement, preview, previewMock, revokeMock } from './revoke.fixtures';

const mount = (mocks: MockedResponse[]) => renderWithProviders(<RevokeCancellationAction podId="pod-1" podTitle="Sunday Chess" />, { mocks });
const trigger = () => screen.getByRole('button', { name: 'Reopen pod' });
const confirmIn = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Reopen pod' });

describe('RevokeCancellationAction', () => {
  it('stays disabled, with the reason on hover, when the pod is not cancelled', async () => {
    mount([previewMock(preview({ is_cancelled: false, can_revoke: false, blocked_reason: 'NOT_CANCELLED', blocked_reasons: ['NOT_CANCELLED'] }))]);
    expect(trigger()).toBeDisabled();
    await waitFor(() => expect(trigger().parentElement).toHaveAttribute('aria-label', 'This pod is not cancelled — there is nothing to revoke.'));
  });

  it('explains a reopen blocked after the pod start with the start in the hint', async () => {
    mount([previewMock(preview({ can_revoke: false, blocked_reason: 'POD_DATE_PASSED', blocked_reasons: ['POD_DATE_PASSED'] }))]);
    await waitFor(() => expect(trigger().parentElement?.getAttribute('aria-label')).toMatch(/^This pod started on .+\./));
    expect(trigger()).toBeDisabled();
  });

  it('reopens on its own slot, closes the dialog and reports success', async () => {
    mount([previewMock(preview()), revokeMock(null)]);
    await waitFor(() => expect(trigger()).toBeEnabled());
    fireEvent.click(trigger());
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Reopen this pod?');
    fireEvent.click(confirmIn(dialog));
    expect(await screen.findByText('Pod reopened — it is visible again.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Reopen this pod?')).not.toBeInTheDocument());
  });

  it('opens even though the slot is gone, and reopens on the replacement the server approved', async () => {
    const approved = needsReplacement({ can_revoke: true, blocked_reason: null, blocked_reasons: [] });
    mount([previewMock(needsReplacement()), previewMock(approved, 'slot-new'), revokeMock('slot-new')]);
    await waitFor(() => expect(trigger()).toBeEnabled());
    fireEvent.click(trigger());
    const dialog = await screen.findByRole('dialog');
    expect(confirmIn(dialog)).toBeDisabled();

    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: /Lawn/ }));
    await waitFor(() => expect(confirmIn(dialog)).toBeEnabled());
    fireEvent.click(confirmIn(dialog));
    expect(await screen.findByText('Pod reopened — it is visible again.')).toBeInTheDocument();
  });

  it('keeps the dialog open and shows the server error when the reopen fails', async () => {
    mount([previewMock(preview()), revokeMock(null, new GraphQLError('This slot is no longer available. Pick another slot.'))]);
    await waitFor(() => expect(trigger()).toBeEnabled());
    fireEvent.click(trigger());
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(confirmIn(dialog));
    expect(await screen.findByText('This slot is no longer available. Pick another slot.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes without reopening when the admin keeps it cancelled', async () => {
    mount([previewMock(preview({ refunds: [] }))]);
    await waitFor(() => expect(trigger()).toBeEnabled());
    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole('button', { name: 'Keep it cancelled' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Pod reopened — it is visible again.')).not.toBeInTheDocument();
  });
});
