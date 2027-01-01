import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import BadgeArt from '../BadgeArt';

describe('BadgeArt', () => {
  it('shows the server picture whole, not cropped to a circle', () => {
    const { container } = render(<BadgeArt src="https://img/host.png" width={56} height={58} />);
    const image = container.querySelector('img');
    expect(image).toHaveAttribute('src', 'https://img/host.png');
    expect(image).toHaveStyle({ objectFit: 'contain' });
    expect(image?.parentElement).toHaveClass('MuiAvatar-square');
    expect(image?.parentElement).toHaveStyle({ width: '56px', height: '58px' });
    expect(screen.queryByTestId('EmojiEventsOutlinedIcon')).not.toBeInTheDocument();
  });

  it.each([undefined, null, ''])('shows the trophy for a badge with no picture (%j)', (src) => {
    const { container } = render(<BadgeArt src={src} width={64} height={80} />);
    expect(container.querySelector('img')).toBeNull();
    const trophy = screen.getByTestId('EmojiEventsOutlinedIcon');
    expect(trophy.parentElement).toHaveClass('MuiAvatar-circular');
    expect(trophy.parentElement).toHaveStyle({ width: '64px', height: '64px' });
  });
});
