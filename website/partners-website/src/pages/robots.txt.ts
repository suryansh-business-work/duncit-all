import type { APIRoute } from 'astro';
import { buildRobotsTxt, PREVIEW_DISALLOW, ROBOTS_HEADERS } from '@duncit/brand/seo';
import { urlConfigs } from '../config/url-configs';

export const GET: APIRoute = () => new Response(buildRobotsTxt(urlConfigs.siteUrl, [PREVIEW_DISALLOW]), { headers: ROBOTS_HEADERS });
