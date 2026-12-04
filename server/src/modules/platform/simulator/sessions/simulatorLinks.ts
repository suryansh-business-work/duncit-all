import { settingsService } from '@modules/platform/settings/settings.service';
import { SimulatorApplicationModel, type ISimulatorApplication } from '../registry/simulatorApplication.model';

/**
 * Pages an application links out to that a session may follow: the Terms and
 * Privacy pages the admin Branding setting points at (mWeb opens them in a new
 * tab) and the public website of the same environment.
 *
 * They are for reading. The worker lets a page on these hosts make GET, HEAD
 * and OPTIONS requests only, whatever the session's own mode, so following a
 * link can never change data on a host the application does not own.
 */

const MAX_LINK_HOSTS = 20;

const httpsHostOf = (raw: string | null | undefined): string => {
  if (!raw || !URL.canParse(raw)) return '';
  const url = new URL(raw);
  return url.protocol === 'https:' ? url.hostname.toLowerCase() : '';
};

export async function linkHostsOf(application: Pick<ISimulatorApplication, 'environment' | 'navigation_hosts'>): Promise<string[]> {
  const [branding, websites] = await Promise.all([
    settingsService.getBranding(),
    SimulatorApplicationModel.find({ kind: 'WEBSITE', environment: application.environment }).select('base_url').lean(),
  ]);
  const own = new Set(application.navigation_hosts);
  const hosts = [branding.terms_url, branding.privacy_url, ...websites.map(({ base_url }) => base_url)].map(httpsHostOf);
  return [...new Set(hosts)].filter((host) => host !== '' && !own.has(host)).slice(0, MAX_LINK_HOSTS);
}
