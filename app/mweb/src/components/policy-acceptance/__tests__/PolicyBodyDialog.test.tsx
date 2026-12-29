import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import PolicyBodyDialog from '../PolicyBodyDialog';
import type { SignupPolicy } from '../useSignupPolicies';

const POLICIES: SignupPolicy[] = [
  { id: 'p1', slug: 'terms', title: 'Terms', content: '<p>Terms body</p>' },
  { id: 'p2', slug: 'privacy', title: 'Privacy', content: '<p>Privacy body</p>' },
];

describe('PolicyBodyDialog', () => {
  it('shows the policy title and its HTML body, and closes', () => {
    const onClose = vi.fn();
    render(<PolicyBodyDialog policy={POLICIES[0]} onClose={onClose} />);
    expect(screen.getByText('Terms')).toBeInTheDocument();
    expect(screen.getByTestId('policy-acceptance-reader')).toContainHTML('<p>Terms body</p>');
    fireEvent.click(screen.getByTestId('policy-body-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing while no policy is open', () => {
    render(<PolicyBodyDialog policy={null} onClose={vi.fn()} />);
    expect(screen.queryByTestId('policy-body-dialog')).not.toBeInTheDocument();
  });
});
