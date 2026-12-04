import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { withStudioFlag } from '@/navigation/withStudioFlag';

const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ replace: mockReplace }) }));
jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: jest.fn() }));
const mockedFlag = useFeatureFlag as jest.Mock;

function Page({ label }: Readonly<{ label: string }>) {
  return <Text testID="page">{label}</Text>;
}
const Gated = withStudioFlag(Page, 'app_studio_brand_returns', 'BrandOptions');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('withStudioFlag', () => {
  it('shows the screen with its props while the flag is on, reading it on by default', () => {
    mockedFlag.mockReturnValue(true);
    render(<Gated label="Returns" />);
    expect(screen.getByTestId('page')).toHaveTextContent('Returns');
    expect(mockedFlag).toHaveBeenCalledWith('app_studio_brand_returns', true);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('replaces the screen with its studio options once the flag is off', () => {
    mockedFlag.mockReturnValue(false);
    render(<Gated label="Returns" />);
    expect(screen.queryByTestId('page')).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('BrandOptions');
  });

  it('names the wrapper after the screen', () => {
    expect(Gated.displayName).toBe('withStudioFlag(Page)');
  });
});
