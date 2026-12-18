import { render, screen } from '@testing-library/react-native';

import { DeviceHome } from '../DeviceHome';

const mockHeartbeat = jest.fn();
jest.mock('../useDeviceHeartbeat', () => ({ useDeviceHeartbeat: () => mockHeartbeat() }));
jest.mock('@studio/navigation/StudioTabs', () => {
  const { Text } = jest.requireActual('react-native');
  return { StudioTabs: () => <Text>studio-tabs</Text> };
});

it('shows the device tabs with the heartbeat running', () => {
  render(<DeviceHome />);
  expect(screen.getByText('studio-tabs')).toBeTruthy();
  expect(mockHeartbeat).toHaveBeenCalled();
});
