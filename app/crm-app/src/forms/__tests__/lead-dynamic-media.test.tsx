import { useEffect } from 'react';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useForm } from 'react-hook-form';

import { useAiMonitoringStore } from '@/features/ai-monitoring/useAiMonitoring';
import { CONFIG_LISTS, type ConfigList } from '@/features/leads/editor/fields';
import { KIND_EDITORS } from '@/features/leads/editor/kinds';
import { leadDefaults, type LeadFormValues } from '@/features/leads/editor/values';
import type { LeadKind } from '@/features/leads/leadKinds';
import { FieldControl } from '@/forms/lead/fields/FieldControl';
import { CrmAppUploadCapsDocument } from '@/graphql/comms';
import { CrmAppLeadDynamicFieldsDocument } from '@/graphql/leadEditor';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { renderWithTheme } from '@/test-utils';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));

const request = gqlRequest as jest.Mock;
const upload = uploadFile as jest.Mock;
const library = launchImageLibraryAsync as jest.Mock;

const LISTS = {
  superCategories: [],
  config: Object.fromEntries(CONFIG_LISTS.map((list) => [list, [] as string[]])) as Record<
    ConfigList,
    string[]
  >,
};

let values: () => LeadFormValues = () => leadDefaults('VENUE_LEAD');

function Field({
  kind,
  name,
  initial,
}: Readonly<{ kind: LeadKind; name: string; initial: Record<string, unknown> }>) {
  const { control, setValue, getValues } = useForm<LeadFormValues>({
    defaultValues: { ...leadDefaults(kind), ...initial },
  });
  useEffect(() => {
    values = () => getValues();
  }, [getValues]);
  const field = KIND_EDITORS[kind].sections
    .flatMap((section) => section.fields)
    .find((item) => item.name === name);
  if (!field) return null;
  return (
    <FieldControl kind={kind} control={control} setValue={setValue} lists={LISTS} field={field} />
  );
}

const show = (kind: LeadKind, name: string, initial: Record<string, unknown> = {}) =>
  renderWithTheme(<Field kind={kind} name={name} initial={initial} />);

const def = (over: Record<string, unknown>) => ({
  id: String(over.name),
  label: String(over.name),
  kind: 'text',
  options: [],
  multi: false,
  placeholder: '',
  default_value: '',
  hint: '',
  required: false,
  ...over,
});

function serve(fields: unknown[], caps: unknown = { max_image_mb: 5, max_video_mb: 50 }) {
  request.mockImplementation(async (doc: unknown) => {
    if (doc === CrmAppLeadDynamicFieldsDocument) return { crmDynamicFields: fields };
    if (doc === CrmAppUploadCapsDocument && caps) return { uploadSettings: caps };
    throw new Error('offline');
  });
}

const stored = () => JSON.parse(String(values().dynamic_values_json)) as Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  // The AI notice is read once per app session; keep it out of these reads.
  useAiMonitoringStore.setState({ config: null, asked: true });
  library.mockResolvedValue({ canceled: true, assets: null });
  serve([]);
});

describe('custom fields', () => {
  it('reads the fields of the kind, and says when there are none', async () => {
    show('COMMUNITY_LEAD', 'dynamic_values_json');
    expect(await screen.findByTestId('lead-dynamic-empty')).toHaveTextContent(
      'No dynamic fields defined for Community leads yet. Open Settings → Dynamic Fields to add some.',
    );
    expect(request).toHaveBeenCalledWith(CrmAppLeadDynamicFieldsDocument, {
      entity: 'COMMUNITY_LEAD',
    });
  });

  it('takes text and long text, shows a default without storing it, and marks a required one', async () => {
    serve([
      def({ name: 'nick', label: 'Nickname', required: true, hint: 'What people call it' }),
      def({ name: 'story', label: 'Story', kind: 'textarea', default_value: 'None yet' }),
    ]);
    show('VENUE_LEAD', 'dynamic_values_json', { dynamic_values_json: '{"kept":"yes"}' });
    expect(await screen.findByText('Nickname *')).toBeOnTheScreen();
    expect(screen.getByText('What people call it')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-dynamic-story').props.value).toBe('None yet');
    expect(stored()).toEqual({ kept: 'yes' });

    fireEvent.changeText(screen.getByTestId('lead-dynamic-nick'), 'The Pit');
    fireEvent.changeText(screen.getByTestId('lead-dynamic-story'), 'Opened in 2019');
    // A value no field shows here stays on the lead.
    expect(stored()).toEqual({ kept: 'yes', nick: 'The Pit', story: 'Opened in 2019' });
  });

  it('takes a decimal number as it is typed, and an emptied one as none', async () => {
    serve([def({ name: 'rating', kind: 'number' })]);
    show('HOST_LEAD', 'dynamic_values_json', { dynamic_values_json: '{"rating":3}' });
    const box = await screen.findByTestId('lead-dynamic-rating');
    expect(box.props.value).toBe('3');
    fireEvent.changeText(box, '4.');
    // The dot is kept while the rest is typed.
    expect(screen.getByTestId('lead-dynamic-rating').props.value).toBe('4.');
    fireEvent.changeText(box, '4.5');
    expect(stored()).toEqual({ rating: 4.5 });
    fireEvent.changeText(box, '');
    expect(stored()).toEqual({ rating: null });
  });

  it('ticks a yes/no, picks one of a list or none, and several of another', async () => {
    const options = [
      { value: 'sm', label: 'Small' },
      { value: 'lg', label: 'Large' },
    ];
    serve([
      def({ name: 'parking', label: 'Parking', kind: 'boolean' }),
      def({ name: 'size', label: 'Size', kind: 'select', options, default_value: 'sm' }),
      def({ name: 'sizes', label: 'Sizes', kind: 'select', multi: true, options, required: true }),
    ]);
    show('ECOMM_LEAD', 'dynamic_values_json');
    fireEvent.press(await screen.findByTestId('lead-dynamic-parking'));
    expect(screen.getByTestId('lead-dynamic-parking')).toBeChecked();
    // The default shows until something is picked.
    expect(screen.getByLabelText('Size: Small')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-dynamic-size'));
    fireEvent.press(screen.getByTestId('lead-dynamic-size-lg'));
    expect(screen.getByText('Sizes *')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-dynamic-sizes-option-sm'));
    fireEvent.press(screen.getByTestId('lead-dynamic-sizes-option-lg'));
    expect(stored()).toEqual({ parking: true, size: 'lg', sizes: ['sm', 'lg'] });

    fireEvent.press(screen.getByTestId('lead-dynamic-size'));
    fireEvent.press(screen.getByTestId('lead-dynamic-size-none'));
    fireEvent.press(screen.getByTestId('lead-dynamic-sizes-picked-sm'));
    expect(stored()).toEqual({ parking: true, size: null, sizes: ['lg'] });
  });

  it('keeps a date as its day, and clears it', async () => {
    serve([def({ name: 'since', label: 'Since', kind: 'date', hint: 'First event' })]);
    show('CREATOR_LEAD', 'dynamic_values_json');
    (DateTimePickerAndroid.open as jest.Mock).mockImplementationOnce(({ onChange }) =>
      onChange({ type: 'set' }, new Date(2026, 4, 9)),
    );
    fireEvent.press(await screen.findByTestId('lead-dynamic-since'));
    await waitFor(() => expect(stored()).toEqual({ since: '2026-05-09' }));
    expect(screen.getByText('First event')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-dynamic-since-clear'));
    expect(stored()).toEqual({ since: null });
  });

  it('says the fields could not be read, keeps the stored values, and reads them again', async () => {
    request.mockRejectedValue(new Error('offline'));
    show('VENUE_LEAD', 'dynamic_values_json', { dynamic_values_json: '{"a":1}' });
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    expect(stored()).toEqual({ a: 1 });
    serve([def({ name: 'a', kind: 'number' })]);
    fireEvent.press(screen.getByTestId('lead-dynamic-failed-retry'));
    expect(await screen.findByTestId('lead-dynamic-a')).toBeOnTheScreen();
  });

  it('opens on values that are not a map as if there were none', async () => {
    serve([def({ name: 'nick' })]);
    show('VENUE_LEAD', 'dynamic_values_json', { dynamic_values_json: 'not json' });
    fireEvent.changeText(await screen.findByTestId('lead-dynamic-nick'), 'X');
    expect(stored()).toEqual({ nick: 'X' });
  });
});

const asset = (over: Record<string, unknown> = {}) => ({
  uri: 'file:///p/one.jpg',
  fileName: 'one.jpg',
  mimeType: 'image/jpeg',
  fileSize: 1024,
  width: 10,
  height: 10,
  ...over,
});
const picks = (...assets: unknown[]) => library.mockResolvedValueOnce({ canceled: false, assets });

describe('logo and profile photo', () => {
  it('uploads the picked picture to the portal’s folder, replaces and removes it', async () => {
    show('VENUE_LEAD', 'logo_url');
    expect(screen.getByTestId('ai-monitoring-chip')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-logo_url-preview')).toBeNull();
    picks(asset());
    upload.mockResolvedValueOnce('https://ik/logo.jpg');
    fireEvent.press(screen.getByTestId('lead-logo_url-upload'));
    expect(await screen.findByTestId('lead-logo_url-preview')).toBeOnTheScreen();
    expect(upload).toHaveBeenCalledWith(
      { uri: 'file:///p/one.jpg', name: 'one.jpg', type: 'image/jpeg' },
      'crm/venue-logos',
      { surface: 'PORTALS' },
    );
    expect(values().logo_url).toBe('https://ik/logo.jpg');
    expect(screen.getByText('Replace image')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-logo_url-remove'));
    expect(values().logo_url).toBe('');
  });

  it('refuses a picture over the admin’s cap, and changes nothing when the person backs out', async () => {
    show('HOST_LEAD', 'profile_photo_url', { profile_photo_url: 'https://ik/old.jpg' });
    picks(asset({ fileSize: 6 * 1024 * 1024 }));
    fireEvent.press(screen.getByTestId('lead-profile_photo_url-upload'));
    expect(await screen.findByTestId('lead-profile_photo_url-error')).toHaveTextContent(/5/);
    expect(upload).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('lead-profile_photo_url-upload'));
    await waitFor(() => expect(screen.queryByTestId('lead-profile_photo_url-error')).toBeNull());
    expect(values().profile_photo_url).toBe('https://ik/old.jpg');
  });

  it('lets the server judge the size when the rules could not be read', async () => {
    serve([], null);
    show('CREATOR_LEAD', 'profile_photo_url');
    picks(asset({ fileSize: 600 * 1024 * 1024, mimeType: undefined }));
    upload.mockResolvedValueOnce('https://ik/me.jpg');
    fireEvent.press(screen.getByTestId('lead-profile_photo_url-upload'));
    await waitFor(() => expect(values().profile_photo_url).toBe('https://ik/me.jpg'));
    expect(upload.mock.calls[0][0].type).toBe('image/png');
    expect(upload.mock.calls[0][1]).toBe('crm/creator-photos');
  });

  it('says the photo library could not be opened', async () => {
    show('ECOMM_LEAD', 'profile_photo_url');
    library.mockRejectedValueOnce(new Error('No access to photos'));
    fireEvent.press(screen.getByTestId('lead-profile_photo_url-upload'));
    expect(await screen.findByText('No access to photos')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-profile_photo_url-upload')).toBeEnabled();
  });
});

describe('venue photos and videos', () => {
  it('adds the uploaded photos after the saved ones, naming the files that did not make it', async () => {
    show('VENUE_LEAD', 'photos', { photos: ['https://ik/1.jpg'] });
    picks(
      asset(),
      asset({ uri: 'file:///p/big.jpg', fileName: 'big.jpg', fileSize: 9 * 1024 * 1024 }),
      asset({ uri: 'file:///p/bad.jpg', fileName: 'bad.jpg' }),
    );
    upload
      .mockResolvedValueOnce('https://ik/2.jpg')
      .mockRejectedValueOnce(new Error('Upload failed (HTTP 500)'));
    fireEvent.press(screen.getByTestId('lead-photos-upload'));
    await waitFor(() => expect(values().photos).toEqual(['https://ik/1.jpg', 'https://ik/2.jpg']));
    const error = screen.getByTestId('lead-photos-error');
    expect(error).toHaveTextContent(/big\.jpg exceeds the 5 MB limit and was skipped\./);
    expect(error).toHaveTextContent(/bad\.jpg: Upload failed \(HTTP 500\)/);
    expect(library).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], allowsMultipleSelection: true }),
    );

    const first = within(screen.getByTestId('lead-photos-0'));
    fireEvent.press(first.getByLabelText('Remove Venue Photos 1'));
    expect(values().photos).toEqual(['https://ik/2.jpg']);
  });

  it('picks only videos for the videos, under the video cap and folder', async () => {
    show('VENUE_LEAD', 'videos');
    expect(screen.getByText('Add videos')).toBeOnTheScreen();
    picks(asset({ fileName: 'tour.mp4', mimeType: '', fileSize: 20 * 1024 * 1024 }));
    upload.mockResolvedValueOnce('https://ik/tour.mp4');
    fireEvent.press(screen.getByTestId('lead-videos-upload'));
    await waitFor(() => expect(values().videos).toEqual(['https://ik/tour.mp4']));
    expect(library).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['videos'] }));
    expect(upload).toHaveBeenCalledWith(
      { uri: 'file:///p/one.jpg', name: 'tour.mp4', type: 'video/mp4' },
      'crm/venue-videos',
      { surface: 'PORTALS' },
    );
    expect(screen.getByTestId('lead-videos-0')).toBeOnTheScreen();
  });

  it('keeps the photos when the person backs out', async () => {
    show('VENUE_LEAD', 'photos', { photos: ['https://ik/1.jpg'] });
    fireEvent.press(screen.getByTestId('lead-photos-upload'));
    await waitFor(() => expect(library).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('lead-photos-upload')).toBeEnabled());
    expect(values().photos).toEqual(['https://ik/1.jpg']);
    expect(upload).not.toHaveBeenCalled();
  });
});
