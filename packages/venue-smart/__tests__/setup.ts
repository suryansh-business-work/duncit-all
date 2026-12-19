import { afterEach, expect, vi } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup, configure } from '@testing-library/react';
import { liveSockets } from './common/fakeSocket';

// The live camera picture never opens a real connection here.
vi.mock('socket.io-client', () => import('./common/fakeSocket'));

expect.extend(matchers);

// The whole suite runs in parallel under coverage on a shared CI box, where a
// list re-render can take longer than Testing Library's 1 s default.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  liveSockets.length = 0;
});
