const service = { table: jest.fn(), byId: jest.fn() };
jest.mock('../../clubAdminProfile.service', () => ({ clubAdminProfileService: service }));

import { makeContext } from '@test/harness';
import { consoleEditors, consoleReaders, embeddedConsoleReaders } from '@modules/portals/console-access';
import { clubAdminProfileResolvers } from '../../clubAdminProfile.resolver';

const { Query } = clubAdminProfileResolvers;
const row = { id: 'x', full_name: 'Asha', aadhar_number: '499118665246', pan_number: 'ABCDE1234F', aadhar_image_url: 'u', pan_image_url: 'u', passport_photo_url: 'u', bank_account: { payout_method: 'IMPS', account_number: '1' } };
const reader = makeContext({ id: 'a'.repeat(24), roles: [consoleReaders('CLUB_ADMIN')[0]] });
const clubOnly = makeContext({ id: 'b'.repeat(24), roles: [embeddedConsoleReaders('CLUB_ADMIN', ['CLUB']).find((r) => !consoleReaders('CLUB_ADMIN').includes(r)) as string] });

beforeEach(() => {
  jest.clearAllMocks();
  service.table.mockResolvedValue({ rows: [row], total: 1, page: 1, page_size: 20 });
  service.byId.mockResolvedValue(row);
});

describe('club admin documents are for the Club Admins console', () => {
  it('shows a Club Admins reader the whole record', async () => {
    expect((await Query.clubAdminProfilesTable({}, { query: null }, reader)).rows[0].aadhar_number).toBe('499118665246');
    expect((await Query.clubAdminProfile({}, { id: 'x' }, reader))?.pan_number).toBe('ABCDE1234F');
  });

  it('strips the documents and the account for a reader who sees the record from the clubs console', async () => {
    const page = await Query.clubAdminProfilesTable({}, { query: null }, clubOnly);
    expect(page.rows[0]).toMatchObject({ full_name: 'Asha', aadhar_number: '', pan_number: '', passport_photo_url: '', bank_account: { account_number: '' } });
    expect(await Query.clubAdminProfile({}, { id: 'x' }, clubOnly)).toMatchObject({ aadhar_number: '', bank_account: { upi_id: '' } });
  });

  it('answers null for a record that is not there, redacted or not', async () => {
    service.byId.mockResolvedValue(null);
    expect(await Query.clubAdminProfile({}, { id: 'x' }, clubOnly)).toBeNull();
    expect(consoleEditors('CLUB_ADMIN').length).toBeGreaterThan(0);
  });
});
