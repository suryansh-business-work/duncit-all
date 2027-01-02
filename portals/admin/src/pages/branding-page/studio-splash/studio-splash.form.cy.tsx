import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import StudioSplashForm from './studio-splash.form';
import { makeStudioSplashSchema, toStudioSplashValues } from './studio-splash.schema';
import type { StudioSplashFormProps, StudioSplashValues } from './studio-splash.types';

/** The real picker opens the media library dialog; here it is a plain box holding the URL. */
vi.mock('../../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange }: Readonly<{ label: string; value: string; onChange: (url: string) => void }>) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const NONE: StudioSplashValues = { splash_url: '', splash_type: 'IMAGE', splash_fold_url: '', splash_fold_type: 'IMAGE' };
const ART = 'https://cdn.duncit.com/splash/host.jpg';

const renderForm = (extra: Partial<StudioSplashFormProps> = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const view = render(<StudioSplashForm initialValues={NONE} saving={false} error={null} onSubmit={onSubmit} {...extra} />);
  return { onSubmit, ...view };
};

describe('studio splash schema', () => {
  const schema = makeStudioSplashSchema((key) => key);

  it('takes blank or https addresses, trimmed, and an image or a video', () => {
    expect(schema.parse({ ...NONE, splash_url: ` ${ART} ` }).splash_url).toBe(ART);
    expect(schema.safeParse(NONE).success).toBe(true);
    expect(schema.safeParse({ ...NONE, splash_type: 'GIF' }).success).toBe(false);
    const refused = schema.safeParse({ ...NONE, splash_fold_url: 'http://a.test/x.jpg' });
    expect(refused.error?.issues[0]).toMatchObject({ path: ['splash_fold_url'], message: 'admin.branding.studioSplashHttps' });
  });

  it('drops the server’s app from the values it sends back', () => {
    expect(toStudioSplashValues({ ...NONE, app: 'HOST' } as StudioSplashValues)).toEqual(NONE);
  });
});

describe('StudioSplashForm', () => {
  it('has nothing to save until something changes, then sends all four fields', async () => {
    const { onSubmit } = renderForm();
    expect(screen.getByTestId('save-studio-splash')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Splash image'), { target: { value: ART } });
    fireEvent.click(screen.getByTestId('save-studio-splash'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ...NONE, splash_url: ART }));
  });

  it('switches either splash to a video', async () => {
    const { onSubmit } = renderForm();
    const [phoneVideo, foldVideo] = screen.getAllByRole('button', { name: 'Video' });
    fireEvent.click(phoneVideo);
    fireEvent.click(foldVideo);
    expect(screen.getByLabelText('Splash video')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Fold splash video'), { target: { value: 'https://cdn.duncit.com/fold.mp4' } });
    fireEvent.click(screen.getByTestId('save-studio-splash'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        splash_url: '',
        splash_type: 'VIDEO',
        splash_fold_url: 'https://cdn.duncit.com/fold.mp4',
        splash_fold_type: 'VIDEO',
      }),
    );
  });

  it('refuses an address that is not https, beside the field, saving nothing', async () => {
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText('Fold splash image'), { target: { value: 'http://a.test/x.jpg' } });
    fireEvent.click(screen.getByTestId('save-studio-splash'));
    expect(await screen.findByText('Use an https:// address')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the server’s refusal and says when it is saving', () => {
    renderForm({ saving: true, error: 'A splash is an IMAGE or a VIDEO' });
    expect(screen.getByRole('alert')).toHaveTextContent('A splash is an IMAGE or a VIDEO');
    expect(screen.getByTestId('save-studio-splash')).toBeDisabled();
    expect(screen.getByTestId('save-studio-splash')).toHaveTextContent('Saving');
  });
});
