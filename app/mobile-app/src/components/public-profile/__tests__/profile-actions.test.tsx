import { fireEvent, screen } from '@testing-library/react-native';

import { ProfileActionsMenu, ProfileFollowRequest } from '@/components/public-profile';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/content-report/ReportContentSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ReportContentSheet: ({ targetId }: { targetId: string | null }) =>
      targetId ? <Text testID="report-target">{targetId}</Text> : null,
  };
});

const block = (over: Record<string, unknown> = {}) =>
  ({
    action: 'BLOCK',
    copy: {
      menu: 'contentReport.block',
      confirmTitle: 'contentReport.blockConfirmTitle',
      confirmBody: 'contentReport.blockConfirmBody',
      busy: 'contentReport.blocking',
    },
    name: 'Riya',
    busy: false,
    confirming: false,
    error: '',
    ask: jest.fn(),
    cancel: jest.fn(),
    confirm: jest.fn().mockResolvedValue(undefined),
    ...over,
  }) as never;

describe('ProfileActionsMenu', () => {
  it('lists Block and Report on the Profile options sheet', () => {
    const ask = jest.fn();
    const onClose = jest.fn();
    renderWithProviders(
      <ProfileActionsMenu block={block({ ask })} userId="u1" open onClose={onClose} />,
    );
    expect(screen.getByText('Profile options')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('public-profile-actions-block'));
    expect(ask).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('public-profile-actions-report'));
    expect(screen.getByTestId('report-target')).toHaveTextContent('u1');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('offers Unblock for a blocked member and nothing while closed', () => {
    const { rerender } = renderWithProviders(
      <ProfileActionsMenu
        block={block({
          action: 'UNBLOCK',
          copy: {
            menu: 'contentReport.unblock',
            confirmTitle: 'contentReport.unblockConfirmTitle',
            confirmBody: 'contentReport.unblockConfirmBody',
            busy: 'contentReport.unblocking',
          },
        })}
        userId="u1"
        open
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByLabelText('Unblock')).toBeOnTheScreen();
    rerender(<ProfileActionsMenu block={block()} userId="u1" open={false} onClose={jest.fn()} />);
    expect(screen.queryByTestId('public-profile-actions-report')).toBeNull();
  });
});

describe('ProfileFollowRequest', () => {
  it('answers with Accept or Deny, even when the answer fails', () => {
    const onAnswer = jest.fn().mockRejectedValue(new Error('gone'));
    renderWithProviders(<ProfileFollowRequest busy={false} onAnswer={onAnswer} />);
    expect(screen.getByText('Wants to follow you')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('follow-request-accept'));
    expect(onAnswer).toHaveBeenLastCalledWith(true);
    fireEvent.press(screen.getByTestId('follow-request-deny'));
    expect(onAnswer).toHaveBeenLastCalledWith(false);
  });

  it('is inert while an answer is going through', () => {
    const onAnswer = jest.fn();
    renderWithProviders(<ProfileFollowRequest busy onAnswer={onAnswer} />);
    expect(screen.getByTestId('follow-request-accept')).toHaveProp('aria-disabled', true);
    fireEvent.press(screen.getByTestId('follow-request-accept'));
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
