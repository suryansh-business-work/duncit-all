import type { APIRoute } from 'astro';
import { buildRobotsTxt, PREVIEW_DISALLOW, ROBOTS_HEADERS } from '@duncit/brand/seo';
import { siteUrls } from '../config/site-config';

export const GET: APIRoute = () => new Response(buildRobotsTxt(siteUrls.siteUrl, [PREVIEW_DISALLOW]), { headers: ROBOTS_HEADERS });
