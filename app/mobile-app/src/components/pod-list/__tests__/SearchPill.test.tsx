import { fireEvent, render, screen } from '@testing-library/react-native';
import { TamaguiProvider } from 'tamagui';
import config from '../../../../tamagui.config';
import { SearchPill } from '../SearchPill';

const renderPill = (autoFocus?: boolean, onChangeText = jest.fn()) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <SearchPill
        testID="pill"
        ariaLabel="Search pods"
        placeholder="Search"
        value=""
        onChangeText={onChangeText}
        autoFocus={autoFocus}
      />
    </TamaguiProvider>,
  );

describe('SearchPill', () => {
  it('puts the focus in the box on native when asked (Tamagui reads autoFocusNative there)', () => {
    renderPill(true);
    expect(screen.getByTestId('pill')).toHaveProp('autoFocus', true);
  });

  it('leaves the focus alone when not asked', () => {
    renderPill();
    expect(screen.getByTestId('pill')).not.toHaveProp('autoFocus', true);
  });

  it('hands typed text back and names the box for screen readers', () => {
    const onChangeText = jest.fn();
    renderPill(false, onChangeText);
    fireEvent.changeText(screen.getByLabelText('Search pods'), 'yoga');
    expect(onChangeText).toHaveBeenCalledWith('yoga');
  });
});
