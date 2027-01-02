import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import FollowButton from '../FollowButton';

describe('FollowButton', () => {
  it('is a small pill on a row and follows on click', () => {
    const onToggle = vi.fn();
    render(<FollowButton status="NONE" onToggle={onToggle} />);
    const button = screen.getByTestId('follow-button');
    expect(button.className).toContain('MuiButton-sizeSmall');
    expect(button.className).not.toContain('MuiButton-fullWidth');

    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('spans its card at large size on a profile', () => {
    render(<FollowButton fullWidth status="FOLLOWING" onToggle={vi.fn()} />);
    const button = screen.getByTestId('follow-button');
    expect(button.className).toContain('MuiButton-sizeLarge');
    expect(button.className).toContain('MuiButton-fullWidth');
    expect(button).toHaveTextContent('Following');
  });
});
