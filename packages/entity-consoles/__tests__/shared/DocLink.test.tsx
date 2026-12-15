import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import DocLink from '../../src/shared/DocLink';

describe('DocLink', () => {
  it('opens a stored document in a new tab', () => {
    render(<DocLink label="Passport photo" url="https://cdn.duncit.com/p.jpg" />);
    const link = screen.getByRole('link', { name: 'Open' });
    expect(link).toHaveAttribute('href', 'https://cdn.duncit.com/p.jpg');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
    expect(screen.getByText('Passport photo')).toBeInTheDocument();
  });

  it('shows a dash, not a dead link, when nothing is stored', () => {
    render(<DocLink label="PAN card" url="" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
