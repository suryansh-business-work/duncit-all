import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { useForm } from 'react-hook-form';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';

// Both child fields depend on the media-picker workspace package.
// MediaUrlsField uses the default export (a dialog); PodReelAccordion uses the
// named upload/compress helpers. Stub all of them.
vi.mock('@duncit/media-picker', () => ({
  __esModule: true,
  default: ({ open, onClose, onPicked }: any) =>
    open ? (
      <div data-testid="picker">
        <button type="button" onClick={() => onPicked('https://ik.example/cover.jpg')}>
          pick-image
        </button>
        <button type="button" onClick={onClose}>
          close-picker
        </button>
      </div>
    ) : null,
  useImagekitDirectUpload: () => ({ upload: vi.fn(), uploading: false }),
  compressUploadedVideo: vi.fn(),
  // PodReelAccordion sizes the reel from Admin > Upload Settings.
  MB: 1024 * 1024,
  useUploadCaps: () => ({ maxVideoBytes: 25 * 1024 * 1024 }),
}));

import { POD_DESCRIPTION_MIN, POD_TITLE_MAX } from '@duncit/utils';
import BasicsStep from '../BasicsStep';
import { fallbackT } from '../../../../../i18n/fallback';
import { blankCreatePodForm } from '../../create-pod.types';

let formRef: any;

function Harness({ withErrors = false }: { withErrors?: boolean }) {
  const form = useForm({ defaultValues: { ...blankCreatePodForm } });
  formRef = form;
  useEffect(() => {
    if (withErrors) {
      form.setError('pod_title', { message: 'Title is required' });
      form.setError('pod_description', { message: 'Description is required' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <BasicsStep form={form as any} hostCategories={[]} />;
}

function renderStep(withErrors = false) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
      <Harness withErrors={withErrors} />
    </MockedProvider>,
  );
}

describe('BasicsStep', () => {
  it('renders the title and description fields with default helper text', () => {
    renderStep();
    expect(screen.getByPlaceholderText('e.g. Downtown Runners Club')).toBeInTheDocument();
    expect(screen.getByText(/What is this pod about\? \(3–120 characters\)/)).toBeInTheDocument();
    expect(screen.getByText(/Tell people what to expect/)).toBeInTheDocument();
    // Cover media + offers show; hashtags, optional settings and the reel are
    // folded under More options until it opens.
    expect(screen.getByText(/Cover image \(at least one image\)/)).toBeInTheDocument();
    expect(screen.getByText('What this pod offers')).toBeInTheDocument();
    const more = screen.getByTestId('create-pod-details-more-toggle');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Hashtags')).toBeInTheDocument();
    expect(screen.getByTestId('create-pod-optional-settings')).toHaveTextContent('Additional Info');
    expect(screen.getByRole('button', { name: /Pod Reel/ })).toBeInTheDocument();
  });

  it('updates form values as the user types the title and description', () => {
    renderStep();
    const title = screen.getByPlaceholderText('e.g. Downtown Runners Club');
    fireEvent.change(title, { target: { value: 'Morning Yoga' } });
    expect(formRef.getValues('pod_title')).toBe('Morning Yoga');

    const desc = screen.getByPlaceholderText(/Describe the purpose, vibe/);
    fireEvent.change(desc, { target: { value: 'A calm session' } });
    expect(formRef.getValues('pod_description')).toBe('A calm session');
  });

  it('counts the title against its limit as it is typed, trimmed, and warns at the limit', () => {
    renderStep();
    const title = screen.getByPlaceholderText('e.g. Downtown Runners Club');
    expect(title).toHaveAttribute('maxLength', String(POD_TITLE_MAX));
    const count = (n: number) => fallbackT('mweb.createPod.charCount', { vars: { count: n, max: POD_TITLE_MAX } });
    expect(screen.getByText(count(0))).toBeInTheDocument();
    fireEvent.change(title, { target: { value: '  Morning Yoga  ' } });
    const typed = screen.getByText(count('Morning Yoga'.length));
    expect(typed).toHaveStyle({ fontVariantNumeric: 'tabular-nums' });
    const calm = getComputedStyle(typed).color;
    fireEvent.change(title, { target: { value: 'x'.repeat(POD_TITLE_MAX) } });
    // At the limit the count turns to the error ink (a colour the theme names).
    expect(getComputedStyle(screen.getByText(count(POD_TITLE_MAX))).color).not.toBe(calm);
  });

  it('says how long a description must be until it is long enough', () => {
    renderStep();
    const minHint = fallbackT('mweb.createPod.descriptionMinHint', { vars: { min: POD_DESCRIPTION_MIN } });
    expect(screen.getByText(minHint)).toBeInTheDocument();
    const desc = screen.getByPlaceholderText(/Describe the purpose, vibe/);
    fireEvent.change(desc, { target: { value: 'x'.repeat(POD_DESCRIPTION_MIN - 1) } });
    expect(screen.getByText(minHint)).toBeInTheDocument();
    fireEvent.change(desc, { target: { value: 'x'.repeat(POD_DESCRIPTION_MIN) } });
    expect(screen.queryByText(minHint)).not.toBeInTheDocument();
  });

  it('shows validation error helper text when the form has field errors', () => {
    renderStep(true);
    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
  });

  it('adds a "what this pod offers" chip through ChipArrayField', () => {
    renderStep();
    const offersInput = screen.getByPlaceholderText('e.g. Coaching, Snacks, Equipment');
    fireEvent.change(offersInput, { target: { value: 'Coaching' } });
    fireEvent.keyDown(offersInput, { key: 'Enter' });
    expect(formRef.getValues('what_this_pod_offers')).toEqual(['Coaching']);
    expect(screen.getByText('Coaching')).toBeInTheDocument();
  });

  it('adds a hashtag chip and serializes it back into the form', () => {
    renderStep();
    fireEvent.click(screen.getByTestId('create-pod-details-more-toggle'));
    const tagInput = screen.getByPlaceholderText('Type a tag and press Enter');
    fireEvent.change(tagInput, { target: { value: 'run' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    expect(formRef.getValues('pod_hashtag_text')).toBe('#run');
    expect(screen.getByText('#run')).toBeInTheDocument();
  });

  it('picks a cover image via the media dialog and stores it in media_text', async () => {
    renderStep();
    fireEvent.click(screen.getByRole('button', { name: 'Upload an image' }));
    fireEvent.click(screen.getByText('pick-image'));
    await waitFor(() =>
      expect(formRef.getValues('media_text')).toBe('https://ik.example/cover.jpg'),
    );
  });
});
