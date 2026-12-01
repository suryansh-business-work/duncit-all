import type { AppNavItem } from '@duncit/shell';
import { SIMULATOR_PATHS } from '../pages/app-web-simulator/shared/paths';

/**
 * Real browsers on real Duncit applications: launch, record, edit, publish.
 * Two groups inside it, because making a video and running the simulator are
 * different people's days.
 */
export const SIMULATOR_NAV = {
  label: 'App Web Simulator', labelKey: 'simulator.nav.title',
  icon: 'android',
  children: [
    { label: 'Overview', labelKey: 'simulator.nav.overview', to: SIMULATOR_PATHS.overview, icon: 'dashboard' },
    { label: 'Launch Simulator', labelKey: 'simulator.nav.launch', to: SIMULATOR_PATHS.launch, icon: 'installMobile' },
    { label: 'Device Profiles', labelKey: 'simulator.nav.devices', to: SIMULATOR_PATHS.devices, icon: 'android' },
    { label: 'Credential Vault', labelKey: 'simulator.nav.vault', to: SIMULATOR_PATHS.vault, icon: 'lock' },
    { label: 'Access Management', labelKey: 'simulator.nav.access', to: SIMULATOR_PATHS.access, icon: 'verified-user' },
    { label: 'Automation & Scenarios', labelKey: 'simulator.nav.scenarios', to: SIMULATOR_PATHS.scenarios, icon: 'rule' },
    { label: 'Screen Recordings', labelKey: 'simulator.nav.recordings', to: SIMULATOR_PATHS.recordings, icon: 'movie' },
    { label: 'Video Editor', labelKey: 'simulator.nav.editor', to: SIMULATOR_PATHS.editor, icon: 'timeline' },
    { label: 'Video Generation', labelKey: 'simulator.nav.generation', to: SIMULATOR_PATHS.generation, icon: 'insights' },
    { label: 'Render Queue', labelKey: 'simulator.nav.renders', to: SIMULATOR_PATHS.renders, icon: 'speed' },
    { label: 'Publishing History', labelKey: 'simulator.nav.publishing', to: SIMULATOR_PATHS.publishing, icon: 'upload' },
    { label: 'Session & Activity Logs', labelKey: 'simulator.nav.logs', to: SIMULATOR_PATHS.logs, icon: 'terminal' },
    { label: 'Simulator Settings', labelKey: 'simulator.nav.settings', to: SIMULATOR_PATHS.settings, icon: 'settings' },
  ],
} as const satisfies AppNavItem;
