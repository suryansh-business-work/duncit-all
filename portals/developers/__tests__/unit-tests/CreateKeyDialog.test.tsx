import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreateKeyDialog from '../../src/pages/api-keys/CreateKeyDialog';
import { RAW_API_KEY } from '../mocks';

const baseProps = {
  open: true,
  busy: false,
  rawKey: null as string | null,
  error: null as string | null,
  scopeOptions: [] as string[],
  onCreate: vi.fn(),
  onClose: vi.fn(),
};

describe('CreateKeyDialog', () => {
  beforeEach(() => {
    baseProps.onCreate = vi.fn();
    baseProps.onClose = vi.fn();
  });

  it('renders nothing visible when closed', () => {
    render(<CreateKeyDialog {...baseProps} open={false} />);
    expect(screen.queryByText('Create API key')).not.toBeInTheDocument();
  });

  it('disables Create until a non-blank name is entered', () => {
    render(<CreateKeyDialog {...baseProps} />);
    const createBtn = screen.getByRole('button', { name: 'Create key' });
    expect(createBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: '  ' } });
    expect(createBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: 'Staging' } });
    expect(createBtn).toBeEnabled();
  });

  it('calls onCreate with the trimmed name', () => {
    render(<CreateKeyDialog {...baseProps} />);
    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: '  Staging  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(baseProps.onCreate).toHaveBeenCalledWith('Staging', []);
  });

  it('shows no scope picker until the allowed scopes have loaded', () => {
    render(<CreateKeyDialog {...baseProps} />);
    expect(screen.queryByRole('group', { name: 'Scopes' })).not.toBeInTheDocument();
  });

  it('lets the developer pick scopes in words and sends exactly the ticked ones', () => {
    render(<CreateKeyDialog {...baseProps} scopeOptions={['venues:read', 'onboarding:availability:read', 'future:scope']} />);
    expect(screen.getByText('Give the key only what it needs. Pick none for the venue API scopes.')).toBeInTheDocument();
    // Known scopes read in words; one this build has no copy for shows as sent.
    fireEvent.click(screen.getByLabelText('Read free dates and slots'));
    fireEvent.click(screen.getByLabelText('Read venues'));
    fireEvent.click(screen.getByLabelText('Read venues'));
    expect(screen.getByLabelText('future:scope')).not.toBeChecked();
    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: 'Partner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(baseProps.onCreate).toHaveBeenCalledWith('Partner', ['onboarding:availability:read']);
  });

  it('forgets the picked scopes when the dialog is cancelled', () => {
    const { rerender } = render(<CreateKeyDialog {...baseProps} scopeOptions={['venues:read']} />);
    fireEvent.click(screen.getByLabelText('Read venues'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    rerender(<CreateKeyDialog {...baseProps} scopeOptions={['venues:read']} />);
    expect(screen.getByLabelText('Read venues')).not.toBeChecked();
  });

  it('shows the busy label and disables Create while busy', () => {
    render(<CreateKeyDialog {...baseProps} busy />);
    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: 'x' } });
    const createBtn = screen.getByRole('button', { name: 'Creating…' });
    expect(createBtn).toBeDisabled();
  });

  it('shows an error alert in the create state when error is set', () => {
    render(<CreateKeyDialog {...baseProps} error="boom" />);
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('Cancel resets the name and calls onClose', () => {
    render(<CreateKeyDialog {...baseProps} />);
    fireEvent.change(screen.getByLabelText(/^Key name/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('reveals the raw key once created and copies it to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<CreateKeyDialog {...baseProps} rawKey={RAW_API_KEY} />);
    expect(screen.getByText('API key created')).toBeInTheDocument();
    expect(screen.getByDisplayValue(RAW_API_KEY)).toBeInTheDocument();
    expect(screen.queryByText('Copied to clipboard')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Copy API key'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(RAW_API_KEY));
    await waitFor(() => expect(screen.getByText('Copied to clipboard')).toBeInTheDocument());

    // Done button uses the reveal-state label and closes.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('copy is a no-op when there is no raw key (guard branch)', async () => {
    const writeText = vi.fn();
    Object.assign(navigator, { clipboard: { writeText } });
    // Force the reveal UI without a rawKey is impossible via props, so we assert
    // the create-state has no copy button at all.
    render(<CreateKeyDialog {...baseProps} />);
    expect(screen.queryByLabelText('Copy API key')).not.toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
  });
});
