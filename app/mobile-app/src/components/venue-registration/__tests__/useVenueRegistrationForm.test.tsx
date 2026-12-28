import { act, renderHook } from '@testing-library/react-native';

import { useVenueRegistrationForm } from '@/components/venue-registration/useVenueRegistrationForm';
import { UpdateApprovedVenueDocument } from '@/graphql/venue-registration';
import type { RegistrationRecord } from '@/hooks/useVenueRegistration';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const edits = () =>
  (graphqlRequest as jest.Mock).mock.calls.filter(([doc]) => doc === UpdateApprovedVenueDocument);

const record: RegistrationRecord = {
  venue: null,
  notFound: false,
  locations: [],
  account: { name: 'Asha Rao', email: 'asha@example.com' },
  config: {
    doc_types: ['Trade Licence'],
    gstin_doc_type: '',
    pan_doc_type: '',
  } as unknown as RegistrationRecord['config'],
};

describe('useVenueRegistrationForm — what an approved venue may save', () => {
  it('never sends an edit without a venue to edit', async () => {
    const { result } = renderHook(() => useVenueRegistrationForm(record, 'edit-approved'));
    await act(() => result.current.saveApproved('owner'));
    expect(edits()).toEqual([]);
    expect(result.current.saved).toBe(false);
  });

  it('never sends the payout, which is fixed at approval', async () => {
    const venue = { id: 'v1', documents: [] } as unknown as RegistrationRecord['venue'];
    const { result } = renderHook(() =>
      useVenueRegistrationForm({ ...record, venue }, 'edit-approved'),
    );
    await act(() => result.current.saveApproved('payout'));
    expect(edits()).toEqual([]);
    expect(result.current.saved).toBe(false);
  });
});
