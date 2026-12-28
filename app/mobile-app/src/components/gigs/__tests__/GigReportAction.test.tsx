import { fireEvent, screen } from '@testing-library/react-native';

import { GigReportAction } from '@/components/gigs/GigReportAction';
import { renderWithProviders } from '@/utils/test-utils';

let mockFlagOn = false;
let mockStudio = false;
const mockFlag = jest.fn((_key: string) => mockFlagOn);
jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: (key: string) => mockFlag(key) }));
jest.mock('@/hooks/useStudioAppPromo', () => ({ isStudioAppBuild: () => mockStudio }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/content-report/ReportContentSheet', () => ({
  ReportContentSheet: ({
    targetId,
    kind,
    onClose,
  }: {
    targetId: string | null;
    kind: string;
    onClose: () => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return (
      <Text testID="sheet" onPress={onClose}>
        {`${kind}:${targetId ?? 'closed'}`}
      </Text>
    );
  },
}));

const theirs = { id: 'g1', is_mine: false };

beforeEach(() => {
  mockFlagOn = false;
  mockStudio = false;
  mockFlag.mockClear();
});

describe('GigReportAction', () => {
  it('stays out of the member app while its switch is off', () => {
    renderWithProviders(<GigReportAction job={theirs} />);
    expect(mockFlag).toHaveBeenCalledWith('gig_reports');
    expect(screen.queryByTestId('gig-report')).toBeNull();
    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  it('is always there in a studio app, and opens and closes the report sheet on this gig', () => {
    mockStudio = true;
    renderWithProviders(<GigReportAction job={theirs} />);
    expect(screen.getByTestId('sheet')).toHaveTextContent('GIG:closed');
    fireEvent.press(screen.getByTestId('gig-report'));
    expect(screen.getByTestId('sheet')).toHaveTextContent('GIG:g1');
    fireEvent.press(screen.getByTestId('sheet'));
    expect(screen.getByTestId('sheet')).toHaveTextContent('GIG:closed');
  });

  it('shows in the member app once its switch is on', () => {
    mockFlagOn = true;
    renderWithProviders(<GigReportAction job={theirs} />);
    expect(screen.getByTestId('gig-report')).toBeTruthy();
  });

  it('is never offered to the gig’s own poster', () => {
    mockFlagOn = true;
    mockStudio = true;
    renderWithProviders(<GigReportAction job={{ id: 'g1', is_mine: true }} />);
    expect(screen.queryByTestId('gig-report')).toBeNull();
  });
});
