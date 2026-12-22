/**
 * Send to Marketing: more partners than one audience takes are refused before
 * anything is sent, and a failed send says so and keeps the dialog open.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import SendAudienceDialog from '../../../src/pages/partners/SendAudienceDialog';
import { CREATE_ENGAGEMENT_AUDIENCE } from '../../../src/lib/queries';
import { partner, renderAt } from '../../fixtures';

const { notifySuccess, notifyError } = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess,
  notifyError,
}));

const onClose = vi.fn();
const onSent = vi.fn();

beforeEach(() => {
  notifySuccess.mockClear();
  notifyError.mockClear();
  onClose.mockClear();
  onSent.mockClear();
});

describe('SendAudienceDialog', () => {
  it('refuses more than 1000 partners at once and offers only to close', () => {
    const many = Array.from({ length: 1001 }, (_, i) => partner({ id: `p${i}` }));
    renderAt(<SendAudienceDialog open partners={many} onClose={onClose} onSent={onSent} />);
    expect(screen.getByTestId('send-audience-too-many')).toHaveTextContent('Pick at most 1000 partners at a time.');
    expect(screen.queryByTestId('send-audience-form')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('send-audience-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when the audience cannot be made, and keeps the dialog', async () => {
    const failing: MockedResponse = {
      request: { query: CREATE_ENGAGEMENT_AUDIENCE, variables: { input: { name: 'Quiet hosts', description: 'No pods since Diwali', partner_ids: ['p1'] } } },
      result: { errors: [{ message: 'None of those accounts exist any more' }] },
    };
    renderAt(<SendAudienceDialog open partners={[partner()]} onClose={onClose} onSent={onSent} />, { mocks: [failing] });
    fireEvent.change(screen.getByTestId('send-audience-name'), { target: { value: 'Quiet hosts' } });
    fireEvent.change(screen.getByTestId('send-audience-description'), { target: { value: 'No pods since Diwali' } });
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The audience could not be made. Please try again.'));
    expect(onSent).not.toHaveBeenCalled();
    expect(screen.getByTestId('send-audience-form')).toBeInTheDocument();
  });

  it('treats an answer without an audience as a failure', async () => {
    const empty: MockedResponse = {
      request: { query: CREATE_ENGAGEMENT_AUDIENCE, variables: { input: { name: 'Quiet hosts', description: '', partner_ids: ['p1'] } } },
      result: { data: null },
    };
    renderAt(<SendAudienceDialog open partners={[partner()]} onClose={onClose} onSent={onSent} />, { mocks: [empty] });
    fireEvent.change(screen.getByTestId('send-audience-name'), { target: { value: 'Quiet hosts' } });
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The audience could not be made. Please try again.'));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(onSent).not.toHaveBeenCalled();
  });
});
