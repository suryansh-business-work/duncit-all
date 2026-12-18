import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GENERIC_ERROR_MESSAGE } from '@duncit/utils';
import { answerOf, attempt, CrmStatusChip, OnboardingStatusChip, ResearchStatusChip, ScoreChip, TypeChip } from '../src';
import FactList from '../src/FactList';
import LinkButton from '../src/LinkButton';
import TypeFilter from '../src/results/TypeFilter';
import { en, renderWithProviders } from './testkit';

describe('chips', () => {
  it('words every status the same way everywhere', () => {
    render(
      <>
        <TypeChip type="COMMUNITY" />
        <CrmStatusChip status="PENDING" />
        <OnboardingStatusChip status="IN_PROGRESS" />
        <ResearchStatusChip status="FAILED" />
      </>
    );
    for (const key of ['strategic.types.COMMUNITY', 'strategic.crmStatuses.PENDING', 'strategic.onboardingStatuses.IN_PROGRESS', 'strategic.researchStatuses.FAILED']) {
      expect(screen.getByText(en(key))).toBeInTheDocument();
    }
  });

  it('rounds a score, and says an unscored one is not scored instead of 0', () => {
    render(
      <>
        <ScoreChip score={71.6} />
        <ScoreChip score={0} label="Fit" />
        <ScoreChip score={undefined} label="Quality" />
        <ScoreChip score={null} />
      </>
    );
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.getByText('Fit: 0')).toBeInTheDocument();
    expect(screen.getByText(`Quality: ${en('strategic.anchor.notScored')}`)).toBeInTheDocument();
    expect(screen.getByText(en('strategic.anchor.notScored'))).toBeInTheDocument();
  });
});

describe('FactList and LinkButton', () => {
  it('pairs each label with its value', () => {
    render(<FactList facts={[{ label: 'City', value: 'Lucknow' }]} />);
    expect(screen.getByRole('term')).toHaveTextContent('City');
    expect(screen.getByRole('definition')).toHaveTextContent('Lucknow');
  });

  it('opens in its own tab without handing over the opener, and is absent without a page', () => {
    const { rerender } = render(<LinkButton href="https://example.com">Open</LinkButton>);
    const link = screen.getByRole('link', { name: 'Open' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    rerender(<LinkButton href={null}>Open</LinkButton>);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('attempt and answerOf', () => {
  it('reports what went wrong and answers false', async () => {
    renderWithProviders(<p>page</p>);
    await expect(attempt(async () => 1)).resolves.toBe(true);
    await expect(attempt(() => Promise.reject(new Error('No place found')))).resolves.toBe(false);
    expect(await screen.findByText('No place found')).toBeInTheDocument();
  });

  it('treats an empty answer as a failure', async () => {
    expect(answerOf({ data: { ok: 1 } })).toEqual({ ok: 1 });
    renderWithProviders(<p>page</p>);
    await expect(attempt(async () => answerOf({ data: null }))).resolves.toBe(false);
    expect(await screen.findByText(GENERIC_ERROR_MESSAGE)).toBeInTheDocument();
  });
});

describe('TypeFilter', () => {
  it('turns a type off and on again, in the fixed order', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<TypeFilter value={['HOST', 'VENUE', 'COMMUNITY']} onChange={onChange} />);
    const venues = () => screen.getByRole('button', { name: en('strategic.typeTabs.VENUE') });
    expect(venues()).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(venues());
    expect(onChange).toHaveBeenLastCalledWith(['HOST', 'COMMUNITY']);
    rerender(<TypeFilter value={['HOST', 'COMMUNITY']} onChange={onChange} />);
    expect(venues()).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(venues());
    expect(onChange).toHaveBeenLastCalledWith(['HOST', 'VENUE', 'COMMUNITY']);
  });

  it('keeps the last type on: an empty filter would mean everything', async () => {
    const onChange = vi.fn();
    render(<TypeFilter value={['HOST']} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: en('strategic.typeTabs.HOST') }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
