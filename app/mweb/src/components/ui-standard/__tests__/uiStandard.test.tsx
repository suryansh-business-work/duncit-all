import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import { spacing } from '@duncit/auth-tokens';
import { AIRY, DateBlock, PhotoTile, SectionHeader, SquareTile, TicketEdge } from '..';

describe('AIRY spacing', () => {
  it('takes spacing.screen (15px) at the sides, spacing.sectionGap between sections and 16px under a title', () => {
    expect([AIRY.gutter, AIRY.section, AIRY.cluster, AIRY.title].map((step) => step * 8)).toEqual([spacing.screen, spacing.sectionGap, 24, 16]);
    expect(spacing.screen).toBe(15);
    expect(spacing.sectionGap).toBe(24);
  });
});

describe('PhotoTile', () => {
  it('is one button named by its label, its photo decoration', () => {
    const onClick = vi.fn();
    render(<PhotoTile testId="map" label="Pods on map" icon={MapOutlinedIcon} image="map.jpg" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pods on map' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByTestId('map').querySelector('img')).toHaveAttribute('src', 'map.jpg');
  });
});

describe("a ticket's parts", () => {
  it('keeps the date block and the tear line out of the way of a screen reader', () => {
    const { container } = render(
      <>
        <DateBlock day="03" month="Jan" testId="date" />
        <TicketEdge />
      </>,
    );
    expect(screen.getByTestId('date')).toHaveTextContent('03Jan');
    expect([...container.children].every((part) => part.getAttribute('aria-hidden') === 'true')).toBe(true);
  });
});

describe('SquareTile', () => {
  it('is a button that says whether it is selected and reports a press', () => {
    const onClick = vi.fn();
    const { rerender } = render(<SquareTile testId="tile" label="Creative" icon={<i data-testid="ic" />} selected={false} onClick={onClick} />);
    const tile = screen.getByRole('button', { name: 'Creative' });
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('ic')).toBeInTheDocument();
    fireEvent.click(tile);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<SquareTile testId="tile" label="Creative" icon={<i />} selected onClick={onClick} />);
    expect(tile).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('SectionHeader', () => {
  it('titles the section and offers See all with its own id', () => {
    const onAction = vi.fn();
    render(<SectionHeader testId="sec" actionTestId="sec-more" title="Upcoming at Aesthetic Club" actionLabel="See all" onAction={onAction} />);
    expect(screen.getByRole('heading', { name: 'Upcoming at Aesthetic Club' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('sec-more'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('gives the action an id from the section id when none is set', () => {
    render(<SectionHeader testId="prev" title="Previous Pods" actionLabel="See all" onAction={vi.fn()} />);
    expect(screen.getByTestId('prev-action')).toHaveTextContent('See all');
  });

  it('has no action without both a label and a handler', () => {
    render(<SectionHeader title="Previous Pods" actionLabel="See all" />);
    expect(screen.queryByTestId('section-header-action')).toBeNull();
  });
});
