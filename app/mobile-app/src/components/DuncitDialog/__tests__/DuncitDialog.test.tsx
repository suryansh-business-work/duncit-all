import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitDialog, type DuncitDialogProps } from '@/components/DuncitDialog';
import { renderWithProviders } from '@/utils/test-utils';

let mockKeyboardInset = 0;
jest.mock('@/hooks/useKeyboardInset', () => ({
  useKeyboardInset: () => mockKeyboardInset,
}));

/** The safe-area bottom inset `renderWithProviders` supplies. */
const BOTTOM_INSET = 34;
/** The calm dialog's gutter — the same at the sides and under the buttons. */
const GUTTER = 20;

const renderDialog = (variant: DuncitDialogProps['variant'], footer = true) =>
  renderWithProviders(
    <DuncitDialog
      open
      onClose={jest.fn()}
      testID="dlg"
      title="Title"
      closeLabel="Close"
      variant={variant}
      footer={footer ? <Text>Continue</Text> : undefined}
    >
      <Text>Body</Text>
    </DuncitDialog>,
  );

describe('DuncitDialog bottom space', () => {
  beforeEach(() => {
    mockKeyboardInset = 0;
  });

  it('a centred card ends on its gutter, without the navigation-bar strip', () => {
    renderDialog('center');
    expect(screen.getByTestId('dlg-footer')).toHaveStyle({ paddingBottom: GUTTER });
  });

  it('a centred card without a footer adds no strip under its body', () => {
    renderDialog('center', false);
    expect(screen.getByTestId('dlg-bottom-strip')).toHaveStyle({ height: 0 });
  });

  it('a sheet keeps its buttons above the navigation bar', () => {
    renderDialog('sheet');
    expect(screen.getByTestId('dlg-footer')).toHaveStyle({
      paddingBottom: GUTTER + BOTTOM_INSET,
    });
  });

  it('a sheet without a footer keeps its body above the navigation bar', () => {
    renderDialog('sheet', false);
    expect(screen.getByTestId('dlg-bottom-strip')).toHaveStyle({ height: BOTTOM_INSET });
  });

  it('a sheet drops the strip while the keyboard covers the navigation bar', () => {
    mockKeyboardInset = 320;
    renderDialog('sheet');
    expect(screen.getByTestId('dlg-footer')).toHaveStyle({ paddingBottom: GUTTER });
  });

  it('a confirmation shows no empty band under its buttons', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        title="Leave Duncit?"
        message="Pressing back again will close the app."
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        testID="exit-confirm"
      />,
    );
    expect(screen.getByTestId('exit-confirm-footer')).toHaveStyle({ paddingBottom: GUTTER });
  });
});
