import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { renderWithProviders } from '@/utils/test-utils';

const mount = (
  over: { busy?: boolean; disabled?: boolean; destructive?: boolean; outline?: boolean } = {},
) => {
  const onCancel = jest.fn();
  const onConfirm = jest.fn();
  renderWithProviders(
    <ConfirmFooter
      cancelLabel="Cancel"
      confirmLabel="Accept"
      busy={over.busy ?? false}
      disabled={over.disabled}
      destructive={over.destructive ?? false}
      outline={over.outline}
      cancelTestID="footer-cancel"
      confirmTestID="footer-confirm"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />,
  );
  return { onCancel, onConfirm };
};

describe('ConfirmFooter', () => {
  it('confirms and cancels when nothing holds it', () => {
    const { onCancel, onConfirm } = mount();
    expect(screen.getByTestId('footer-confirm')).not.toBeDisabled();
    fireEvent.press(screen.getByTestId('footer-confirm'));
    fireEvent.press(screen.getByTestId('footer-cancel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('holds the confirm while it cannot be pressed yet, leaving Cancel free', () => {
    const { onCancel, onConfirm } = mount({ disabled: true });
    expect(screen.getByTestId('footer-confirm')).toBeDisabled();
    fireEvent.press(screen.getByTestId('footer-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTestId('footer-cancel')).not.toBeDisabled();
    fireEvent.press(screen.getByTestId('footer-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('takes no press on either pill while busy', () => {
    const { onCancel, onConfirm } = mount({ busy: true });
    fireEvent.press(screen.getByTestId('footer-confirm'));
    fireEvent.press(screen.getByTestId('footer-cancel'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('outlines a destructive confirm only when the screen asks for it', () => {
    const drawn = () => StyleSheet.flatten(screen.getByTestId('footer-confirm').props.style);
    mount({ destructive: true });
    expect(drawn().borderTopWidth).toBe(0);
    expect(drawn().backgroundColor).not.toBe('transparent');
    screen.unmount();

    const { onConfirm } = mount({ destructive: true, outline: true });
    expect(drawn().borderTopWidth).toBe(1);
    expect(drawn().backgroundColor).toBe('transparent');
    fireEvent.press(screen.getByTestId('footer-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('sizes both pills as a floor, so a large font grows them', () => {
    mount();
    for (const id of ['footer-cancel', 'footer-confirm']) {
      const drawn = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(drawn.minHeight).toBe(48);
      expect(drawn.height).toBeUndefined();
    }
  });
});
