import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CopyButton } from '../src/CopyButton';

const copyToClipboard = vi.hoisted(() => vi.fn());
const notifySuccess = vi.hoisted(() => vi.fn());
const notifyError = vi.hoisted(() => vi.fn());

vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  copyToClipboard,
}));
vi.mock('@duncit/dialogs', () => ({ notifySuccess, notifyError }));

describe('CopyButton', () => {
  beforeEach(() => {
    copyToClipboard.mockReset();
    notifySuccess.mockReset();
    notifyError.mockReset();
  });

  it('is named by its label and copies the exact text, toasting the done message', async () => {
    copyToClipboard.mockResolvedValue(true);
    render(<CopyButton text="https://mcp.duncit.com/mcp" label="Copy the URL" doneMessage="URL copied" failedMessage="Could not copy" />);

    await userEvent.click(screen.getByRole('button', { name: 'Copy the URL' }));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('URL copied'));
    expect(copyToClipboard).toHaveBeenCalledWith('https://mcp.duncit.com/mcp');
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('says so when the clipboard refuses instead of claiming success', async () => {
    copyToClipboard.mockResolvedValue(false);
    render(<CopyButton text="secret-free value" label="Copy" doneMessage="Copied" failedMessage="Could not copy" />);

    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not copy'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('does nothing while disabled', async () => {
    render(<CopyButton text="x" label="Copy" doneMessage="Copied" failedMessage="Could not copy" disabled />);

    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
    expect(copyToClipboard).not.toHaveBeenCalled();
  });
});
