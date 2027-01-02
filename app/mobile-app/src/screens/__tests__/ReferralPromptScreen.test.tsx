import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ReferralPromptScreen } from '@/screens/ReferralPromptScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockApply = jest.fn();
const mockDismiss = jest.fn();
let mockApplyError: string | null;
jest.mock('@/hooks/useReferral', () => ({
  useReferral: () => ({ applyBusy: false, applyError: mockApplyError, applyCode: mockApply }),
}));
jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (state: object) => unknown) =>
    select({ dismissReferralPrompt: mockDismiss }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/AuthScaffold', () => ({
  AuthScaffold: ({ children }: { children: unknown }) => children,
}));

const typeCode = (code: string) =>
  fireEvent.changeText(screen.getByTestId('referral-prompt-input'), code);

beforeEach(() => {
  mockApply.mockReset();
  mockDismiss.mockReset();
  mockApplyError = null;
});

describe('ReferralPromptScreen', () => {
  it('can be skipped without applying anything', () => {
    renderWithProviders(<ReferralPromptScreen />);
    fireEvent.press(screen.getByTestId('referral-prompt-skip'));
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(mockApply).not.toHaveBeenCalled();
  });

  it('warns about a malformed code and does not send it', () => {
    renderWithProviders(<ReferralPromptScreen />);
    typeCode('!!');
    expect(screen.getByTestId('referral-prompt-pattern')).toBeOnTheScreen();
    // A refused code leaves nothing to press.
    expect(screen.getByTestId('referral-prompt-apply')).toBeDisabled();
  });

  it("shows the server's refusal", () => {
    mockApplyError = 'Code already used';
    renderWithProviders(<ReferralPromptScreen />);
    expect(screen.getByTestId('referral-prompt-error')).toHaveTextContent('Code already used');
  });
});

describe('ReferralPromptScreen applying', () => {
  it('stays on the question when the code is refused', async () => {
    mockApply.mockResolvedValue(false);
    renderWithProviders(<ReferralPromptScreen />);
    typeCode('dun-a1b2c3');
    fireEvent.press(screen.getByTestId('referral-prompt-apply'));
    await waitFor(() => expect(mockApply).toHaveBeenCalledWith('DUN-A1B2C3'));
    expect(mockDismiss).not.toHaveBeenCalled();
  });

  it('moves on once the code is applied', async () => {
    mockApply.mockResolvedValue(true);
    renderWithProviders(<ReferralPromptScreen />);
    typeCode('dun-a1b2c3');
    fireEvent.press(screen.getByTestId('referral-prompt-apply'));
    await waitFor(() => expect(mockDismiss).toHaveBeenCalledTimes(1));
  });
});
