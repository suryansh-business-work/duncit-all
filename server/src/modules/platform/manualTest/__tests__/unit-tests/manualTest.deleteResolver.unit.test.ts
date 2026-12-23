/**
 * deleteManualCase: only the Tests roles may call it, and it passes who deleted
 * the case (and from where) down, so the Uploads log names them on each file.
 */
jest.mock('@middleware/rbac', () => ({ requireRole: jest.fn() }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.origin', () => ({ uploadMetaFromContext: jest.fn() }));
jest.mock('../../manualTest.service', () => ({ manualTestService: { cases: { remove: jest.fn() } } }));

import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { uploadMetaFromContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { MANUAL_TEST_ROLES } from '../../manualTest.constants';
import { manualTestResolvers } from '../../manualTest.resolver';
import { manualTestService } from '../../manualTest.service';

const requireRoleMock = requireRole as jest.Mock;
const removeCase = manualTestService.cases.remove as jest.Mock;
const ctx = {} as GraphQLContext;

beforeEach(() => jest.clearAllMocks());

describe('deleteManualCase', () => {
  it('deletes as the signed-in person, with where the request came from', async () => {
    requireRoleMock.mockReturnValue({ id: 'user-1' });
    (uploadMetaFromContext as jest.Mock).mockReturnValue({ origin: 'https://tests.duncit.com', surface: 'tests' });
    removeCase.mockResolvedValue(true);

    await expect(manualTestResolvers.Mutation.deleteManualCase(undefined, { id: 'case-1' }, ctx)).resolves.toBe(true);

    expect(requireRoleMock).toHaveBeenCalledWith(ctx, MANUAL_TEST_ROLES);
    expect(removeCase).toHaveBeenCalledWith('case-1', { actorId: 'user-1', origin: 'https://tests.duncit.com', surface: 'tests' });
  });

  it('refuses someone without a Tests role and deletes nothing', () => {
    requireRoleMock.mockImplementation(() => {
      throw new Error('Forbidden');
    });

    expect(() => manualTestResolvers.Mutation.deleteManualCase(undefined, { id: 'case-1' }, ctx)).toThrow('Forbidden');
    expect(removeCase).not.toHaveBeenCalled();
  });
});
