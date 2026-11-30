/** "Why are you stopping these?" — one tap answers it, Skip puts it away, and it never blocks. */
import { fireEvent, screen } from '@testing-library/react-native';
import { OPT_OUT_REASONS } from '@duncit/utils';

import { OptOutReasonCard } from '@/components/comm-preference';
import type { OptOutReasonState } from '@/hooks/useOptOutReason';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const state = (over: Partial<OptOutReasonState> = {}): OptOutReasonState => ({
  step: 'asking',
  busy: false,
  failed: false,
  afterSave: jest.fn(),
  skip: jest.fn(),
  pick: jest.fn().mockResolvedValue(undefined),
  ...over,
});

const LABELS: Record<(typeof OPT_OUT_REASONS)[number], string> = {
  TOO_MANY: 'Too many messages',
  NOT_RELEVANT: 'Not useful to me',
  NEVER_ASKED: 'I never asked for these',
  PRIVACY: 'Privacy',
  OTHER: 'Something else',
};

describe('OptOutReasonCard', () => {
  it('draws nothing while there is nothing to ask', () => {
    renderWithProviders(<OptOutReasonCard state={state({ step: 'hidden' })} />);
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
    expect(screen.queryByTestId('opt-out-reason-thanks')).toBeNull();
  });

  it('offers every reason in words and says answering is optional', () => {
    renderWithProviders(<OptOutReasonCard state={state()} />);
    expect(screen.getByText('Why are you stopping these?')).toBeOnTheScreen();
    expect(screen.getByText('Optional. Your choice is already saved.')).toBeOnTheScreen();
    for (const reason of OPT_OUT_REASONS) {
      expect(screen.getByTestId(`opt-out-reason-${reason}`)).toHaveTextContent(LABELS[reason]);
      expect(screen.getByLabelText(LABELS[reason])).toBeOnTheScreen();
    }
    expect(screen.queryByTestId('opt-out-reason-failed')).toBeNull();
  });

  it.each(OPT_OUT_REASONS)('passes on %s when it is tapped, once', (reason) => {
    const asking = state();
    renderWithProviders(<OptOutReasonCard state={asking} />);
    fireEvent.press(screen.getByTestId(`opt-out-reason-${reason}`));
    expect(asking.pick).toHaveBeenCalledTimes(1);
    expect(asking.pick).toHaveBeenCalledWith(reason);
    expect(asking.skip).not.toHaveBeenCalled();
  });

  it('skips without picking anything', () => {
    const asking = state();
    renderWithProviders(<OptOutReasonCard state={asking} />);
    fireEvent.press(screen.getByTestId('opt-out-reason-skip'));
    expect(asking.skip).toHaveBeenCalledTimes(1);
    expect(asking.pick).not.toHaveBeenCalled();
  });

  it('cannot be tapped while a reason is being saved', () => {
    const busy = state({ busy: true });
    renderWithProviders(<OptOutReasonCard state={busy} />);
    fireEvent.press(screen.getByTestId('opt-out-reason-PRIVACY'));
    fireEvent.press(screen.getByTestId('opt-out-reason-skip'));
    expect(busy.pick).not.toHaveBeenCalled();
    expect(busy.skip).not.toHaveBeenCalled();
  });

  it('says a reason did not save, with the reasons still there to try again', () => {
    const failed = state({ failed: true });
    renderWithProviders(<OptOutReasonCard state={failed} />);
    expect(screen.getByTestId('opt-out-reason-failed')).toHaveTextContent(
      'Could not save that. Please try again.',
    );
    fireEvent.press(screen.getByTestId('opt-out-reason-OTHER'));
    expect(failed.pick).toHaveBeenCalledWith('OTHER');
  });

  it('thanks for the answer and stops asking', () => {
    renderWithProviders(<OptOutReasonCard state={state({ step: 'thanked' })} />);
    expect(screen.getByTestId('opt-out-reason-thanks')).toHaveTextContent('Thanks for telling us.');
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });
});
