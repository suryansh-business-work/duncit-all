import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import StudioLoginForm from './studio-login.form';

/** The real picker opens the media library dialog; here it is a plain box holding the URL. */
vi.mock('../../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange, helperText }: Readonly<{ label: string; value: string; onChange: (url: string) => void; helperText?: string }>) => (
    <span>
      <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{helperText}</span>
    </span>
  ),
}));

const slides = (...urls: string[]) => ({ slides: urls.map((url) => ({ url })) });
const A = 'https://images.pexels.com/a.jpg';
const B = 'https://images.pexels.com/b.jpg';

const renderForm = (initial = slides(), extra: Partial<Parameters<typeof StudioLoginForm>[0]> = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <StudioLoginForm
      intro="Pictures across the top of the Venue Studio sign-in screen."
      emptyText="No pictures set: the app shows the pictures it ships with."
      initialValues={initial}
      saving={false}
      error={null}
      onSubmit={onSubmit}
      {...extra}
    />,
  );
  return onSubmit;
};

const save = () => fireEvent.click(screen.getByTestId('save-studio-login'));

describe('StudioLoginForm', () => {
  it('says what the pictures are for and what shows while none are set', () => {
    renderForm();
    expect(screen.getByText(/top of the Venue Studio sign-in screen/)).toBeInTheDocument();
    expect(screen.getByText('No pictures set: the app shows the pictures it ships with.')).toBeInTheDocument();
    // Nothing changed yet, so there is nothing to save.
    expect(screen.getByTestId('save-studio-login')).toBeDisabled();
  });

  it('adds a picture and saves the list in order', async () => {
    const onSubmit = renderForm(slides(A));
    fireEvent.click(screen.getByRole('button', { name: 'Add picture' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Picture 2' }), { target: { value: B } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(slides(A, B)));
  });

  it('refuses an empty row and a non-https address, and saves nothing', async () => {
    const onSubmit = renderForm(slides(A));
    fireEvent.click(screen.getByRole('button', { name: 'Add picture' }));
    save();
    expect(await screen.findByText('Pick a picture or remove this row.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Picture 2' }), { target: { value: 'http://insecure.test/b.jpg' } });
    save();
    expect(await screen.findByText('Use an https:// picture address.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('moves pictures up and down, with the ends disabled', async () => {
    const onSubmit = renderForm(slides(A, B));
    expect(screen.getByRole('button', { name: 'Move picture 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move picture 2 down' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 2 up' }));
    expect(screen.getByRole('textbox', { name: 'Picture 1' })).toHaveValue(B);
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 down' }));
    expect(screen.getByRole('textbox', { name: 'Picture 1' })).toHaveValue(A);
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 down' }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(slides(B, A)));
  });

  it('removes a picture, and an empty list saves to go back to the shipped pictures', async () => {
    const onSubmit = renderForm(slides(A));
    fireEvent.click(screen.getByRole('button', { name: 'Remove picture 1' }));
    expect(screen.getByText('No pictures set: the app shows the pictures it ships with.')).toBeInTheDocument();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(slides()));
  });

  it('stops adding at eight pictures', () => {
    renderForm(slides(...Array.from({ length: 8 }, (_, i) => `https://images.pexels.com/${i}.jpg`)));
    expect(screen.getByRole('button', { name: 'Add picture' })).toBeDisabled();
  });

  it('refuses a stored list longer than eight when it is saved', async () => {
    const onSubmit = renderForm(slides(...Array.from({ length: 9 }, (_, i) => `https://images.pexels.com/${i}.jpg`)));
    expect(screen.getByRole('button', { name: 'Add picture' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 down' }));
    save();
    expect(await screen.findByText('A slider takes at most 8 pictures.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('holds a list to the limit and the test ids it is given', async () => {
    const onSubmit = renderForm(slides(A, B, A, B), { max: 3, testId: 'member-intro' });
    expect(screen.getByRole('button', { name: 'Add picture' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 down' }));
    fireEvent.click(screen.getByTestId('save-member-intro'));
    expect(await within(screen.getByTestId('member-intro-form')).findByText('A slider takes at most 3 pictures.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the server refusal and the saving state', () => {
    renderForm(slides(A), { saving: true, error: 'Only Tech can change this.' });
    const form = screen.getByTestId('studio-login-form');
    expect(within(form).getByText('Only Tech can change this.')).toBeInTheDocument();
    expect(screen.getByTestId('save-studio-login')).toHaveTextContent('Saving…');
    expect(screen.getByTestId('save-studio-login')).toBeDisabled();
  });
});
