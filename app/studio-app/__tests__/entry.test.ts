const mockOrder: string[] = [];
jest.mock('expo', () => ({
  registerRootComponent: (c: unknown) => mockOrder.push(`register:${typeof c}`),
}));
jest.mock('../../mobile-app/src/services/global-errors', () => ({
  installGlobalErrorCapture: () => mockOrder.push('errors'),
}));
jest.mock('../src/app/logging', () => ({ startStudioAppLogs: () => mockOrder.push('logs') }));
jest.mock('../src/app/StudioApp', () => ({ StudioApp: () => null }));

it('starts logging, then error capture, then registers Venue Studio', () => {
  jest.requireActual('../index');
  expect(mockOrder).toEqual(['logs', 'errors', 'register:function']);
});
