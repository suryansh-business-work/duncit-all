import { fireEvent, screen } from '@testing-library/react-native';

import { PodActionsSheet } from '@/components/host-manage/PodActionsSheet/PodActionsSheet';
import type { PodActionsSheetProps } from '@/components/host-manage/PodActionsSheet/types';
import { useThemeStore } from '@/stores/theme.store';
import { renderWithProviders } from '@/utils/test-utils';

const handlers = () => ({
  onClose: jest.fn(),
  onScan: jest.fn(),
  onSeeAttendance: jest.fn(),
  onChallenges: jest.fn(),
  onSlotRequest: jest.fn(),
  onComplete: jest.fn(),
  onEdit: jest.fn(),
  onHostAgain: jest.fn(),
  onOpenPodMedia: jest.fn(),
  onSharePodMedia: jest.fn(),
  onCopyPodMedia: jest.fn(),
  onOpenFeedback: jest.fn(),
  onShareFeedback: jest.fn(),
  onCopyFeedback: jest.fn(),
  onCancel: jest.fn(),
  onClubAdmin: jest.fn(),
  onRequestChange: jest.fn(),
  onChatWithVenue: jest.fn(),
});

const open = (over: Partial<PodActionsSheetProps> = {}) => {
  const props: PodActionsSheetProps = {
    ...handlers(),
    open: true,
    podTitle: 'Sunday board games',
    venueRejected: false,
    canComplete: true,
    scanWindow: 'OPEN',
    canAmend: true,
    ...over,
  };
  renderWithProviders(<PodActionsSheet {...props} />);
  return props;
};

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('PodActionsSheet', () => {
  // The sheet's Modal repaints in the app's chosen mode: keep it the same as
  // the light provider around it, as the app root does.
  beforeEach(() => useThemeStore.setState({ scheme: 'light' }));

  it('puts the everyday actions in tiles and runs each one', () => {
    const props = open();
    press('pod-action-scan');
    press('pod-action-attendance');
    press('pod-action-venue-chat');
    press('pod-action-edit');
    press('pod-action-challenges');
    press('pod-action-slot-request');
    press('pod-action-complete');
    expect(props.onScan).toHaveBeenCalledTimes(1);
    expect(props.onSeeAttendance).toHaveBeenCalledTimes(1);
    expect(props.onChatWithVenue).toHaveBeenCalledTimes(1);
    expect(props.onEdit).toHaveBeenCalledTimes(1);
    expect(props.onChallenges).toHaveBeenCalledTimes(1);
    expect(props.onSlotRequest).toHaveBeenCalledTimes(1);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pod-action-scan-why')).toBeNull();
    expect(screen.queryByTestId('pod-action-edit-why')).toBeNull();
  });

  it('keeps the links folded until asked, then opens, shares and copies them', () => {
    const props = open();
    expect(screen.queryByTestId('pod-action-media-link')).toBeNull();
    press('pod-action-links-header');
    press('pod-action-media-link');
    press('pod-action-share-media');
    press('pod-action-copy-media');
    press('pod-action-feedback-link');
    press('pod-action-share-feedback');
    press('pod-action-copy-feedback');
    expect(props.onOpenPodMedia).toHaveBeenCalledTimes(1);
    expect(props.onSharePodMedia).toHaveBeenCalledTimes(1);
    expect(props.onCopyPodMedia).toHaveBeenCalledTimes(1);
    expect(props.onOpenFeedback).toHaveBeenCalledTimes(1);
    expect(props.onShareFeedback).toHaveBeenCalledTimes(1);
    expect(props.onCopyFeedback).toHaveBeenCalledTimes(1);
    press('pod-action-links-header');
    expect(screen.queryByTestId('pod-action-media-link')).toBeNull();
  });

  it('keeps the rarer actions behind More options', () => {
    const props = open();
    expect(screen.queryByTestId('pod-action-cancel')).toBeNull();
    press('pod-action-more-header');
    press('pod-action-host-again');
    press('pod-action-club-admin');
    press('pod-action-request-change');
    press('pod-action-cancel');
    expect(props.onHostAgain).toHaveBeenCalledTimes(1);
    expect(props.onClubAdmin).toHaveBeenCalledTimes(1);
    expect(props.onRequestChange).toHaveBeenCalledTimes(1);
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    press('pod-action-more-header');
    expect(screen.queryByTestId('pod-action-cancel')).toBeNull();
  });

  it('greys what an ended pod can no longer do and says why', () => {
    const props = open({ scanWindow: 'CLOSED', canAmend: false, canComplete: false });
    expect(screen.getByTestId('pod-action-scan')).toBeDisabled();
    expect(screen.getByTestId('pod-action-edit')).toBeDisabled();
    expect(screen.getByTestId('pod-action-scan-why')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-action-edit-why')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-action-complete-why')).toBeOnTheScreen();
    press('pod-action-more-header');
    expect(screen.getByTestId('pod-action-cancel')).toBeDisabled();
    expect(screen.getByTestId('pod-action-cancel-why')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-action-host-again')).toBeEnabled();
    expect(props.onEdit).not.toHaveBeenCalled();
  });

  it('tints every open action one brand colour, keeping red for cancel', () => {
    open();
    press('pod-action-more-header');
    const tint = (name: string): string => screen.UNSAFE_getByProps({ name }).props.color;
    const brand = tint('qr-code-scanner');
    const names = ['fact-check', 'edit', 'emoji-events', 'pending-actions', 'task-alt'];
    for (const name of [...names, 'swap-horiz']) {
      expect(tint(name)).toBe(brand);
    }
    expect(tint('cancel')).not.toBe(brand);
  });

  it('says a scanner is not open yet before the door opens', () => {
    open({ scanWindow: 'NOT_OPEN' });
    expect(screen.getByTestId('pod-action-scan-why')).toHaveTextContent(/15/);
  });

  it('drops what a venue-refused pod never had', () => {
    open({
      venueRejected: true,
      onChatWithVenue: undefined,
      onRequestChange: undefined,
    });
    expect(screen.queryByTestId('pod-action-scan')).toBeNull();
    expect(screen.queryByTestId('pod-action-attendance')).toBeNull();
    expect(screen.queryByTestId('pod-action-venue-chat')).toBeNull();
    expect(screen.queryByTestId('pod-action-complete')).toBeNull();
    expect(screen.queryByTestId('pod-action-links')).toBeNull();
    press('pod-action-more-header');
    expect(screen.queryByTestId('pod-action-request-change')).toBeNull();
    expect(screen.getByTestId('pod-action-cancel')).toBeOnTheScreen();
  });
});
