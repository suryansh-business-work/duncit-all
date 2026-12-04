import { ScrollView, Text } from 'react-native';
import { screen, within } from '@testing-library/react-native';

import { StepperLayout } from '@/components/create-pod/StepperLayout';
import { renderWithProviders } from '@/utils/test-utils';

describe('StepperLayout', () => {
  it('scrolls the header and the step, and keeps the action row pinned outside the scroll', () => {
    renderWithProviders(
      <StepperLayout
        header={<Text testID="banner">banner</Text>}
        footer={<Text testID="next">Next</Text>}
      >
        <Text testID="step">step</Text>
      </StepperLayout>,
    );
    const scroll = within(screen.UNSAFE_getByType(ScrollView));
    expect(scroll.getByTestId('banner')).toBeOnTheScreen();
    expect(scroll.getByTestId('step')).toBeOnTheScreen();
    expect(scroll.queryByTestId('create-pod-footer')).toBeNull();
    expect(within(screen.getByTestId('create-pod-footer')).getByTestId('next')).toBeOnTheScreen();
  });

  it('needs no header', () => {
    renderWithProviders(
      <StepperLayout footer={<Text testID="next">Next</Text>}>
        <Text testID="step">step</Text>
      </StepperLayout>,
    );
    expect(screen.getByTestId('step')).toBeOnTheScreen();
    expect(screen.getByTestId('next')).toBeOnTheScreen();
  });
});
