import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';

// Animations finish at once, so a step's exit never holds the next one back.
MotionGlobalConfig.skipAnimations = true;

afterEach(() => {
  cleanup();
});
