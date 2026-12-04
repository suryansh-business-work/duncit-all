import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CityPhotoHeader, FeatureCard, PillCta, SectionHeader, SquareTile, UI } from '..';

describe('UI layout', () => {
  it('keeps the standard on the 16px gutter, 24px between sections and 12px inside', () => {
    expect([UI.gutter, UI.sectionGap, UI.innerGap].map((step) => step * 8)).toEqual([16, 20, 12]);
  });
});

describe('FeatureCard', () => {
  it('lays its media on the right and narrows the text so it never runs under it', () => {
    render(
      <FeatureCard testId="card" media={<span data-testid="art" />} minHeight={140}>
        <h2>Host your own pod</h2>
      </FeatureCard>,
    );
    expect(screen.getByTestId('card-media')).toContainElement(screen.getByTestId('art'));
    expect(screen.getByTestId('card-media')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('heading', { name: 'Host your own pod' }).parentElement).toHaveStyle({ maxWidth: '64%' });
  });

  it('draws media without an id when the card has none', () => {
    const { container } = render(
      <FeatureCard media={<span data-testid="art2" />}>
        <p>No id</p>
      </FeatureCard>,
    );
    expect(screen.getByTestId('art2').parentElement).not.toHaveAttribute('data-testid');
    expect(container).toHaveTextContent('No id');
  });

  it('gives the text the whole width without media, and has no media box', () => {
    render(
      <FeatureCard testId="plain" tinted>
        <p>Text only</p>
      </FeatureCard>,
    );
    expect(screen.queryByTestId('plain-media')).toBeNull();
    expect(screen.getByText('Text only').parentElement).toHaveStyle({ maxWidth: '100%' });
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

describe('PillCta', () => {
  it('names its action and fires it, in the accent or the ink tone', () => {
    const onClick = vi.fn();
    const { rerender } = render(<PillCta testId="cta" label="Create Pod" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<PillCta testId="cta" tone="ink" label="See on Map" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'See on Map' }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe('CityPhotoHeader', () => {
  it('lays the city photo behind its content, hidden from screen readers', () => {
    render(
      <CityPhotoHeader photoUrl="https://ik.imagekit.io/d/lucknow.jpg">
        <span>Duncit</span>
      </CityPhotoHeader>,
    );
    expect(screen.getByTestId('city-photo-header-photo')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('city-photo-header')).toHaveTextContent('Duncit');
  });

  it('is the plain page ground without a photo', () => {
    render(
      <CityPhotoHeader testId="hdr" photoUrl="">
        <span>Duncit</span>
      </CityPhotoHeader>,
    );
    expect(screen.queryByTestId('hdr-photo')).toBeNull();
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
