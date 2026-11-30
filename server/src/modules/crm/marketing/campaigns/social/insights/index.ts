import type { SocialChannel } from '../../campaign.types';
import { facebookInsights } from './facebook.insights';
import type { NetworkInsights } from './insight.types';
import { instagramInsights } from './instagram.insights';
import { linkedinInsights } from './linkedin.insights';
import { threadsInsights } from './threads.insights';
import { xInsights } from './x.insights';
import { youtubeInsights } from './youtube.insights';

/** Where each network's figures are read: its own insights API, and nothing in between. */
export const INSIGHTS: Readonly<Record<SocialChannel, NetworkInsights>> = {
  INSTAGRAM: instagramInsights,
  FACEBOOK: facebookInsights,
  THREADS: threadsInsights,
  YOUTUBE: youtubeInsights,
  LINKEDIN: linkedinInsights,
  X: xInsights,
};
