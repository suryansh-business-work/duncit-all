import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import VideoForm from '../../../../src/pages/uploads/upload-dialog/video.form';
import { blankVideoValues } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { renderScreen } from '../../helpers/render';

const h = vi.hoisted(() => ({ capture: vi.fn() }));

vi.mock('@duncit/media-picker', () => ({ useUploadCaps: () => ({ maxVideoBytes: 1024, maxImageBytes: 1024, allowedVideoFormats: ['mp4'] }), directUploadToImagekit: vi.fn(), uploadImageToImagekit: vi.fn() }));
vi.mock('../../../../src/pages/uploads/mediaProbe', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../src/pages/uploads/mediaProbe')>()),
  captureVideoFrame: h.capture,
}));
// The real field hides its frame button until a video is picked; this one asks anyway.
vi.mock('../../../../src/pages/uploads/upload-dialog/ThumbnailField', () => ({
  default: ({ onPickFrame }: { onPickFrame: () => void }) => (
    <button type="button" onClick={onPickFrame}>
      ask-for-a-frame
    </button>
  ),
}));

describe('taking a frame with no video picked', () => {
  it('reads no video and reports no problem', () => {
    renderScreen(<VideoForm initialValues={blankVideoValues()} errorMessage={null} onSubmit={vi.fn()} />, {});

    fireEvent.click(screen.getByRole('button', { name: 'ask-for-a-frame' }));

    expect(h.capture).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
