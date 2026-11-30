import { registerRoot } from 'remotion';
import { RemotionRoot } from './RemotionRoot';

/** The entry point a cloud render bundles — see `.github/workflows/reel-render.yml`. Never imported by the portal. */
registerRoot(RemotionRoot);
