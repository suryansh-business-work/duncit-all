import { CREATOR, VENUE } from '@/test-nearby-fixture';
import { nearbyColumns, nearbyFields } from '../nearbyFields';

/** The list's columns and filters are the portal table's: what the server sorts and filters, and how a file words it. */

const t = (key: string) => key;
const fields = nearbyFields(t, { crm_statuses: ['Contacted'], categories: ['Cafe', 'Studio'] });
const optionsOf = (name: string) => {
  const found = fields.find(({ field }) => field === name);
  return found?.type === 'enum' ? found.options.map(({ value }) => value) : null;
};

it('offers the statuses and categories the list itself has', () => {
  expect(optionsOf('crm_status')).toEqual(['Contacted']);
  expect(optionsOf('category')).toEqual(['Cafe', 'Studio']);
  expect(optionsOf('entity_type')).toEqual(['HOST', 'VENUE', 'CREATOR', 'COMMUNITY']);
  expect(optionsOf('onboarding_status')).toEqual(['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED']);
});

it('sorts and filters only by what the server’s table allows', () => {
  const not = (what: 'sortable' | 'filterable') =>
    fields.filter((field) => field[what] === false).map(({ field }) => field);
  expect(not('sortable')).toEqual(['in_progress', 'has_contact', 'assigned_to']);
  expect(not('filterable')).toEqual(['name', 'driving_minutes', 'last_activity_at']);
});

it('words every cell of a file, and says what is not known', () => {
  const cells = (row: typeof VENUE) =>
    Object.fromEntries(nearbyColumns(t, fields).map(({ header, value }) => [header, value(row)]));
  expect(cells(VENUE)).toMatchObject({
    'strategic.nearby.columns.crmStatus': 'Contacted',
    'strategic.nearby.columns.inProgress': 'strategic.nearby.yes',
    'strategic.nearby.columns.address': '7 Test Street, Andheri West, Mumbai',
  });
  expect(cells(CREATOR)).toMatchObject({
    'strategic.nearby.columns.crmStatus': 'strategic.nearby.notInCrm',
    'strategic.nearby.columns.inProgress': 'strategic.nearby.no',
    'strategic.results.contact': 'strategic.nearby.no',
    'strategic.nearby.columns.address': 'Andheri West, Mumbai',
    'strategic.nearby.columns.lastActivity': '',
  });
});
