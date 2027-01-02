import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import {
  BannerKitForm,
  photosForUrls,
  previewBackground,
  toBannerKitValues,
  type BannerKitData,
} from '@/forms/banner-kit';
import { renderWithProviders } from '@/utils/test-utils';

// The app's upload field (picker, crop, ImageKit) is its own unit; here it is a
// button that appends one uploaded URL, and a line that shows what it holds.
jest.mock('@/components/create-pod/MediaUploadField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    MediaUploadField: ({
      label,
      folder,
      maxImages,
      value,
      onChange,
    }: {
      label: string;
      folder: string;
      maxImages: number;
      value: string;
      onChange: (text: string) => void;
    }) => (
      <>
        <Pressable testID={`upload-${label}-clear`} onPress={() => onChange('')} />
        <Pressable
          testID={`upload-${label}`}
          onPress={() =>
            onChange(
              value ? `${value}\nhttps://img/new-${label}.jpg` : `https://img/new-${label}.jpg`,
            )
          }
        >
          <Text testID={`upload-${label}-value`}>{`${folder}|${maxImages}|${value}`}</Text>
        </Pressable>
      </>
    ),
  };
});

const kit = (over: Partial<BannerKitData> = {}): BannerKitData => ({
  logo_url: '',
  instagram_handle: 'duncit.events',
  collab_opt_in: false,
  photos: [
    { url: 'https://img/a.jpg', caption: 'Room' },
    { url: 'https://img/b.jpg', caption: 'View' },
  ],
  event_photos: [],
  tagline: 'Come along',
  bio: '',
  brand_color: '',
  suggested_photos: [],
  ...over,
});

const renderForm = (
  entity: 'VENUE' | 'HOST',
  data = kit(),
  onSave = jest.fn().mockResolvedValue(undefined),
) => {
  renderWithProviders(<BannerKitForm entity={entity} name="The Loft" kit={data} onSave={onSave} />);
  return onSave;
};

/** The preview slide is decoration (aria-hidden), so queries must opt in to see it. */
const HIDDEN = { includeHiddenElements: true };

const save = () => fireEvent.press(screen.getByTestId('banner-kit-save'));
const openWords = () => fireEvent.press(screen.getByTestId('banner-kit-words-header'));
const openPreview = () => fireEvent.press(screen.getByTestId('banner-kit-preview-fold-header'));

describe('banner-kit types', () => {
  it('copies the kit into form values without what the API only suggests', () => {
    const values = toBannerKitValues(kit({ suggested_photos: ['https://img/s.jpg'] }));
    expect(values).not.toHaveProperty('suggested_photos');
    expect(values.photos).toEqual([
      { url: 'https://img/a.jpg', caption: 'Room' },
      { url: 'https://img/b.jpg', caption: 'View' },
    ]);
  });

  it('keeps each caption with its URL when the upload field reorders or adds URLs', () => {
    const current = [
      { url: 'a', caption: 'A' },
      { url: 'b', caption: 'B' },
    ];
    expect(photosForUrls(current, ['b', 'c'])).toEqual([
      { url: 'b', caption: 'B' },
      { url: 'c', caption: '' },
    ]);
  });
});

describe('BannerKitForm', () => {
  it('keeps room under the form for the floating save bar', () => {
    renderForm('HOST');
    fireEvent(screen.getByTestId('banner-kit-footer'), 'layout', {
      nativeEvent: { layout: { height: 84 } },
    });
    expect(screen.getByTestId('banner-kit-bar-room')).toHaveStyle({ height: 84 });
  });

  it('saves the edited kit, trimmed by the shared schema, and says it was saved', async () => {
    const onSave = renderForm('VENUE');
    openWords();
    fireEvent.changeText(screen.getByTestId('field-tagline'), '  Rooftop nights  ');
    fireEvent(screen.getByTestId('banner-kit-collab-switch'), 'onValueChange', true);
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({
      tagline: 'Rooftop nights',
      collab_opt_in: true,
      instagram_handle: 'duncit.events',
      photos: [
        { url: 'https://img/a.jpg', caption: 'Room' },
        { url: 'https://img/b.jpg', caption: 'View' },
      ],
    });
    expect(await screen.findByTestId('banner-kit-saved')).toHaveTextContent('Banner kit saved');
  });

  it('shows the server refusal and does not claim the kit was saved', async () => {
    renderForm('VENUE', kit(), jest.fn().mockRejectedValue(new Error('Not your venue')));
    save();
    expect(await screen.findByTestId('banner-kit-error')).toHaveTextContent('Not your venue');
    expect(screen.queryByTestId('banner-kit-saved')).toBeNull();
  });

  it.each([
    ['instagram_handle', 'not a handle!', 'Enter the Instagram handle, for example duncit.events'],
    ['brand_color', '#abc', 'The brand colour must look like #1a2b3c'],
    ['tagline', 'x'.repeat(81), 'The tagline can be at most 80 characters'],
    ['bio', 'x'.repeat(401), 'The bio can be at most 400 characters'],
  ])('refuses an invalid %s with the shared message', async (field, value, message) => {
    const onSave = renderForm('VENUE');
    openWords();
    fireEvent.changeText(screen.getByTestId(`field-${field}`), value);
    save();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('refuses a caption over the limit on its row', async () => {
    const onSave = renderForm('VENUE');
    fireEvent.changeText(screen.getByTestId('field-photos.0.caption'), 'c'.repeat(121));
    save();
    expect(await screen.findByText('A caption can be at most 120 characters')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('clears the brand colour, and the Clear button is off once it is empty', async () => {
    const onSave = renderForm('VENUE', kit({ brand_color: '#1a2b3c' }));
    openWords();
    fireEvent.press(screen.getByTestId('banner-kit-clear-color'));
    expect(screen.getByTestId('field-brand_color').props.value).toBe('');
    save();
    await waitFor(() => expect(onSave.mock.calls[0][0].brand_color).toBe(''));
  });

  it('moves, removes and captions photos, in the order it saves them', async () => {
    const onSave = renderForm('VENUE');
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('2 of 12');
    fireEvent.press(screen.getByTestId('banner-kit-photos-down-0'));
    fireEvent.changeText(screen.getByTestId('field-photos.0.caption'), 'The view');
    fireEvent.press(screen.getByTestId('banner-kit-photos-remove-1'));
    expect(screen.getByTestId('banner-kit-photos-count')).toHaveTextContent('1 of 12');
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].photos).toEqual([
      { url: 'https://img/b.jpg', caption: 'The view' },
    ]);
  });

  it('adds an uploaded photo to the end with an empty caption', async () => {
    const onSave = renderForm('VENUE');
    fireEvent.press(screen.getByTestId('upload-Add photos'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].photos.at(-1)).toEqual({
      url: 'https://img/new-Add photos.jpg',
      caption: '',
    });
  });

  it('fills the list from the suggested photos, and offers it only when there are some', async () => {
    const onSave = renderForm(
      'VENUE',
      kit({ photos: [], suggested_photos: ['https://img/s1.jpg', 'https://img/s2.jpg'] }),
    );
    expect(screen.getByTestId('banner-kit-photos-empty')).toHaveTextContent('No photos yet.');
    fireEvent.press(screen.getByTestId('banner-kit-photos-suggested'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].photos).toEqual([
      { url: 'https://img/s1.jpg', caption: '' },
      { url: 'https://img/s2.jpg', caption: '' },
    ]);
  });

  it('uploads a logo into the venue folder and keeps only one', async () => {
    const onSave = renderForm('VENUE');
    expect(screen.getByTestId('upload-Logo-value')).toHaveTextContent('/venues|1|');
    fireEvent.press(screen.getByTestId('upload-Logo'));
    save();
    await waitFor(() => expect(onSave.mock.calls[0][0].logo_url).toBe('https://img/new-Logo.jpg'));
  });

  it('a venue edits its space photos only; a host edits portraits and past events in the host folder', () => {
    renderForm('VENUE');
    expect(screen.getByText('Venue photos')).toBeTruthy();
    expect(screen.queryByTestId('banner-kit-event_photos')).toBeNull();
    expect(screen.queryByTestId('banner-kit-photos-suggested')).toBeNull();
  });

  it('gives a host their own photos and past event photos, filed under the host folder', async () => {
    const onSave = renderForm('HOST');
    expect(screen.getByText('Your photos')).toBeTruthy();
    expect(screen.getByTestId('banner-kit-event_photos')).toBeTruthy();
    expect(screen.getByTestId('upload-Logo-value')).toHaveTextContent('/hosts/photo|1|');
    openPreview();
    expect(screen.getByText('Meet your host', HIDDEN)).toBeTruthy();
    const eventPhotos = within(screen.getByTestId('banner-kit-event_photos'));
    fireEvent.press(eventPhotos.getByTestId('upload-Add photos'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].event_photos).toEqual([
      { url: 'https://img/new-Add photos.jpg', caption: '' },
    ]);
  });

  it('draws the kit on the preview slide: logo, first photo, tagline and @handle', () => {
    renderForm('VENUE', kit({ brand_color: '#1a2b3c', logo_url: 'https://img/logo.png' }));
    openPreview();
    expect(screen.getByText('The venue', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('banner-kit-preview-logo', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('banner-kit-preview-photo', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('banner-kit-preview-handle', HIDDEN)).toHaveTextContent(
      '@duncit.events',
    );
    // A pasted profile link is shown as the handle it stands for.
    fireEvent.changeText(
      screen.getByTestId('field-instagram_handle'),
      'https://instagram.com/Loft.Club/',
    );
    expect(screen.getByTestId('banner-kit-preview-handle', HIDDEN)).toHaveTextContent('@loft.club');
  });

  it('leaves the preview without a logo, a photo, a tagline or a handle when the kit has none', () => {
    renderForm('VENUE', kit({ photos: [], tagline: '', instagram_handle: '' }));
    openPreview();
    expect(screen.getByTestId('banner-kit-preview-slide', HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId('banner-kit-preview-photo', HIDDEN)).toBeNull();
    expect(screen.queryByTestId('banner-kit-preview-handle', HIDDEN)).toBeNull();
    expect(screen.queryByTestId('banner-kit-preview-logo', HIDDEN)).toBeNull();
  });

  it('removes the logo when the upload field is emptied', async () => {
    const onSave = renderForm('VENUE', kit({ logo_url: 'https://img/logo.png' }));
    fireEvent.press(screen.getByTestId('upload-Logo-clear'));
    save();
    await waitFor(() => expect(onSave.mock.calls[0][0].logo_url).toBe(''));
  });

  it('moves a photo up, and the first cannot move up nor the last down', async () => {
    const onSave = renderForm('VENUE');
    expect(screen.getByTestId('banner-kit-photos-up-0')).toHaveProp('aria-disabled', true);
    expect(screen.getByTestId('banner-kit-photos-down-1')).toHaveProp('aria-disabled', true);
    fireEvent.press(screen.getByTestId('banner-kit-photos-up-1'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].photos.map((photo: { url: string }) => photo.url)).toEqual([
      'https://img/b.jpg',
      'https://img/a.jpg',
    ]);
  });

  it('says Saving… and holds the button while the save is on its way', async () => {
    let finish: () => void = () => undefined;
    renderForm(
      'VENUE',
      kit(),
      jest.fn(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      ),
    );
    save();
    await waitFor(() =>
      expect(screen.getByTestId('banner-kit-save')).toHaveProp('aria-label', 'Saving…'),
    );
    expect(screen.getByTestId('banner-kit-save')).toHaveProp('aria-busy', true);
    finish();
    expect(await screen.findByTestId('banner-kit-saved')).toBeTruthy();
    expect(screen.getByTestId('banner-kit-save')).toHaveProp('aria-label', 'Save');
  });

  it('draws a host logo round and shows a handle without a tagline', () => {
    renderForm('HOST', kit({ logo_url: 'https://img/me.png', tagline: '' }));
    openPreview();
    expect(screen.getByTestId('banner-kit-preview-logo', HIDDEN)).toHaveStyle({ borderRadius: 20 });
    expect(screen.getByTestId('banner-kit-preview-handle', HIDDEN)).toBeTruthy();
  });

  it('shows a tagline without a handle', () => {
    renderForm('VENUE', kit({ instagram_handle: '' }));
    openPreview();
    const slide = within(screen.getByTestId('banner-kit-preview-slide', HIDDEN));
    expect(slide.getByText('Come along', HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId('banner-kit-preview-handle', HIDDEN)).toBeNull();
  });
});

describe('BannerKitForm folds', () => {
  it('keeps the words and the preview folded, with the tagline and colour as the summary', () => {
    renderForm('VENUE', kit({ brand_color: '#1a2b3c' }));
    expect(screen.getByText('Tagline, Bio, Brand colour')).toBeTruthy();
    expect(screen.getByText('Come along · #1a2b3c')).toBeTruthy();
    expect(screen.queryByTestId('field-tagline')).toBeNull();
    expect(screen.queryByTestId('banner-kit-preview-slide', HIDDEN)).toBeNull();
  });

  it('opens the folded words when a stored value fails the check', async () => {
    const onSave = renderForm('VENUE', kit({ tagline: 'x'.repeat(81) }));
    save();
    expect(await screen.findByText('The tagline can be at most 80 characters')).toBeTruthy();
    expect(screen.getByTestId('field-tagline')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('previewBackground', () => {
  it('fills the slide with a full brand colour, and the theme primary otherwise', () => {
    expect(previewBackground('#1a2b3c')).toBe('#1a2b3c');
    expect(previewBackground('#1a2')).toBe('$primary');
    expect(previewBackground('')).toBe('$primary');
  });
});
