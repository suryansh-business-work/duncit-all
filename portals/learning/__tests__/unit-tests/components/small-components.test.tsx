import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { fallbackT } from '@duncit/shell';
import FlagChips, { flagHint, flagLabel } from '../../../src/components/FlagChips';
import LabeledProgress from '../../../src/components/LabeledProgress';
import LanguageToggle from '../../../src/components/LanguageToggle';
import VideoCard from '../../../src/components/VideoCard';
import VideoCounts from '../../../src/components/VideoCounts';
import { renderScreen } from '../helpers/render';

describe('VideoCounts', () => {
  it('shows views, likes and comments in the short form with the exact count for screen readers', () => {
    render(<VideoCounts views={1200} likes={3} comments={1} />);

    const list = screen.getByRole('list', { name: 'Views, likes and comments' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual(['1200 views', '3 likes', '1 comment']);
    expect(items.map((item) => item.textContent)).toEqual(['1.2K', '3', '1']);
  });

  it('shows zero for a video nobody has seen', () => {
    render(<VideoCounts views={0} likes={0} comments={0} size="medium" />);

    expect(screen.getByLabelText('0 views').textContent).toBe('0');
  });
});

describe('LabeledProgress', () => {
  it('names the bar, shows the percentage when no text is given and keeps the value within 0 and 100', () => {
    const { rerender } = render(<LabeledProgress value={140} label="CRM: 4 of 10" />);
    const bar = screen.getByRole('progressbar', { name: 'CRM: 4 of 10' });
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(screen.getByText('100%')).toBeTruthy();

    rerender(<LabeledProgress value={-3} label="CRM: 4 of 10" text="none yet" />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByText('none yet')).toBeTruthy();
  });
});

describe('LanguageToggle', () => {
  it('marks the chosen language and reports a change to the other one', () => {
    const onChange = vi.fn();
    render(<LanguageToggle value="en" onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('hi');
  });

  it('does not report a click on the language that is already chosen', () => {
    const onChange = vi.fn();
    render(<LanguageToggle value="hi" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('flag words', () => {
  it('has plain words and a gentle hint for every known flag', () => {
    expect(flagLabel(fallbackT, 'skipped_ahead')).toBe('Skipped parts');
    expect(flagLabel(fallbackT, 'manual_tick')).toBe('Marked done by hand');
    expect(flagHint(fallbackT, 'sped_through')).toContain('faster than 2x');
  });

  it('makes a flag added after this build readable, with no hint', () => {
    expect(flagLabel(fallbackT, 'new_flag_kind')).toBe('new flag kind');
    expect(flagHint(fallbackT, 'new_flag_kind')).toBe('');
  });
});

describe('FlagChips', () => {
  it('says there is nothing to note when there are no flags', () => {
    render(<FlagChips flags={[]} />);

    expect(screen.getByText('Nothing to note')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('lists one chip per flag', () => {
    render(<FlagChips flags={['skipped_ahead', 'mostly_muted']} />);

    const list = screen.getByRole('list', { name: 'Notes on how it was watched' });
    expect(within(list).getAllByRole('listitem').map((chip) => chip.textContent)).toEqual(['Skipped parts', 'Mostly muted']);
  });
});

describe('VideoCard', () => {
  const props = {
    id: 'a',
    title: 'Making a call',
    thumbnailUrl: 'https://cdn.test/a.jpg',
    durationSec: 125,
    percent: 40,
    done: false,
    to: '/watch/a?p=crm',
    url: 'https://learning.test/watch/a',
  };

  it('opens the watch page from the card and shows its length and its progress', () => {
    renderScreen(<VideoCard {...props} caption="Calling basics" counts={{ views: 12, likes: 2, comments: 0 }} />, {});

    expect(screen.getByRole('link', { name: /Making a call/ }).getAttribute('href')).toBe('/watch/a?p=crm');
    expect(screen.getByText('2:05')).toBeTruthy();
    expect(screen.getByText('Calling basics')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Your progress in Making a call' }).getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByLabelText('12 views')).toBeTruthy();
    expect(screen.queryByTestId('video-done-a')).toBeNull();
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy();
    expect(screen.queryByText('Started')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Making a call' })).toBeNull();
  });

  it('says it was started, which language it exists in, and gives a manager Edit', () => {
    renderScreen(<VideoCard {...props} started onlyLanguage="hi" editable />, {});

    expect(screen.getByText('Started')).toBeTruthy();
    expect(screen.getByText('HI only')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit Making a call' })).toBeTruthy();
  });

  it('shows a check mark once the video is done, and no counts or caption when none are given', () => {
    renderScreen(<VideoCard {...props} percent={100} done />, {});

    expect(screen.getByTestId('video-done-a')).toBeTruthy();
    expect(screen.queryByTestId('video-counts')).toBeNull();
  });
});
