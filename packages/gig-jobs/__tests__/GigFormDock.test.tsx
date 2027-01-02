/** The post form's bottom bar: Cancel or Back, and the way forward. */
import type { ComponentProps, FormEvent } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GigFormDock from '../src/form/gig-job/GigFormDock';

const mount = (over: Partial<ComponentProps<typeof GigFormDock>> = {}) => {
  const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
  const props = { step: 0, editing: false, busy: false, onCancel: vi.fn(), onPrevious: vi.fn(), ...over };
  render(
    <form onSubmit={onSubmit}>
      <GigFormDock {...props} />
    </form>,
  );
  return { ...props, onSubmit };
};

describe('the form dock', () => {
  it('cancels from the first step and submits to move on', () => {
    const { onCancel, onPrevious, onSubmit } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onPrevious).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next: when and where' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('goes back from a later step', () => {
    const { onCancel, onPrevious } = mount({ step: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByTestId('gig-form-submit')).toHaveTextContent('Next: contact');
  });

  it.each([
    [false, 'Post gig'],
    [true, 'Save changes'],
  ])('finishes on the last step (editing: %s)', (editing, label) => {
    mount({ step: 2, editing });
    expect(screen.getByRole('button', { name: label })).toBeEnabled();
  });

  it('holds both buttons while saving', () => {
    mount({ step: 2, busy: true });
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByTestId('gig-form-submit')).toBeDisabled();
  });
});
