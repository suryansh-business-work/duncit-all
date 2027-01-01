import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { ScreenFooter, ScreenFooterProvider } from '@/components/ScreenFooter';

function Form() {
  const [count, setCount] = useState(0);
  const [shown, setShown] = useState(true);
  return (
    <View testID="scroll">
      <Pressable testID="bump" onPress={() => setCount((value) => value + 1)} />
      <Pressable testID="drop" onPress={() => setShown(false)} />
      {shown ? (
        <ScreenFooter>
          <Text testID="footer">{`Save ${count}`}</Text>
        </ScreenFooter>
      ) : null}
    </View>
  );
}

describe('ScreenFooter', () => {
  it('lifts its children out of the scroll and keeps them current', () => {
    render(
      <ScreenFooterProvider>
        <Form />
      </ScreenFooterProvider>,
    );
    expect(screen.getByTestId('footer')).toHaveTextContent('Save 0');
    expect(within(screen.getByTestId('scroll')).queryByTestId('footer')).toBeNull();
    fireEvent.press(screen.getByTestId('bump'));
    expect(screen.getByTestId('footer')).toHaveTextContent('Save 1');
  });

  it('clears the pinned block when its owner goes away', () => {
    render(
      <ScreenFooterProvider>
        <Form />
      </ScreenFooterProvider>,
    );
    fireEvent.press(screen.getByTestId('drop'));
    expect(screen.queryByTestId('footer')).toBeNull();
  });

  it('draws in place when there is no frame to pin to', () => {
    render(<Form />);
    expect(within(screen.getByTestId('scroll')).getByTestId('footer')).toBeTruthy();
  });
});
