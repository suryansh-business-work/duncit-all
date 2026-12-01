import { registerRoot } from 'remotion';
import { RemotionRoot } from './RemotionRoot';

/** The entry point the render worker's image bundles (simulator/src/render/bundle.ts). Never imported by the portal. */
registerRoot(RemotionRoot);
