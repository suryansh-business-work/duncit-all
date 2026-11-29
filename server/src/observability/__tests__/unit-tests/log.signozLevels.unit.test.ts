/**
 * The SigNoz half of the log funnel ships warnings and errors only — server and
 * client records alike — while Mongo persistence keeps honouring the
 * admin-selected levels.
 */
const mockEmit = jest.fn();

jest.mock('@opentelemetry/api-logs', () => {
  const actual = jest.requireActual('@opentelemetry/api-logs');
  return { ...actual, logs: { ...actual.logs, getLogger: () => ({ emit: mockEmit }) } };
});

import { SeverityNumber } from '@opentelemetry/api-logs';
import { logs, ingestRemoteLog } from '../../log';
import { telemetryRuntime } from '../../telemetryRuntime';

const clientRecord = (level: unknown) => ({
  app: 'portal',
  portal: 'partners-app',
  page: 'bookings',
  component: 'BookingsTable',
  platform: 'web',
  environment: 'production',
  level,
});

describe('log funnel → SigNoz levels', () => {
  beforeEach(() => {
    mockEmit.mockClear();
    telemetryRuntime.configure({ signozEnabled: true, persistLevels: ['error', 'warn'] });
  });

  it('ships server warnings and errors with their severity', () => {
    logs.server.warn('payments', 'refund', { reason: 'gateway slow' });
    logs.server.error('payments', 'capture', { error: new Error('declined') });

    expect(mockEmit).toHaveBeenCalledTimes(2);
    expect(mockEmit.mock.calls[0][0]).toMatchObject({ severityNumber: SeverityNumber.WARN, severityText: 'WARN' });
    expect(mockEmit.mock.calls[1][0]).toMatchObject({
      severityNumber: SeverityNumber.ERROR,
      severityText: 'ERROR',
      attributes: expect.objectContaining({ page: 'payments', component: 'capture', 'error.message': 'declined' }),
    });
  });

  it('keeps server debug and info off SigNoz', () => {
    logs.server.debug('bootstrap', 'config');
    logs.server.info('bootstrap', 'listen', { port: 4000 });

    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('applies the same rule to client records', () => {
    ingestRemoteLog(clientRecord('info'));
    ingestRemoteLog(clientRecord('debug'));
    ingestRemoteLog(clientRecord('error'));

    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit.mock.calls[0][0]).toMatchObject({
      severityText: 'ERROR',
      attributes: expect.objectContaining({ app: 'portal', portal: 'partners-app' }),
    });
  });

  it('treats a client record with an unknown level as info and does not ship it', () => {
    ingestRemoteLog(clientRecord('verbose'));

    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('ships nothing, not even errors, when SigNoz is switched off', () => {
    telemetryRuntime.configure({ signozEnabled: false, persistLevels: ['error', 'warn'] });

    logs.server.error('payments', 'capture', { error: new Error('declined') });
    ingestRemoteLog(clientRecord('warn'));

    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('still persists an info record to Mongo when an admin selected info', () => {
    const persisted: unknown[] = [];
    telemetryRuntime.registerPersistHandler((r) => persisted.push(r));
    telemetryRuntime.configure({ signozEnabled: true, persistLevels: ['info'] });

    logs.server.info('bootstrap', 'listen');

    expect(mockEmit).not.toHaveBeenCalled();
    expect(persisted).toEqual([expect.objectContaining({ level: 'info', page: 'bootstrap' })]);
  });
});
