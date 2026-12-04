import { describe, expect, it } from 'vitest';
import { MAX_EXPORT_ROWS } from '../../common/useClickstreamExport';
import { EMPTY_EXPORT, exportSchema, toExportFilter } from './export-form.types';

const schema = exportSchema({ limitRange: 'limitRange' });
const issues = (limit: number) => {
  const result = schema.safeParse({ ...EMPTY_EXPORT, limit });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('an events export', () => {
  it('asks for between one and the server’s ceiling of rows', () => {
    expect(issues(1)).toEqual([]);
    expect(issues(MAX_EXPORT_ROWS)).toEqual([]);
    expect(issues(0)).toEqual(['limitRange']);
    expect(issues(MAX_EXPORT_ROWS + 1)).toEqual(['limitRange']);
    expect(issues(Number.NaN).length).toBeGreaterThan(0);
  });

  it('keeps the page’s period and platform and adds only the filters that are set', () => {
    expect(toExportFilter({ days: 7, platform: 'ios' }, { ...EMPTY_EXPORT, screen_name: 'Home', event_names: 'tap,view' })).toEqual({
      days: 7,
      platform: 'ios',
      screen_name: 'Home',
      event_names: ['tap', 'view'],
    });
    expect(toExportFilter({ days: 30 }, EMPTY_EXPORT)).toEqual({ days: 30 });
  });
});
