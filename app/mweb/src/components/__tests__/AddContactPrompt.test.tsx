import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AddContactPrompt from '../AddContactPrompt';

vi.mock('../../pages/account-page/contact-change/ChangeContactDialog', () => ({
  default: (p: { channel: string | null; snapshot: object; onSaved: () => void; onClose: () => void }) =>
    p.channel && (
      <div data-testid="change-contact" data-channel={p.channel} data-snapshot={JSON.stringify(p.snapshot)}>
        <button type="button" data-testid="change-saved" onClick={p.onSaved}>
          saved
        </button>
        <button type="button" data-testid="change-closed" onClick={p.onClose}>
          closed
        </button>
      </div>
    ),
}));

describe('AddContactPrompt', () => {
  it('opens the add step for its channel on press, and closes it again', () => {
    render(<AddContactPrompt channel="WHATSAPP" testId="add" label="Add a number" />);
    expect(screen.queryByTestId('change-contact')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add a number' }));
    expect(screen.getByTestId('change-contact')).toHaveAttribute('data-channel', 'WHATSAPP');
    // An add starts from an empty box, never from a value on the account.
    expect(screen.getByTestId('change-contact')).toHaveAttribute('data-snapshot', '{}');
    // Nobody is waiting on the result here, so saving must not break.
    fireEvent.click(screen.getByTestId('change-saved'));
    fireEvent.click(screen.getByTestId('change-closed'));
    expect(screen.queryByTestId('change-contact')).not.toBeInTheDocument();
  });

  it('says what adding it unlocks, and reports a stored contact', () => {
    const onAdded = vi.fn();
    render(<AddContactPrompt channel="EMAIL" testId="add" label="Add email" hint="For receipts" onAdded={onAdded} />);
    expect(screen.getByText('For receipts')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add'));
    fireEvent.click(screen.getByTestId('change-saved'));
    expect(onAdded).toHaveBeenCalledTimes(1);
  });
});
