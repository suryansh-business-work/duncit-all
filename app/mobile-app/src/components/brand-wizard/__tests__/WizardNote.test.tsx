import { screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { renderWithProviders } from '@/utils/test-utils';
import { WizardNote } from '../WizardNote';

describe('WizardNote', () => {
  it.each([
    ['info', 'info-outline', 'status'],
    ['success', 'check-circle-outline', 'status'],
    ['warning', 'warning-amber', 'status'],
    ['error', 'error-outline', 'alert'],
  ] as const)('leads a %s note with its icon', (tone, icon, role) => {
    renderWithProviders(<WizardNote tone={tone} text="Read this" testID="note" />);
    expect(screen.UNSAFE_getByProps({ name: icon })).toBeTruthy();
    expect(screen.getByRole(role)).toHaveTextContent('Read this');
  });

  it('keeps its title and what sits under the words', () => {
    renderWithProviders(
      <WizardNote tone="info" title="Payout" text="Read this" testID="note">
        <Text>Under it</Text>
      </WizardNote>,
    );
    expect(screen.getByText('Payout')).toBeOnTheScreen();
    expect(screen.getByText('Under it')).toBeOnTheScreen();
  });
});
