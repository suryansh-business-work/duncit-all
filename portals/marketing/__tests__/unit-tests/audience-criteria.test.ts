import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { criterionLabel } from '../../src/pages/target-audience-page/criterion-label';
import { EMPTY_FILTERS, buildFilters, type AudienceFilterState } from '../../src/pages/target-audience-page/audience-filters';
import type { AudienceListFilterRow } from '../../src/pages/target-audience-page/helpers';

/** How a saved In-App list says who it was narrowed to. */
const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const row = (field: string, op: string, value: string | null = null, values: string[] = []): AudienceListFilterRow => ({ field, op, value, values });
const said = (...args: Parameters<typeof row>) => criterionLabel(t, row(...args));

/** Every filter the sidebar can send, sent at once. */
const everything: AudienceFilterState = Object.fromEntries(
  Object.entries(EMPTY_FILTERS).map(([key, empty]) => {
    if (Array.isArray(empty)) return [key, ['X']];
    if (key.endsWith('When')) return [key, 'within'];
    if (/(From|To)$/.test(key)) return [key, '2026-11-01'];
    if (/(Min|Max|Days)$/.test(key)) return [key, '7'];
    return [key, ['pincode', 'push', 'status', 'locale', 'provider', 'visibility'].includes(key) ? 'X' : 'yes'];
  }),
) as unknown as AudienceFilterState;

describe('a saved filter in words', () => {
  it('has a name of its own for every filter the sidebar can send', () => {
    const sent = buildFilters(everything);
    expect(sent).toHaveLength(37);
    const unnamed = sent.filter((f) => criterionLabel(t, { field: f.field, op: f.op, value: f.value ?? null, values: f.values ?? [] }).startsWith(f.field));
    expect(unnamed).toEqual([]);
    expect(new Set(sent.map((f) => f.field)).size).toBe(sent.length);
  });

  it('is asked of a field the server filters by', () => {
    const server = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '../../server/src/modules/crm/marketing', name), 'utf8');
    const answered = server('audience.service.ts') + server('audience.account.ts') + server('audience.booking.ts');
    const unanswered = buildFilters(everything).filter((f) => !new RegExp(String.raw`\b${f.field}\b['"]?\s*[:,\]]`).test(answered));
    expect(unanswered.map((f) => f.field)).toEqual([]);
  });

  it.each([
    [said('city', 'in', null, ['Pune', 'Goa']), 'City: Pune, Goa'],
    [said('gender', 'in', null, ['FEMALE', 'OTHER']), 'Gender: Female, Other'],
    [said('platform_used', 'in', null, ['IOS', 'WEB']), 'Uses Duncit on: iOS, Web'],
    [said('push_platform', 'eq', 'NONE'), 'Push reachable: Not reachable'],
    [said('status', 'eq', 'ACTIVE'), 'Status: Active'],
    [said('last_login_provider', 'eq', 'GOOGLE'), 'Signed in with: Google'],
    [said('profile_visibility', 'eq', 'PRIVATE'), 'Profile: Private'],
    [said('pincode', 'contains', '411'), 'Pincode: 411'],
    [said('has_email', 'is_true'), 'Has an email: Yes'],
    [said('email_opted_out', 'is_false'), 'Opted out of marketing email: No'],
    [said('is_venue_owner', 'is_false'), 'Owns a venue: No'],
    [said('age', 'between', null, ['18', '30']), 'Age: 18 to 30'],
    [said('pods_attended', 'gte', '3'), 'Pods attended: from 3'],
    [said('last_booked_at', 'lte', '2026-11-01'), 'Last booked: up to 2026-11-01'],
    [said('last_active', 'lte', '7'), 'Last used Duncit: in the last 7 days'],
    [said('last_active', 'gte', '30'), 'Last used Duncit: not in the last 30 days'],
    [said('last_active', 'is_false'), 'Last used Duncit: Never'],
    [said('campaign_received', 'is_true'), 'Received a campaign: Ever'],
    [said('campaign_opened', 'lte', '90'), 'Opened a campaign: in the last 90 days'],
    [said('campaign_clicked', 'gte', '90'), 'Clicked a campaign: not in the last 90 days'],
  ])('%s', (text, expected) => {
    expect(text).toBe(expected);
  });

  it('from another version of the portal is shown as it was saved, rather than as nothing', () => {
    expect(said('brand_new', 'in', null, ['a', 'b'])).toBe('brand_new: a, b');
    expect(said('brand_new', 'eq', 'a')).toBe('brand_new: a');
    expect(said('brand_new', 'eq')).toBe('brand_new');
    expect(said('gender', 'in', null, ['UNKNOWN'])).toBe('Gender: UNKNOWN');
    expect(said('age', 'between')).toBe('Age:  to ');
    expect(said('last_active', 'lte')).toBe('Last used Duncit: in the last  days');
  });
});
