const service = { recordBankCheckStatus: jest.fn(), startRecordBankCheck: jest.fn(), refreshRecordBankCheck: jest.fn() };
const queries = { bankChecksTable: jest.fn(), bankCheckDetail: jest.fn() };
const records = { loadBankRecord: jest.fn() };
jest.mock('../../bankCheck.service', () => service);
jest.mock('../../bankCheck.queries', () => queries);
jest.mock('../../bankCheck.records', () => records);

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { consoleEditors } from '@modules/portals/console-access';
import { bankCheckResolvers } from '../../bankCheck.resolver';
import { bankCheckTypeDefs } from '../../bankCheck.schema';

const { Query, Mutation } = bankCheckResolvers;
const RECORD = 'r'.repeat(24);
const OWNER = String(new Types.ObjectId());
const args = { source: 'HOST' as const, record_id: RECORD };
const as = (id: string, roles: string[]) => makeContext({ id, roles });
const FINANCE_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER', 'FINANCE_USER'];
const editorRole = (source: 'HOST' | 'VENUE' | 'CLUB_ADMIN') => consoleEditors(source).find((role) => !FINANCE_ROLES.includes(role)) as string;
const hostEditor = as('e'.repeat(24), [editorRole('HOST')]);
const finance = as('f'.repeat(24), ['FINANCE_MANAGER']);
const financeReader = as('g'.repeat(24), ['FINANCE_USER']);
const stranger = as('s'.repeat(24), ['USER']);
const owner = as(OWNER, ['USER']);

beforeEach(() => {
  jest.clearAllMocks();
  records.loadBankRecord.mockResolvedValue({ ownerUserId: new Types.ObjectId(OWNER) });
});

describe('Finance list and details', () => {
  it('opens to Finance seats only', async () => {
    queries.bankChecksTable.mockResolvedValue({ rows: [] });
    await Query.bankChecksTable({}, { query: null }, financeReader);
    expect(queries.bankChecksTable).toHaveBeenCalledWith(null);
    await Query.bankCheck({}, { id: 'x' }, finance);
    expect(queries.bankCheckDetail).toHaveBeenCalledWith('x');
    expect(() => Query.bankChecksTable({}, { query: null }, stranger)).toThrow();
    expect(() => Query.bankCheck({}, { id: 'x' }, hostEditor)).toThrow();
  });
});

describe('a record’s check', () => {
  it('lets a console editor of that record and Finance act on it', async () => {
    await Mutation.startRecordBankCheck({}, args, hostEditor);
    expect(service.startRecordBankCheck).toHaveBeenCalledWith('HOST', RECORD, 'e'.repeat(24));
    await Mutation.refreshRecordBankCheck({}, args, finance);
    expect(service.refreshRecordBankCheck).toHaveBeenCalledWith('HOST', RECORD);
    expect(records.loadBankRecord).not.toHaveBeenCalled();
  });

  it('lets the record’s own owner act on it', async () => {
    await Mutation.startRecordBankCheck({}, args, owner);
    expect(service.startRecordBankCheck).toHaveBeenCalledWith('HOST', RECORD, OWNER);
    await Query.recordBankCheck({}, args, owner);
    expect(service.recordBankCheckStatus).toHaveBeenCalledWith('HOST', RECORD);
  });

  it('lets a Finance reader see the status but not spend the ₹1', async () => {
    await Query.recordBankCheck({}, args, financeReader);
    expect(service.recordBankCheckStatus).toHaveBeenCalled();
    await expect(Mutation.startRecordBankCheck({}, args, financeReader)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Mutation.refreshRecordBankCheck({}, args, financeReader)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('refuses anyone else, and a missing record reads the same as someone else’s', async () => {
    await expect(Mutation.startRecordBankCheck({}, args, stranger)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    records.loadBankRecord.mockResolvedValue(null);
    await expect(Query.recordBankCheck({}, args, owner)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(service.startRecordBankCheck).not.toHaveBeenCalled();
  });

  it('refuses a caller who is not signed in', async () => {
    await expect(Mutation.startRecordBankCheck({}, args, makeContext(null))).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });

  it('answers to the record’s own editors, per source', async () => {
    for (const source of ['VENUE', 'CLUB_ADMIN'] as const) {
      await Mutation.startRecordBankCheck({}, { source, record_id: RECORD }, as('h'.repeat(24), [editorRole(source)]));
    }
    expect(service.startRecordBankCheck).toHaveBeenCalledTimes(2);
    expect(bankCheckTypeDefs).toContain('startRecordBankCheck');
  });
});
