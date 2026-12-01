import { describe, expect, it } from 'vitest';
import { render, renderHook, screen, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';

import { Bullets, DimensionName, EvidenceList, Line, OutLink, ScoreChip, scoreTone, toneOf } from '../../src/pages/competitors/bits';
import * as copy from '../../src/pages/competitors/copy';
import { useCompetitorFormat, webLink } from '../../src/pages/competitors/format';
import { SETTING_LIMITS } from '../../src/pages/competitors/limits';
import {
  canManageCompetitors,
  COMPETITORS_ANALYSIS_PATH,
  COMPETITORS_LIST_PATH,
  COMPETITORS_PATH,
  COMPETITORS_SETTINGS_PATH,
  COMPETITORS_SUGGESTIONS_PATH,
  competitorPath,
  foundPath,
  withBusiness,
} from '../../src/pages/competitors/paths';
import * as types from '../../src/pages/competitors/types';

/** What every Competitors page shares: the words, the addresses, the numbers and the small parts. */

const SOURCE_STATUSES: types.SourceStatus[] = ['NEW', 'OK', 'PARTIAL', 'UNREADABLE', 'FAILED'];
const READ_WAYS: types.ReadWay[] = ['OFFICIAL_API', 'CONNECTED_ACCOUNT', 'PUBLIC_PAGE', 'WEB_SEARCH', 'WHATSAPP'];

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

describe('the words', () => {
  const values: Record<string, readonly string[]> = {
    KIND_LABEL: types.SOURCE_KINDS,
    DIMENSION_LABEL: types.DIMENSIONS,
    DIMENSION_HELP: types.DIMENSIONS,
    STATUS_LABEL: types.COMPETITOR_STATUSES,
    SOURCE_STATUS_LABEL: SOURCE_STATUSES,
    READ_LABEL: READ_WAYS,
    ITEM_LABEL: types.ITEM_KINDS,
    AREA_LABEL: types.AREAS,
    LEVEL_LABEL: types.LEVELS,
    SUGGESTION_LABEL: types.SUGGESTION_STATUSES,
    CANDIDATE_LABEL: types.CANDIDATE_STATUSES,
    METRIC_LABEL: types.METRIC_KEYS,
    NUMBER_SETTING_LABEL: types.NUMBER_SETTINGS,
    SWITCH_SETTING_LABEL: types.SWITCH_SETTINGS,
    SWITCH_SETTING_HINT: types.SWITCH_SETTINGS,
  };

  it.each(Object.entries(values))('%s names every value, each in its own words', (name, known) => {
    const labels = copy[name as keyof typeof copy] as Record<string, string>;
    expect(Object.keys(labels)).toEqual([...known]);
    const words = known.map((value) => t(labels[value]));
    expect(words.filter((word) => word === '' || word.startsWith('marketing.'))).toEqual([]);
    expect(new Set(words).size).toBe(words.length);
  });

  it('has a colour for every status it draws as a chip', () => {
    expect(Object.keys(copy.STATUS_COLORS)).toEqual([...types.COMPETITOR_STATUSES]);
    expect(Object.keys(copy.SOURCE_STATUS_COLORS)).toEqual([...SOURCE_STATUSES]);
    expect(Object.keys(copy.SUGGESTION_COLORS)).toEqual([...types.SUGGESTION_STATUSES]);
    expect(Object.keys(copy.CANDIDATE_COLORS)).toEqual([...types.CANDIDATE_STATUSES]);
    expect(Object.keys(copy.IMPACT_COLORS)).toEqual([...types.LEVELS]);
    expect(Object.keys(copy.SEARCH_COLORS)).toEqual(Object.keys(copy.SEARCH_LABEL));
  });

  it('names the website checks', () => {
    for (const key of Object.values(copy.CHECK_LABEL)) expect(t(key)).not.toBe(key);
  });

  it('makes the options of a select in the order given', () => {
    expect(copy.optionsOf(types.LEVELS, copy.LEVEL_LABEL, t)).toEqual([
      { value: 'LOW', label: 'Low' },
      { value: 'MEDIUM', label: 'Medium' },
      { value: 'HIGH', label: 'High' },
    ]);
  });

  it('gives every number setting a range', () => {
    expect(Object.keys(SETTING_LIMITS)).toEqual([...types.NUMBER_SETTINGS]);
    for (const { min, max } of Object.values(SETTING_LIMITS)) expect(min).toBeLessThan(max);
  });
});

describe('the addresses', () => {
  it('keeps the business a page is on, escaped, and leaves it out when there is none', () => {
    expect(withBusiness(COMPETITORS_ANALYSIS_PATH, 'b 1')).toBe('/competitors/analysis?business=b%201');
    expect(withBusiness(COMPETITORS_SUGGESTIONS_PATH, null)).toBe('/competitors/suggestions');
    expect(withBusiness(COMPETITORS_SETTINGS_PATH)).toBe('/competitors/settings');
  });

  it('opens one competitor, and the results of a search', () => {
    expect(competitorPath('a/b')).toBe(`${COMPETITORS_LIST_PATH}/a%2Fb`);
    expect(foundPath('b1')).toBe('/competitors/all?business=b1&selectedtab=found');
    expect(foundPath(null)).toBe('/competitors/all?selectedtab=found');
    expect(COMPETITORS_PATH).toBe('/competitors');
  });

  it('gives running, deleting and configuring to managers only', () => {
    for (const role of ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']) expect(canManageCompetitors(['USER', role])).toBe(true);
    for (const roles of [['MARKETING_EDITOR'], [], null, undefined]) expect(canManageCompetitors(roles)).toBe(false);
  });
});

describe('the numbers', () => {
  const format = () => renderHook(() => useCompetitorFormat()).result.current;

  it('never shows what was not measured as 0', () => {
    const { score, outOf, number, percent, change, rank } = format();
    expect(score(null)).toBe('Not measured');
    expect(outOf(null)).toBe('Not measured');
    expect([number(null), percent(null), change(null), rank(null, 5)]).toEqual(['—', '—', '—', '—']);
    expect(score(0)).toBe('0');
    expect(percent(0)).toBe('0%');
  });

  it('rounds to one decimal, and says which way a change went', () => {
    const { score, outOf, number, percent, change, rank } = format();
    expect(score(61.54)).toBe('61.5');
    expect(outOf(55.44)).toBe('55.4 of 100');
    expect(number(12400)).toBe('12,400');
    expect(percent(85.51)).toBe('85.5%');
    expect(change(2.4)).toBe('+2.4%');
    expect(change(-1)).toBe('-1%');
    expect(change(0)).toBe('0%');
    expect(rank(2, 5)).toBe('2 of 5');
  });

  it('is the same between renders, so a table is not read again for nothing', () => {
    const { result, rerender } = renderHook(() => useCompetitorFormat());
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
  });

  it('opens only a web address', () => {
    expect(webLink('https://misfits.net.in/')).toBe('https://misfits.net.in/');
    for (const unsafe of ['javascript:alert(1)', 'misfits', '']) expect(webLink(unsafe)).toBeUndefined();
  });
});

describe('the small parts', () => {
  it('tones a score: good from 70, fair from 40, and none when it was not measured', () => {
    expect([100, 70, 69.9, 40, 39.9, 0].map(toneOf)).toEqual(['success', 'success', 'warning', 'warning', 'error', 'error']);
    expect([100, 70, 69.9, 40, 39.9, 0, null].map(scoreTone)).toEqual(['success', 'success', 'warning', 'warning', 'error', 'error', 'default']);
  });

  it('a score is its number, whatever its colour', () => {
    render(
      <>
        <ScoreChip score={72} testId="measured" />
        <ScoreChip score={null} testId="unmeasured" />
      </>,
    );
    expect(screen.getByTestId('measured')).toHaveTextContent('72');
    expect(screen.getByTestId('measured')).toHaveClass('MuiChip-colorSuccess');
    expect(screen.getByTestId('unmeasured')).toHaveTextContent('Not measured');
  });

  it('a dimension has what it measures behind a help tip', () => {
    render(<DimensionName dimension="GROWTH" />);
    expect(screen.getByText('Growth')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAccessibleDescription('Followers gained in 30 days. 50 means no change.');
  });

  it('an address opens in a new tab, and one that is not a web address is only words', () => {
    render(
      <>
        <OutLink url="https://misfits.net.in/">Misfits</OutLink>
        <OutLink url="javascript:alert(1)">Trap</OutLink>
      </>,
    );
    const link = screen.getByRole('link', { name: 'Misfits' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Trap')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Trap' })).not.toBeInTheDocument();
  });

  it('evidence, bullets and lines are drawn only when there is something to say', () => {
    const { container, rerender } = render(
      <>
        <EvidenceList evidence={[]} />
        <Bullets title="Strengths" items={[]} />
        <Line title="Tone" text="" />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <>
        <EvidenceList evidence={[{ label: 'Sunday recap', url: 'https://www.instagram.com/p/abc/' }]} />
        <Bullets title="Strengths" items={['Regular venues', 'Cheap', 'Cheap']} />
        <Line title="Tone" text="Cheerful" />
      </>,
    );
    expect(screen.getByText('Based on')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sunday recap' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    expect(within(screen.getByRole('list')).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Regular venues', 'Cheap']);
    expect(screen.getByText('Cheerful')).toBeInTheDocument();
  });
});
