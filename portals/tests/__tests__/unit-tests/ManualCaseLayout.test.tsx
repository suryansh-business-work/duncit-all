import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';

/**
 * The case page's own job is ordering its cards. The cards that read their own
 * data are stood in for by named placeholders; the attachments card is real.
 */
vi.mock('../../src/pages/manual/case-detail/CaseHeader', () => ({ default: () => <div>header</div> }));
vi.mock('../../src/pages/manual/case-detail/CaseMeta', () => ({ default: () => <div>meta</div> }));
vi.mock('../../src/pages/manual/case-detail/details', () => ({ default: () => <div>details</div> }));
vi.mock('../../src/pages/manual/case-detail/CaseTabs', () => ({ default: () => <div>tabs</div> }));
vi.mock('../../src/pages/manual/case-detail/steps', () => ({ default: () => <div>steps</div> }));
vi.mock('../../src/pages/manual/case-detail/rich-section', () => ({
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));
vi.mock('../../src/pages/manual/case-detail/attachments/AttachmentGallery', () => ({
  default: ({ urls }: { urls: string[] }) => <div>gallery of {urls.length}</div>,
}));

import CaseLayout from '../../src/pages/manual/case-detail/CaseLayout';
import type { ManualCase } from '../../src/pages/manual/shared/types';

const record = {
  id: 'case-1',
  updated_at: '2026-12-21T10:00:00.000Z',
  attachments: ['https://ik.imagekit.io/duncit/tests/manual/clip.mp4'],
} as unknown as ManualCase;

describe('CaseLayout', () => {
  it('puts the pictures and videos after the written sections and before the comments', () => {
    const { container } = renderWithProviders(<CaseLayout record={record} />);
    const text = container.textContent ?? '';
    const at = (needle: string) => text.indexOf(needle);

    expect(screen.getByText('gallery of 1')).toBeInTheDocument();
    expect(at('Actual result')).toBeGreaterThan(-1);
    expect(at('Pictures and videos')).toBeGreaterThan(at('Actual result'));
    expect(at('tabs')).toBeGreaterThan(at('gallery of 1'));
  });
});
