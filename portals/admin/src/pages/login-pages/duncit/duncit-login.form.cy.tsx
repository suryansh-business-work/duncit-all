import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DuncitLoginForm from './duncit-login.form';
import { duncitLoginSchema, toDuncitLoginValues } from './duncit-login.schema';
import type { DuncitLoginValues } from './duncit-login.types';

/** The real picker opens the media library dialog; here it is a plain box holding the URL. */
vi.mock('../../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange }: Readonly<{ label: string; value: string; onChange: (url: string) => void }>) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const OFF: DuncitLoginValues = toDuncitLoginValues(null);
const VIDEO = 'https://cdn.duncit.com/login/bg.mp4';

const renderForm = (initial: DuncitLoginValues = OFF, extra: Partial<Parameters<typeof DuncitLoginForm>[0]> = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const view = render(<DuncitLoginForm hint="With both off, the app keeps its own." initialValues={initial} saving={false} error={null} onSubmit={onSubmit} {...extra} />);
  return { onSubmit, ...view };
};

describe('toDuncitLoginValues / duncitLoginSchema', () => {
  it('reads a missing branding or missing fields as off and blank', () => {
    expect(OFF).toEqual({
      login_background_image_enabled: false,
      login_background_image_url: '',
      login_background_video_enabled: false,
      login_background_video_url: '',
    });
    expect(toDuncitLoginValues({ login_background_video_enabled: true, login_background_video_url: VIDEO })).toMatchObject({
      login_background_image_enabled: false,
      login_background_video_enabled: true,
      login_background_video_url: VIDEO,
    });
  });

  it('trims the addresses and needs every switch to be a boolean', () => {
    expect(duncitLoginSchema.parse({ ...OFF, login_background_image_url: '  https://a.test/x.jpg ' }).login_background_image_url).toBe('https://a.test/x.jpg');
    expect(duncitLoginSchema.safeParse({ ...OFF, login_background_image_enabled: 'yes' }).success).toBe(false);
  });
});

describe('DuncitLoginForm', () => {
  it('keeps the pickers hidden while both switches are off, and has nothing to save', () => {
    renderForm();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Background image' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Background video' })).not.toBeChecked();
    expect(screen.getByTestId('save-duncit-login')).toBeDisabled();
  });

  it('turns the image backdrop on and saves the picked image', async () => {
    const { onSubmit } = renderForm();
    fireEvent.click(screen.getByRole('switch', { name: 'Background image' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Background image' }), { target: { value: 'https://cdn.duncit.com/login/bg.jpg' } });
    fireEvent.click(screen.getByTestId('save-duncit-login'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ ...OFF, login_background_image_enabled: true, login_background_image_url: 'https://cdn.duncit.com/login/bg.jpg' }),
    );
  });

  it('previews the video only once one is picked, with controls to pause it', () => {
    const { container } = renderForm();
    fireEvent.click(screen.getByRole('switch', { name: 'Background video' }));
    expect(container.querySelector('video')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Background video' }), { target: { value: VIDEO } });
    const video = container.querySelector('video');
    expect(video).toHaveAttribute('src', VIDEO);
    expect(video).toHaveAttribute('controls');
  });

  it('keeps a stored asset when its switch goes off, so turning it back on needs no new pick', async () => {
    const { onSubmit } = renderForm({ ...OFF, login_background_video_enabled: true, login_background_video_url: VIDEO });
    fireEvent.click(screen.getByRole('switch', { name: 'Background video' }));
    expect(screen.queryByRole('textbox', { name: 'Background video' })).toBeNull();
    fireEvent.click(screen.getByTestId('save-duncit-login'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ...OFF, login_background_video_url: VIDEO }));
  });

  it('shows the server refusal and the saving state', () => {
    renderForm(OFF, { saving: true, error: 'Only Tech can change this.' });
    expect(screen.getByText('Only Tech can change this.')).toBeInTheDocument();
    expect(screen.getByTestId('save-duncit-login')).toHaveTextContent('Saving…');
  });
});
