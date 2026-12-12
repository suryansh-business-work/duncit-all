import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const cardProps = vi.fn();
vi.mock('../../../components/StudioAppCard', () => ({
  default: (props: Record<string, unknown>) => {
    cardProps(props);
    return <div data-testid="studio-app-card-stub" />;
  },
}));
vi.mock('@duncit/gig-jobs', () => ({ GigBoard: () => <div data-testid="gig-board-stub" /> }));
vi.mock('../GigsShell', () => ({
  default: ({ children, testId }: { children: ReactNode; testId: string }) => <div data-testid={testId}>{children}</div>,
}));

import GigsPage from '..';

describe('GigsPage', () => {
  it('shows the Gig Jobs board, then the card for the Gig Jobs app', () => {
    render(<GigsPage />);
    const page = screen.getByTestId('gigs-page');
    expect(Array.from(page.children).map((child) => child.getAttribute('data-testid'))).toEqual(['gig-board-stub', 'studio-app-card-stub']);
    expect(cardProps).toHaveBeenCalledWith({ target: { studio: 'gig' } });
  });
});
