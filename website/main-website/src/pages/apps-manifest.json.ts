import type { APIRoute } from 'astro';
import { appsManifest, appsPageEntries, namedApps } from '../lib/apps-page';
import { fetchBranding, fetchStudioApps } from '../lib/site-data';
import { getTranslator } from '../lib/i18n';
import { urlConfigs } from '../config/url-configs';

/**
 * Which app each built /apps/<slug> page is (id + the slug it was built
 * under), for the site server: it finds an app's page by its id, so a renamed
 * app's new slug and its old /apps/<id> address both reach the right page.
 */
export const GET: APIRoute = async () => {
  const [{ t }, branding, studioApps] = await Promise.all([getTranslator(), fetchBranding(), fetchStudioApps()]);
  const entries = appsPageEntries({ android: branding.android_app_url, ios: branding.ios_app_url, web: urlConfigs.mwebUrl }, studioApps);
  return new Response(JSON.stringify(appsManifest(namedApps(entries, t))), { headers: { 'content-type': 'application/json' } });
};
