/** Upload Pod Media: the shared view, for the pod in the address. */
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { mwebPodMediaLabels } from '@duncit/utils';

import PodMediaPage from '..';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ meta: vi.fn() }));

vi.mock('@duncit/host-pod-actions', () => ({
  PodMediaView: ({ podId }: { podId: string }) => <div data-testid="media-view">{podId}</div>,
}));
vi.mock('../../host-manage-page/HostPodActionsBridge', () => ({
  default: ({ children }: { children: ReactNode }) => <div data-testid="bridge">{children}</div>,
}));
vi.mock('../../pod-pending-page/PageBackHeader', () => ({
  default: ({ title, backLabel }: { title: string; backLabel: string }) => (
    <header>
      <h1>{title}</h1>
      <span>{backLabel}</span>
    </header>
  ),
}));
vi.mock('../../../app/pageMeta', () => ({ useEntityPageMeta: h.meta }));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/pod-media/:podId" element={<PodMediaPage />} />
        <Route path="/pod-media" element={<PodMediaPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('PodMediaPage', () => {
  const labels = mwebPodMediaLabels(fallbackT);

  it('shows the media view of the pod in the address, inside the surface’s picker config', () => {
    renderAt('/pod-media/pod-42');
    const bridge = screen.getByTestId('bridge');
    expect(isAnimated(screen.getByTestId('media-view'))).toBe(true);
    expect(within(bridge).getByTestId('media-view')).toHaveTextContent('pod-42');
    expect(screen.getByRole('heading', { name: labels.pageTitle })).toBeInTheDocument();
    expect(screen.getByText(labels.back)).toBeInTheDocument();
    expect(h.meta).toHaveBeenCalledWith(labels.pageTitle);
  });

  it('asks for no particular pod when the address names none', () => {
    renderAt('/pod-media');
    expect(screen.getByTestId('media-view')).toBeEmptyDOMElement();
  });
});
