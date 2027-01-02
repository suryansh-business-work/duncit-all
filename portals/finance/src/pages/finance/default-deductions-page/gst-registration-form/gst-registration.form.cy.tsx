import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GstRegistrationForm from './index';

type Props = ComponentProps<typeof GstRegistrationForm>;

const REGISTERED = { registered: true, gstin: '27AAAAA0000A1Z5', gst_pct: 18 };

const props = (over: Partial<Props> = {}): Props => ({
  values: REGISTERED,
  busy: false,
  onSubmit: vi.fn(),
  ...over,
});

const save = () => screen.getByRole('button', { name: /Save GST settings/ });
const rate = () => screen.getByRole('spinbutton', { name: /GST on tickets/ });

describe('GstRegistrationForm', () => {
  it('is named for the card and sends the values once something changed', async () => {
    const p = props();
    render(<GstRegistrationForm {...p} />);
    expect(screen.getByRole('form', { name: 'GST' })).toBeInTheDocument();
    expect(save()).toBeDisabled();
    fireEvent.change(rate(), { target: { value: '0' } });
    fireEvent.click(save());
    await waitFor(() => expect(p.onSubmit).toHaveBeenCalledWith({ registered: true, gstin: '27AAAAA0000A1Z5', gst_pct: 0 }));
  });

  it('keeps an unregistered GSTIN optional, but still refuses a malformed one', async () => {
    const p = props({ values: { registered: false, gstin: '', gst_pct: 18 } });
    render(<GstRegistrationForm {...p} />);
    fireEvent.change(screen.getByRole('textbox', { name: /GSTIN/ }), { target: { value: 'NOT-A-GSTIN' } });
    fireEvent.click(save());
    expect(await screen.findByText('Enter a valid 15-character GSTIN')).toBeInTheDocument();
    expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it("shows the server's refusal and cannot be sent twice while saving", () => {
    render(<GstRegistrationForm {...props({ busy: true, errorMessage: 'Only Finance can change GST' })} />);
    expect(screen.getByTestId('gst-registration-error')).toHaveTextContent('Only Finance can change GST');
    expect(save()).toBeDisabled();
  });

  it('re-opens clean on what the server stored', async () => {
    const p = props();
    const { rerender } = render(<GstRegistrationForm {...p} />);
    fireEvent.change(rate(), { target: { value: '5' } });
    await waitFor(() => expect(save()).toBeEnabled());
    rerender(<GstRegistrationForm {...p} values={{ ...REGISTERED, gst_pct: 5 }} />);
    await waitFor(() => expect(save()).toBeDisabled());
    expect(rate()).toHaveValue(5);
  });

  it('names the Act, and warns once the ticket rate is not one admissions are rated at', () => {
    render(<GstRegistrationForm {...props()} />);
    expect(screen.getByText(/^Rule: CGST Act s\.22 and s\.24/)).toBeInTheDocument();
    expect(screen.queryByText(/usually rated 18%/)).not.toBeInTheDocument();

    fireEvent.change(rate(), { target: { value: '12' } });
    expect(screen.getByText(/usually rated 18%/)).toBeInTheDocument();
  });
});
