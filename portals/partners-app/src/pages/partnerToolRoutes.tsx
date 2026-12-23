import type { ReactElement } from 'react';
import { Route } from 'react-router';
import { LEARNING_PATH } from '../components/LearningHeaderButton';
import LearningPage from './learning-page';
import McpPage from './mcp-page';

/**
 * Learning (the header's how-to videos) and MCP (Claude / ChatGPT for the
 * studios) — open to every signed-in partner, so outside every studio's paths.
 * `authed` is the console's page wrapper (chrome, gate, error boundary).
 */
export function partnerToolRoutes(authed: (page: ReactElement) => ReactElement) {
  return (
    <>
      <Route path={LEARNING_PATH} element={authed(<LearningPage />)} />
      <Route path="/mcp" element={authed(<McpPage />)} />
    </>
  );
}
