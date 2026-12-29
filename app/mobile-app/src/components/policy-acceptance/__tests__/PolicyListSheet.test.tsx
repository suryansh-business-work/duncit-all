import { act, fireEvent, screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { PolicyListSheet } from '@/components/policy-acceptance';
import { ConsentRow } from '@/forms/signup/ConsentRow';
import { useSignupPolicies } from '@/hooks/usePolicies';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/usePolicies', () => ({ useSignupPolicies: jest.fn() }));
const mockedPolicies = jest.mocked(useSignupPolicies);

const answer = (over: Record<string, unknown>) =>
  mockedPolicies.mockReturnValue({
    policies: [{ id: 'p1', title: 'Terms', content: '<p>Be kind</p>' }],
    loaded: true,
    error: undefined,
    ...over,
  } as never);

const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

const onClose = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  answer({});
});

describe('PolicyListSheet', () => {
  it('draws nothing while closed', () => {
    renderWithProviders(<PolicyListSheet open={false} onClose={onClose} />);
    expect(screen.queryByTestId('policy-list')).toBeNull();
  });

  it('waits for the list, and says when it cannot be had', () => {
    answer({ policies: [], loaded: false });
    renderWithProviders(<PolicyListSheet open onClose={onClose} />);
    expect(screen.getByTestId('policy-list-loading')).toBeOnTheScreen();

    answer({ policies: [], loaded: false, error: new Error('offline') });
    renderWithProviders(<PolicyListSheet open onClose={onClose} />);
    expect(screen.getByTestId('policy-list-failed')).toBeOnTheScreen();
  });

  it('backs out of a policy before it backs out of the sheet', async () => {
    renderWithProviders(<PolicyListSheet open onClose={onClose} />);
    await press('policy-row-p1');
    expect(screen.getByTestId('policy-list-reader')).toHaveTextContent('Be kind');

    await press('policy-list-sheet-close');
    expect(screen.getByTestId('policy-list')).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();

    await press('policy-list-sheet-close');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ConsentRow', () => {
  function Row() {
    const { control } = useForm<{ consent: boolean }>({ defaultValues: { consent: false } });
    return <ConsentRow control={control} name="consent" minAge={18} />;
  }

  it('says so under the tick when the policies could not be loaded', () => {
    answer({ policies: [], loaded: false, error: new Error('offline') });
    renderWithProviders(<Row />);
    expect(screen.getByTestId('signup-policies-failed')).toBeOnTheScreen();
    expect(screen.getByTestId('signup-consent').props['aria-label']).toMatch(/18\+/);
  });
});
