import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import IdentifierForm from './identifier.form';
import { identifierDefaults } from './identifier.types';

const type = (value: string) =>
  fireEvent.change(screen.getByTestId('field-identifier'), { target: { value } });

describe('IdentifierForm', () => {
  it('hands up a usable address with the default dial code', async () => {
    const onSubmit = vi.fn();
    render(<IdentifierForm initialValues={identifierDefaults} onSubmit={onSubmit} />);
    type('asha@example.test');
    fireEvent.click(screen.getByTestId('identifier-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ identifier: 'asha@example.test', phoneExtension: '+91' });
  });

  it('refuses something that is neither an address nor a number', async () => {
    const onSubmit = vi.fn();
    render(<IdentifierForm initialValues={identifierDefaults} onSubmit={onSubmit} />);
    type('asha@');
    fireEvent.click(screen.getByTestId('identifier-submit'));
    await waitFor(() => expect(screen.getByTestId('field-identifier')).toHaveAttribute('aria-invalid', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
