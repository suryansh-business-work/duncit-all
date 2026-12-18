import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { strategicFallbackT as t } from '@duncit/strategic-network';
import { ShortlistForm } from '.';

const open = () => {
  const props = { onClose: vi.fn(), onSubmit: vi.fn(async () => undefined) };
  render(<ShortlistForm {...props} />);
  return props;
};
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const save = () => fireEvent.click(screen.getByTestId('shortlist-submit'));

describe('ShortlistForm', () => {
  it('saves a trimmed name and note', async () => {
    const { onSubmit } = open();
    type('shortlist-name', '  January partners ');
    type('shortlist-note', ' Call first ');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]).toEqual(expect.arrayContaining([{ name: 'January partners', note: 'Call first' }]));
  });

  it('needs a name that is not just spaces', async () => {
    const { onSubmit } = open();
    type('shortlist-name', '   ');
    save();
    expect(await screen.findByText(t('strategic.shortlist.nameRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes 120 and 1000 characters and no more', async () => {
    const { onSubmit } = open();
    type('shortlist-name', 'n'.repeat(121));
    type('shortlist-note', 'x'.repeat(1001));
    save();
    expect(await screen.findByText(t('strategic.shortlist.nameLong', { vars: { max: 120 } }))).toBeInTheDocument();
    expect(screen.getByText(t('strategic.shortlist.noteLong', { vars: { max: 1000 } }))).toBeInTheDocument();
    type('shortlist-name', 'n'.repeat(120));
    type('shortlist-note', 'x'.repeat(1000));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it('closes on Cancel', () => {
    const { onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.cancel') }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
