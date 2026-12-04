import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BannerKitForm, toBannerKitValues, type BannerKitValues } from '.';
import type { BannerKitData } from '../queries';

vi.mock('@duncit/media-picker', () => ({
  SingleImageUploadField: ({ value, onChange, folder, uploadTestId }: { value: string; onChange: (url: string) => void; folder: string; uploadTestId: string }) => (
    <button type="button" data-testid={uploadTestId} data-folder={folder} data-value={value} onClick={() => onChange('https://cdn/logo.png')}>
      logo
    </button>
  ),
}));

type PickerProps = Readonly<{ onClose: () => void; onPicked: (url: string) => void; onPickedMany: (urls: string[]) => void; max: number; folder: string }>;
const pickerProps = vi.fn();
vi.mock('../../../components/MediaPickerDialog', () => ({
  default: (props: PickerProps) => {
    pickerProps(props);
    return (
      <div data-testid="media-picker">
        <button type="button" onClick={() => props.onPicked('https://cdn/one.jpg')}>pick-one</button>
        <button type="button" onClick={() => props.onPickedMany(['https://cdn/a.jpg', 'https://cdn/b.jpg', 'https://cdn/c.jpg'])}>pick-many</button>
        <button type="button" onClick={props.onClose}>close</button>
      </div>
    );
  },
}));

const KIT: BannerKitData = {
  logo_url: '',
  instagram_handle: 'duncit.events',
  collab_opt_in: false,
  photos: [
    { url: 'https://cdn/p1.jpg', caption: 'Front' },
    { url: 'https://cdn/p2.jpg', caption: '' },
  ],
  event_photos: [],
  tagline: 'Come as you are',
  bio: '',
  brand_color: '#1a2b3c',
  suggested_photos: ['https://cdn/s1.jpg', 'https://cdn/s2.jpg'],
};

function renderForm(overrides: Partial<{ entity: 'VENUE' | 'HOST'; kit: BannerKitData; onSave: (values: BannerKitValues) => Promise<void> }> = {}) {
  const onSave = overrides.onSave ?? vi.fn().mockResolvedValue(undefined);
  const utils = render(<BannerKitForm entity={overrides.entity ?? 'VENUE'} name="Blue Tokai" kit={overrides.kit ?? KIT} onSave={onSave} />);
  return { ...utils, onSave };
}

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByTestId('banner-kit-save'));
  });
}

afterEach(() => vi.clearAllMocks());

describe('BannerKitForm', () => {
  it('saves the kit as edited, trimmed by the schema, and says so', async () => {
    const { onSave } = renderForm();
    fireEvent.change(screen.getByTestId('banner-kit-tagline'), { target: { value: '  New line  ' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Allow collab posts' }));
    fireEvent.click(screen.getByTestId('banner-kit-logo-upload'));
    await save();
    expect(onSave).toHaveBeenCalledWith({
      ...toBannerKitValues(KIT),
      tagline: 'New line',
      collab_opt_in: true,
      logo_url: 'https://cdn/logo.png',
    });
    expect(await screen.findByTestId('banner-kit-saved')).toHaveTextContent('Banner kit saved');
    expect(screen.getByTestId('banner-kit-save')).toHaveTextContent('Save');
  });

  it('words a refused save in the server’s words', async () => {
    renderForm({ onSave: vi.fn().mockRejectedValue(new Error('Venue not found')) });
    await save();
    expect(await screen.findByTestId('banner-kit-error')).toHaveTextContent('Venue not found');
    expect(screen.queryByTestId('banner-kit-saved')).not.toBeInTheDocument();
  });

  it('shows Saving… while the save is in flight', async () => {
    let finish: () => void = () => undefined;
    renderForm({ onSave: () => new Promise<void>((resolve) => (finish = resolve)) });
    await save();
    expect(screen.getByTestId('banner-kit-save')).toHaveTextContent(/saving/i);
    await act(async () => finish());
    expect(screen.getByTestId('banner-kit-save')).toHaveTextContent('Save');
  });

  it('does not save a bad handle or colour and says why', async () => {
    const { onSave } = renderForm();
    fireEvent.change(screen.getByTestId('banner-kit-instagram'), { target: { value: 'bad handle!' } });
    fireEvent.change(screen.getByTestId('banner-kit-color'), { target: { value: '#12' } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter the Instagram handle, for example duncit.events')).toBeInTheDocument();
    expect(screen.getByText('The brand colour must look like #1a2b3c')).toBeInTheDocument();
  });

  it('clears the colour, and the Clear button then waits', async () => {
    renderForm();
    const clear = screen.getByTestId('banner-kit-clear-color');
    await act(async () => {
      fireEvent.click(clear);
    });
    expect(screen.getByTestId('banner-kit-color')).toHaveValue('');
    expect(clear).toBeDisabled();
    expect(screen.getByTestId('banner-kit-preview-slide')).toHaveAttribute('data-fill', 'primary.main');
  });

  it('draws the preview from what is typed', () => {
    renderForm();
    const slide = screen.getByTestId('banner-kit-preview-slide');
    expect(slide).toHaveAttribute('data-fill', '#1a2b3c');
    expect(within(slide).getByText('The venue')).toBeInTheDocument();
    expect(within(slide).getByText('Blue Tokai')).toBeInTheDocument();
    expect(screen.getByTestId('banner-kit-preview-photo')).toHaveAttribute('data-photo', 'https://cdn/p1.jpg');
    expect(screen.queryByTestId('banner-kit-preview-logo')).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('banner-kit-instagram'), { target: { value: '@Duncit.Events' } });
    expect(screen.getByTestId('banner-kit-preview-handle')).toHaveTextContent('@duncit.events');
    fireEvent.click(screen.getByTestId('banner-kit-logo-upload'));
    expect(screen.getByTestId('banner-kit-preview-logo')).toHaveClass('MuiAvatar-rounded');
  });

  it('shows no text panel when there is neither tagline nor handle', () => {
    renderForm({ kit: { ...KIT, tagline: '', instagram_handle: '', photos: [] } });
    expect(screen.queryByTestId('banner-kit-preview-handle')).not.toBeInTheDocument();
    expect(screen.getByTestId('banner-kit-preview-photo')).toHaveAttribute('data-photo', '');
    expect(screen.getByTestId('banner-kit-photos-empty')).toHaveTextContent('No photos yet.');
  });

  it('moves and removes photos, and saves the new order', async () => {
    const { onSave } = renderForm();
    expect(screen.getByTestId('banner-kit-photos-up-0')).toBeDisabled();
    expect(screen.getByTestId('banner-kit-photos-down-1')).toBeDisabled();
    fireEvent.click(screen.getByTestId('banner-kit-photos-down-0'));
    expect(screen.getByTestId('banner-kit-preview-photo')).toHaveAttribute('data-photo', 'https://cdn/p2.jpg');
    fireEvent.click(screen.getByTestId('banner-kit-photos-up-1'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('1 of 12');
    await save();
    expect(onSave.mock.calls[0][0].photos).toEqual([{ url: 'https://cdn/p1.jpg', caption: 'Front' }]);
  });

  it('fills the list from the suggested photos', () => {
    renderForm();
    fireEvent.click(screen.getByTestId('banner-kit-photos-suggested'));
    expect(screen.getAllByRole('img', { name: /Photo \d/ }).map((img) => img.getAttribute('src'))).toEqual(['https://cdn/s1.jpg', 'https://cdn/s2.jpg']);
  });

  it('adds picked photos up to the room left, filed in the venue folder', () => {
    renderForm();
    fireEvent.click(screen.getByTestId('banner-kit-photos-add'));
    expect(pickerProps).toHaveBeenLastCalledWith(expect.objectContaining({ max: 10, folder: '/venues' }));
    fireEvent.click(screen.getByText('pick-many'));
    expect(screen.queryByTestId('media-picker')).not.toBeInTheDocument();
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('5 of 12');
    fireEvent.click(screen.getByTestId('banner-kit-photos-add'));
    fireEvent.click(screen.getByText('pick-one'));
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('6 of 12');
    fireEvent.click(screen.getByTestId('banner-kit-photos-add'));
    fireEvent.click(screen.getByText('close'));
    expect(screen.queryByTestId('media-picker')).not.toBeInTheDocument();
  });

  it('never adds past the limit, and stops offering Add when full', () => {
    const photos = Array.from({ length: 11 }, (_, i) => ({ url: `https://cdn/f${i}.jpg`, caption: '' }));
    renderForm({ kit: { ...KIT, photos } });
    fireEvent.click(screen.getByTestId('banner-kit-photos-add'));
    fireEvent.click(screen.getByText('pick-many'));
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('12 of 12');
    expect(screen.getByTestId('banner-kit-photos-add')).toBeDisabled();
  });

  it('gives a host portraits plus past-event photos, filed in the host folder', async () => {
    const { onSave } = renderForm({ entity: 'HOST', kit: { ...KIT, suggested_photos: [] } });
    expect(screen.getByRole('region', { name: 'Your photos' })).toBeInTheDocument();
    expect(screen.getByText('Meet your host')).toBeInTheDocument();
    expect(screen.getByTestId('banner-kit-logo-upload')).toHaveAttribute('data-folder', '/hosts/photo');
    expect(screen.queryByTestId('banner-kit-photos-suggested')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('banner-kit-logo-upload'));
    expect(screen.getByTestId('banner-kit-preview-logo')).toHaveClass('MuiAvatar-circular');
    fireEvent.click(screen.getByTestId('banner-kit-event_photos-add'));
    fireEvent.click(screen.getByText('pick-one'));
    await save();
    expect(onSave.mock.calls[0][0]).toMatchObject({ logo_url: 'https://cdn/logo.png', event_photos: [{ url: 'https://cdn/one.jpg', caption: '' }] });
  });

  it('shows the stored kit again when it changes', async () => {
    const { rerender, onSave } = renderForm();
    rerender(<BannerKitForm entity="VENUE" name="Blue Tokai" kit={{ ...KIT, tagline: 'Stored now' }} onSave={onSave} />);
    await waitFor(() => expect(screen.getByTestId('banner-kit-tagline')).toHaveValue('Stored now'));
  });
});
