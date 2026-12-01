import { CONSENT_HEADER, consentHeaderValue, readWebConsent } from '@duncit/utils';
import { clientIdentityHeaders } from '@duncit/user-core';
import type { GraphqlResponse } from '../widgets/dom';
import type { ExperienceCopy } from './copy';
import type { WxConfig, WxPreviewConfig, WxSite } from './types';

/** What a page tells the renderer about itself (SiteExperience.astro). */
export interface ExperienceSettings {
  site: WxSite;
  /** Which app the requests name: `main-website`, `ads-website` and so on. */
  app: string;
  graphqlUrl: string;
  serverUrl: string;
  copy: ExperienceCopy;
}

/** Thrown when the server answers with anything but a configuration. */
export class ConfigRefused extends Error {
  readonly status: number;

  constructor(status: number) {
    super(String(status));
    this.status = status;
  }
}

/** The configuration of one page. Rejects on any answer but a good one: the page then stays as it was built. */
export async function fetchConfig(settings: Pick<ExperienceSettings, 'serverUrl' | 'site'>, path: string): Promise<WxConfig> {
  const query = new URLSearchParams({ site: settings.site, path });
  const response = await fetch(`${settings.serverUrl}/wx/config?${query}`, { credentials: 'omit' });
  if (!response.ok) throw new ConfigRefused(response.status);
  return response.json();
}

/** The drafts a preview link stands for. Rejects when the link is forged, has expired, or is another website's. */
export async function fetchPreview(settings: Pick<ExperienceSettings, 'serverUrl'>, token: string, path: string): Promise<WxPreviewConfig> {
  const response = await fetch(`${settings.serverUrl}/wx/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, path }),
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) throw new ConfigRefused(response.status);
  return response.json();
}

/** One GraphQL call. `last` lets it outlive the page. */
export async function callGraphql<T>(
  settings: Pick<ExperienceSettings, 'graphqlUrl' | 'app'>,
  query: string,
  variables: Readonly<Record<string, unknown>>,
  last = false
): Promise<GraphqlResponse<T>> {
  const response = await fetch(settings.graphqlUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [CONSENT_HEADER]: consentHeaderValue(readWebConsent()),
      ...clientIdentityHeaders('WEBSITE', settings.app),
    },
    body: JSON.stringify({ query, variables }),
    keepalive: last,
  });
  return response.json();
}
