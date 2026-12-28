import { afterEach, expect } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup, configure } from '@testing-library/react';
// The browser gaps AG Grid reaches for (sizes, matchMedia, object URLs) live with the table package.
import '@duncit/table/test-setup';

expect.extend(matchers);

// The suite runs in parallel under coverage on a shared CI box, where a form
// re-render can take longer than Testing Library's 1 s default.
configure({ asyncUtilTimeout: 5000 });

afterEach(cleanup);
