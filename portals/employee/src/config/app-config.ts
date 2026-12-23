/**
 * Per-app configuration for the Duncit Employee console. Reusable configuration only —
 * no dynamic business data. `requiredRoles` is overridable via `VITE_REQUIRED_ROLES`.
 */
import { parseEnvRoles, type AppConfig } from '@duncit/shell';

export const appConfig = {
  key: 'employee',
  name: 'Employee',
  fullName: 'Duncit Employee',
  tagline: 'Your profile, requests and workplace tools.',
  taglineKey: 'shell.portal.employee.tagline',
  promoTitle: 'Your workday, simpler',
  promoTitleKey: 'shell.portal.employee.promoTitle',
  promoText: 'Profile, payslips and requests in one place.',
  promoTextKey: 'shell.portal.employee.promoText',
  portalLabel: 'Employee Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/4974915/pexels-photo-4974915.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['EMPLOYEE']),
  tokenKey: 'employee_token',
  colorModeKey: 'employee_color_mode',
  accent: { light: '#5eead4', main: '#14b8a6', hover: '#0d9488', active: '#0f766e' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'My Expenses', labelKey: 'shell.nav.myExpenses', to: '/expenses', icon: 'expenses' },
    { label: 'My Targets', labelKey: 'shell.nav.myTargets', to: '/targets', icon: 'flag' },
    { label: 'My HR Record', labelKey: 'shell.nav.myHrRecord', to: '/my-record', icon: 'contacts' },
    { label: 'My Payslips', labelKey: 'shell.nav.myPayslips', to: '/payslips', icon: 'receipt' },
    { label: 'My Leave', labelKey: 'shell.nav.myLeave', to: '/leave', icon: 'work' },
    { label: 'My Calendar', labelKey: 'shell.nav.myCalendar', to: '/calendar', icon: 'calendar' },
    { label: 'Meetings & Standups', labelKey: 'shell.nav.meetingsStandups', to: '/notetaker', icon: 'hearing' },
    { label: 'Bank Account', labelKey: 'shell.nav.myBankAccount', to: '/bank-account', icon: 'wallet' },
  ],
  modules: [],
} satisfies AppConfig;
