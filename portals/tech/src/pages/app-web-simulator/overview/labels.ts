import type { KeyMap } from '../shared/labels';

export const WARNING_KEY: KeyMap = {
  EMERGENCY_STOP: 'simulator.warning.emergencyStop',
  PRODUCTION_ENABLED: 'simulator.warning.productionEnabled',
  ACCOUNTS_EXPIRED: 'simulator.warning.accountsExpired',
  ACCOUNTS_OVERDUE: 'simulator.warning.accountsOverdue',
  ACCOUNTS_FAILING: 'simulator.warning.accountsFailing',
  DENIED_TODAY: 'simulator.warning.deniedToday',
};

export const WORKER_KEY: KeyMap = {
  browser: 'simulator.worker.browser',
  render: 'simulator.worker.render',
};

export const DAYS_KEY: KeyMap = {
  '1': 'simulator.overview.days1',
  '7': 'simulator.overview.days7',
  '30': 'simulator.overview.days30',
  '90': 'simulator.overview.days90',
};
