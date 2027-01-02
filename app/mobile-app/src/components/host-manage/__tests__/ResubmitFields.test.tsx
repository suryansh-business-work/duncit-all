import { screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { ResubmitFields } from '@/components/host-manage/PodResubmitDialog/ResubmitFields';
import { ResubmitOfferSection } from '@/components/host-manage/PodResubmitDialog/ResubmitOfferSection';
import {
  blankPodResubmitValues,
  type PodResubmitValues,
  type ResubmitForm,
} from '@/components/host-manage/pod-resubmit.form';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: () => ({
    uploading: false,
    error: undefined,
    pending: null,
    stage: 'processing' as const,
    progress: null,
    pick: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
  }),
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/hooks/useOfferCalendar', () => ({
  useOfferCalendar: () => ({ loading: false, failed: false, tiles: [], endsFor: () => [] }),
}));

const mockRequest = graphqlRequest as jest.Mock;

function Harness({ children }: Readonly<{ children: (form: ResubmitForm) => React.ReactNode }>) {
  const form = useForm<PodResubmitValues>({
    // The last request already named what the host needs from the venue.
    defaultValues: { ...blankPodResubmitValues, venue_id: 'v1', offerings: 'A projector' },
  });
  return <>{children(form)}</>;
}

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockResolvedValue({ publicVenue: null, aiMonitoringConfig: null });
});

describe('the full resubmission form', () => {
  it('opens the pod’s own details when it is not folded', async () => {
    renderWithProviders(<Harness>{(form) => <ResubmitFields form={form} venues={[]} />}</Harness>);
    expect(await screen.findByTestId('field-pod_title')).toBeOnTheScreen();
    expect(screen.getByTestId('field-pod_description')).toBeOnTheScreen();
  });

  it('asks for pets and the venue needs again in an unfolded offer', async () => {
    renderWithProviders(<Harness>{(form) => <ResubmitOfferSection form={form} />}</Harness>);
    expect(await screen.findByTestId('pod-resubmit-pets')).toBeOnTheScreen();
    expect(screen.getByTestId('field-offerings')).toBeOnTheScreen();
  });
});
