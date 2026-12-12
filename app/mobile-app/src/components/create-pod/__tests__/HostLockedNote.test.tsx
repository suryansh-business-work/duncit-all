import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { HostLockNotesContext, HostLockedNote, type HostLockKind } from '../HostLockedNote';

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mount = (show: boolean, kind?: HostLockKind) =>
  renderWithProviders(
    <HostLockNotesContext.Provider value={show}>
      <HostLockedNote kind={kind} />
    </HostLockNotesContext.Provider>,
  );

describe('HostLockedNote (native)', () => {
  it.each([
    [undefined, 'locked'],
    ['schedule', 'schedule'],
    ['spotsUpOnly', 'spotsUpOnly'],
    ['details', 'details'],
  ] as const)(
    'says why a host cannot change it (%s) while a club admin edits an existing pod',
    (kind, shown) => {
      mount(true, kind);
      const note = screen.getByTestId(`create-pod-host-locked-${shown}`);
      // The lock glyph renders as text beside the words, so match the words.
      expect(note).toHaveTextContent(new RegExp(`podForm\\.hostLock\\.${shown}$`));
    },
  );

  it('draws nothing in a host’s own Create Pod or on a new pod', () => {
    mount(false, 'schedule');
    expect(screen.queryByTestId('create-pod-host-locked-schedule')).toBeNull();
  });
});
