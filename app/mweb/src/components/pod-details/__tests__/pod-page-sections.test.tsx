import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import PodAboutSection from '../PodAboutSection';
import PodAccordion from '../PodAccordion';
import PodChipList from '../PodChipList';
import PodClubSection from '../PodClubSection';
import PodGoingRow from '../PodGoingRow';
import PodHostsSection from '../PodHostsSection';

vi.mock('../../moments/MomentLightbox', () => ({
  default: ({ index, onClose }: { index: number | null; onClose: () => void }) =>
    index === null ? null : <button onClick={onClose}>{`moment:${index}`}</button>,
}));

const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
const show = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={ui} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe('PodGoingRow', () => {
  const row = (pod: object, isExpired = false) =>
    show(<PodGoingRow pod={pod} attendees={[]} spotFills={[]} isExpired={isExpired} />);

  it('says who is going and how many spots are left', () => {
    row({ pod_attendees: ['a'], pod_hosts_id: ['h'], no_of_spots: 15 });
    expect(screen.getByTestId('pod-quick-stats')).toHaveTextContent('1 going · 14 spots left');
    expect(screen.queryByTestId('pod-info-joined-stat')).toBeNull();
  });

  it('counts the last spot in the singular', () => {
    row({ pod_attendees: ['a'], no_of_spots: 2 });
    expect(screen.getByTestId('pod-info-spots-left-stat')).toHaveTextContent(/^1 spot left$/);
  });

  it('promises no spots on a pod with no seat cap', () => {
    row({});
    expect(screen.getByTestId('pod-quick-stats')).toHaveTextContent(/^0 going$/);
    expect(screen.getByText('Be the first to join!')).toBeInTheDocument();
  });

  it('says how many joined, never attended, once the pod is over', () => {
    row({ pod_attendees: ['a'], no_of_spots: 15 }, true);
    expect(screen.getByTestId('pod-quick-stats')).toHaveTextContent(/^Joined 1 of 15$/);
    // The tour's spots step still has something to point at.
    expect(screen.getByTestId('pod-quick-stats')).toHaveAttribute('data-tour', 'pod-spots');
  });

  it('never claims a capacity smaller than the seats that were taken', () => {
    row({ pod_attendees: ['a'], seats_taken: 6, no_of_spots: 4 }, true);
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent(/^Joined 6 of 6$/);
  });

  it('gives just the count when an ended pod had no seat cap', () => {
    row({ pod_attendees: ['a'] }, true);
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent(/^Joined 1$/);
  });
});

describe('PodClubSection', () => {
  const club = {
    club_id: 'c1',
    club_name: 'Kala Collective',
    club_description: 'We make things.',
    club_feature_images_and_videos: [{ url: 'https://img/cover.jpg', type: 'IMAGE' }],
    club_moments: [{ url: 'https://img/m1.jpg', type: 'IMAGE' }],
  };

  it('opens the club from its cover', () => {
    const { container } = show(<PodClubSection club={club} categoryCrumbs={['Arts']} />);
    expect(container.querySelector('img[src*="cover.jpg"]')).not.toBeNull();
    expect(screen.getByText('We make things.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pod-view-club'));
    expect(screen.getByTestId('where')).toHaveTextContent('/club/c1');
  });

  it('opens a moment and closes it', () => {
    show(<PodClubSection club={club} />);
    fireEvent.click(screen.getByTestId('pod-club-moment-https://img/m1.jpg').querySelector('button, [role="button"], img, div')!);
    fireEvent.click(screen.getByText('moment:0'));
    expect(screen.queryByText('moment:0')).toBeNull();
  });

  it('keeps its name readable with no cover, and goes nowhere without an id', () => {
    const { container } = show(<PodClubSection club={{ club_name: 'Bare' }} />);
    expect(container.querySelector('img')).toBeNull();
    fireEvent.click(screen.getByTestId('pod-view-club'));
    expect(screen.getByTestId('pod-club-name')).toHaveTextContent('Bare');
  });

  it('says so when the club is gone', () => {
    show(<PodClubSection club={null} />);
    expect(screen.getByTestId('pod-club-unavailable')).toBeInTheDocument();
  });
});

describe('PodHostsSection', () => {
  it('opens the profile of the host that was pressed', () => {
    show(<PodHostsSection hosts={[{ user_id: 'u1', full_name: 'Rohan' }, { user_id: 'u2', full_name: null }]} />);
    expect(screen.getByTestId('host-row-u1')).toHaveTextContent('RohanHostView');
    fireEvent.click(screen.getByTestId('host-row-u2'));
    expect(screen.getByTestId('where')).toHaveTextContent('/u/u2');
  });

  it('says so when no host is on file', () => {
    show(<PodHostsSection hosts={[]} />);
    expect(screen.getByTestId('pod-hosts-empty')).toBeInTheDocument();
  });
});

describe('PodAboutSection', () => {
  it('folds a long description and unfolds it', () => {
    show(<PodAboutSection description={'a'.repeat(260)} info="Bring socks" />);
    expect(screen.getByTestId('pod-about-text').textContent).toHaveLength(201);
    fireEvent.click(screen.getByTestId('pod-about-toggle'));
    expect(screen.getByTestId('pod-about-text').textContent).toHaveLength(260);
    fireEvent.click(screen.getByTestId('pod-about-toggle'));
    expect(screen.getByTestId('pod-about-text').textContent).toHaveLength(201);
    expect(screen.getByTestId('pod-about-info')).toHaveTextContent('Bring socks');
  });

  it('says so when there is no description', () => {
    show(<PodAboutSection description={null} />);
    expect(screen.getByTestId('pod-about-empty')).toBeInTheDocument();
  });
});

describe('PodAccordion and PodChipList', () => {
  it('drops the icon and the card on a plain row, and keeps both otherwise', () => {
    const icon = <i data-testid="icon" />;
    const { rerender } = render(<PodAccordion id="row" title="Row" icon={icon} plain expanded={false} onChange={vi.fn()}>body</PodAccordion>);
    expect(screen.queryByTestId('icon')).toBeNull();
    rerender(<PodAccordion id="row" title="Row" icon={icon} error expanded={false} onChange={vi.fn()}>body</PodAccordion>);
    expect(screen.getByTestId('icon')).toBeInTheDocument();
    rerender(<PodAccordion id="row" title="Row" icon={icon} expanded={false} onChange={vi.fn()}>body</PodAccordion>);
    expect(screen.getByRole('button', { name: 'Row' })).toBeInTheDocument();
  });

  it('lists every item, repeats included', () => {
    render(<PodChipList items={['Clay', 'Clay', 'Apron']} tint="success" />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Clay', 'Clay', 'Apron']);
  });
});
