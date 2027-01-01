import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BannerKitForm } from '../banner-kit-form';
import type { BannerKitData } from '../queries';

vi.mock('@duncit/media-picker', () => ({
  SingleImageUploadField: ({
    value,
    onChange,
    folder,
    uploadTestId,
  }: {
    value: string;
    onChange: (url: string) => void;
    folder: string;
    uploadTestId: string;
  }) => (
    <button
      type="button"
      data-testid={uploadTestId}
      data-folder={folder}
      data-value={value}
      onClick={() => onChange('https://cdn/logo.png')}
    >
      logo
    </button>
  ),
}));

type PickerProps = Readonly<{
  onClose: () => void;
  onPicked: (url: string) => void;
  onPickedMany: (urls: string[]) => void;
  max: number;
  folder: string;
}>;
const pickerProps = vi.fn();
vi.mock('../../../components/MediaPickerDialog', () => ({
  default: (props: PickerProps) => {
    pickerProps(props);
    return (
      <div data-testid="media-picker">
        <button type="button" onClick={() => props.onPicked('https://cdn/one.jpg')}>
          pick-one
        </button>
        <button
          type="button"
          onClick={() =>
            props.onPickedMany(['https://cdn/a.jpg', 'https://cdn/b.jpg', 'https://cdn/c.jpg'])
          }
        >
          pick-many
        </button>
        <button type="button" onClick={props.onClose}>
          close
        </button>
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

afterEach(() => vi.clearAllMocks());

const header = (id: string) => {
  const button = document.getElementById(`${id}-header`);
  if (!button) throw new Error(`no fold ${id}`);
  return button;
};

describe('Banner Kit folds', () => {
  it('keeps both folds closed, with the tagline and colour as the summary', () => {
    render(<BannerKitForm entity="VENUE" name="Blue Tokai" kit={KIT} onSave={vi.fn()} />);
    expect(header('banner-kit-words')).toHaveTextContent('Tagline, Bio, Brand colour');
    expect(header('banner-kit-words')).toHaveTextContent('Come as you are · #1a2b3c');
    expect(header('banner-kit-words')).toHaveAttribute('aria-expanded', 'false');
    expect(header('banner-kit-preview-fold')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens and closes each fold from its heading', () => {
    render(<BannerKitForm entity="HOST" name="Asha" kit={KIT} onSave={vi.fn()} />);
    for (const id of ['banner-kit-words', 'banner-kit-preview-fold']) {
      fireEvent.click(header(id));
      expect(header(id)).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(header(id));
      expect(header(id)).toHaveAttribute('aria-expanded', 'false');
    }
  });

  it('leaves the summary out when there is no tagline or colour', () => {
    render(
      <BannerKitForm
        entity="VENUE"
        name="Blue Tokai"
        kit={{ ...KIT, tagline: '', brand_color: '' }}
        onSave={vi.fn()}
      />,
    );
    expect(header('banner-kit-words')).not.toHaveTextContent('·');
  });

  it('opens the folded words when a stored value fails the check', async () => {
    const onSave = vi.fn();
    render(
      <BannerKitForm
        entity="VENUE"
        name="Blue Tokai"
        kit={{ ...KIT, tagline: 'x'.repeat(81) }}
        onSave={onSave}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId('banner-kit-save'));
    });
    expect(header('banner-kit-words')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('The tagline can be at most 80 characters')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
