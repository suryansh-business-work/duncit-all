import { Linking } from 'react-native';
import { VENUE_VIDEO_FOLDER } from '@duncit/forms/schemas';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import {
  SubmitVenueFinalDocument,
  SubmitVenueStep1Document,
  SubmitVenueStep2Document,
  SubmitVenueStep3Document,
  UpdateApprovedVenueDocument,
  VenueRegistrationConfigDocument,
  VenueRegistrationDocument,
} from '@/graphql/venue-registration';
import { pickVerificationPdf, uploadVerificationDoc } from '@/hooks/verificationDocs';
import { VenueFormScreen } from '@/screens/VenueFormScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
const mockReplace = jest.fn();
let mockVenueId = 'new';
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), replace: mockReplace }),
  useRoute: () => ({ params: { venueId: mockVenueId } }),
}));
// The library, the crop sheet and the upload have their own suites.
interface MockMedia {
  uploaded: (url: string) => void;
  pick: jest.Mock;
  pending: unknown;
}
const mockMedia: Record<string, MockMedia> = {};
const media = (folder: string) => mockMedia[folder] as MockMedia;
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (folder: string, uploaded: (url: string) => void) => {
    const kept = mockMedia[folder] ?? {
      pick: jest.fn().mockResolvedValue(undefined),
      pending: null,
    };
    mockMedia[folder] = { ...kept, uploaded };
    return {
      uploading: false,
      pending: kept.pending,
      pick: kept.pick,
      confirm: jest.fn(),
      cancel: jest.fn(),
    };
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
const mockCrop = jest.fn();
jest.mock('@/components/media-crop/MediaCropDialog', () => ({
  MediaCropDialog: (props: { media: unknown }) => {
    if (props.media) mockCrop(props.media);
    return null;
  },
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/verificationDocs', () => ({
  pickVerificationPdf: jest.fn(),
  uploadVerificationDoc: jest.fn(),
}));
// A file's fingerprint: its own text is enough to tell two apart here.
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_algorithm: string, text: string) => `hash:${text}`,
}));
// The three pickers below load their own catalogues and have their own suites;
// here they only hand a choice back.
const mockPlace = jest.fn();
jest.mock('@/components/LocationPickerField/LocationPickerField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    LocationPickerField: (props: Record<string, any>) => {
      mockPlace(props);
      return (
        <>
          <T testID="pick-place" onPress={() => props.onChange('loc-pune', 'Baner')} />
          <T testID="place-error">{props.error}</T>
        </>
      );
    },
  };
});
type Scope = [Record<string, string>, Record<string, string>];
const mockScopes: { tennis: Scope; squash: Scope } = {
  tennis: [
    { super_category_id: 's', category_id: 'c', sub_category_id: 'tennis' },
    { super_category_name: 'Sports', category_name: 'Racket', sub_category_name: 'Tennis' },
  ],
  squash: [
    { super_category_id: 's', category_id: 'c', sub_category_id: 'squash' },
    { super_category_name: 'Sports', category_name: 'Racket', sub_category_name: 'Squash' },
  ],
};
jest.mock('@/components/pod-ideas/CategoryCascadeField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    CategoryCascadeField: (props: Record<string, any>) => (
      <>
        <T testID={`${props.idPrefix}-picked`}>{props.value.sub_category_id}</T>
        {Object.entries(mockScopes).map(([id, scope]) => (
          <T key={id} testID={`${props.idPrefix}-${id}`} onPress={() => props.onChange(...scope)} />
        ))}
      </>
    ),
  };
});
jest.mock('@/components/MapEmbed', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return { MapEmbed: ({ query }: { query: string }) => <T testID="map">{query}</T> };
});
const mockCard = jest.fn();
jest.mock('@/components/public-page', () => ({
  PublishPageCard: (props: unknown) => {
    mockCard(props);
    return null;
  },
}));

const mockRequest = graphqlRequest as jest.Mock;
const mockPickPdf = pickVerificationPdf as jest.Mock;
const mockUploadPdf = uploadVerificationDoc as jest.Mock;

const PUNE = {
  id: 'loc-pune',
  country: 'India',
  country_code: 'IN',
  state: 'Maharashtra',
  state_code: 'MH',
  city: 'Pune',
  location_name: 'Pune',
  location_pincode: '411001',
  location_zones: [{ zone_name: 'Baner', zone_code: 'BNR', pincode: '411045' }],
};
const ME = {
  user_id: 'u1',
  full_name: 'Asha Rao',
  first_name: 'Asha',
  last_name: 'Rao',
  email: 'asha@example.com',
};
const CONFIG = {
  venue_types: ['Cafe'],
  doc_types: ['Trade Licence', 'Rent Agreement'],
  gstin_doc_type: 'GST Certificate',
  pan_doc_type: 'PAN Card',
  capacity_item_limit: 5,
  category_limit: 2,
  amenities: [],
  facilities: [],
  security: [],
  own_option_limit: 3,
  own_option_max_length: 40,
  food_diets: ['VEG'],
  food_spice_levels: ['MILD'],
  food_menu_limit: 100,
  food_image_limit: 3,
  food_price_max: 100000,
  food_discount_max_pct: 90,
  food_video_limit: 2,
  food_table_limit: 50,
  venue_video_limit: 2,
};
const TENNIS = { ...mockScopes.tennis[0], ...mockScopes.tennis[1] };
const pdf = (type: string) => ({ type, url: `https://cdn/${type.replace(' ', '-')}.pdf` });

/** A venue with every section complete. */
const VENUE = {
  id: 'v1',
  status: 'DRAFT',
  venue_name: 'Blue Cafe',
  venue_type: 'Cafe',
  capacity_items: [{ label: 'Hall', capacity: 40 }],
  offers_food: false,
  food_menu: [],
  food_licences: null,
  food_tables: [],
  food_ordering: null,
  venue_category: TENNIS,
  venue_categories: [TENNIS],
  description: 'A bright cafe with two courts at the back.',
  amenities: [],
  facilities: [],
  security: [],
  location_id: 'loc-pune',
  country: 'India',
  country_code: 'IN',
  state: 'Maharashtra',
  state_code: 'MH',
  city: 'Pune',
  locality: 'Baner',
  postal_code: '411045',
  address_line1: '12 Lake Road',
  address_line2: '',
  cover_image_url: 'https://cdn/cover.jpg',
  gallery: ['https://cdn/g1.jpg'],
  videos: [],
  gstin: '',
  pan: '',
  documents: [pdf('Trade Licence')],
  owner_name: 'Asha Rao',
  owner_email: 'asha@example.com',
  owner_phone: '9876543210',
  owner_dob: '1990-06-15',
  owner_address: '4 Hill View, Pune',
  bank_account: {
    payout_method: 'UPI',
    account_holder_name: 'Asha Rao',
    account_number: '',
    ifsc_code: '',
    upi_id: 'asha@okaxis',
  },
  reviewer_notes: '',
};

type Handler = (variables: Record<string, any>) => unknown;
let handlers: Map<unknown, Handler>;
let record: { me: unknown; myVenue: unknown; locations: unknown[] };
const calls = (document: unknown) =>
  mockRequest.mock.calls.filter(([doc]) => doc === document).map(([, variables]) => variables);

beforeEach(() => {
  jest.clearAllMocks();
  mockVenueId = 'v1';
  for (const folder of Object.keys(mockMedia)) delete mockMedia[folder];
  record = { me: ME, myVenue: VENUE, locations: [PUNE] };
  handlers = new Map<unknown, Handler>([
    [VenueRegistrationDocument, () => record],
    [VenueRegistrationConfigDocument, () => ({ venueRegistrationConfig: CONFIG })],
    [SubmitVenueStep1Document, () => ({ submitVenueStep1: { id: 'v9', status: 'DRAFT' } })],
    [SubmitVenueStep2Document, () => ({ submitVenueStep2: { id: 'v9' } })],
    [SubmitVenueStep3Document, () => ({ submitVenueStep3: { id: 'v9' } })],
    [SubmitVenueFinalDocument, () => ({ submitVenueFinal: { id: 'v9', status: 'SUBMITTED' } })],
    [
      UpdateApprovedVenueDocument,
      () => ({ updateApprovedVenue: { id: 'v1', status: 'APPROVED' } }),
    ],
  ]);
  mockRequest.mockImplementation(async (document: unknown, variables: Record<string, any>) =>
    handlers.get(document)?.(variables),
  );
  mockUploadPdf.mockResolvedValue('https://cdn/new.pdf');
});

const mount = async (over: Record<string, unknown> | null = {}) => {
  record = { ...record, myVenue: over && { ...VENUE, ...over } };
  renderWithProviders(<VenueFormScreen />);
  await screen.findByTestId('register-venue-panel-details');
};
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const section = (key: string) => press(`register-venue-section-${key}`);
const type = (field: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${field}`), text);
const panel = (key: string) => screen.findByTestId(`register-venue-panel-${key}`);
const error = () => screen.findByTestId('register-venue-error');
const pickPdf = (base64: string) =>
  mockPickPdf.mockResolvedValueOnce({ base64, mimeType: 'application/pdf', fileName: 'a.pdf' });

describe('VenueFormScreen — opening', () => {
  it('shows progress, then a new application with the owner’s own account filled in', async () => {
    mockVenueId = 'new';
    record.myVenue = null;
    renderWithProviders(<VenueFormScreen />);
    expect(screen.getByTestId('venue-form-loading')).toBeOnTheScreen();
    await panel('details');
    expect(screen.queryByTestId('venue-form-loading')).toBeNull();
    expect(calls(VenueRegistrationDocument)).toEqual([{ venue_id: null }]);
    expect(screen.getByTestId('venue-form-screen-title')).toHaveTextContent('Register your venue');
    expect(screen.getByTestId('register-venue-intro')).toHaveTextContent(
      'Complete each section, then submit your space for review.',
    );
    expect(screen.queryByTestId('venue-form-status')).toBeNull();
    expect(screen.queryByTestId('map')).toBeNull();
    section('owner');
    expect(screen.getByTestId('field-owner_name').props.value).toBe('Asha Rao');
    expect(screen.getByTestId('field-owner_email').props.value).toBe('asha@example.com');
  });

  it('resumes an open draft for a new application, but never reopens an approved venue as one', async () => {
    mockVenueId = 'new';
    await mount({ venue_name: 'Half done' });
    expect(screen.getByTestId('field-venue_name').props.value).toBe('Half done');
    screen.unmount();
    await mount({ status: 'APPROVED' });
    expect(screen.getByTestId('field-venue_name').props.value).toBe('');
  });

  it('joins the account’s names when it has no full name, and copes with none', async () => {
    mockVenueId = 'new';
    record.me = { ...ME, full_name: '' };
    await mount(null);
    section('owner');
    expect(screen.getByTestId('field-owner_name').props.value).toBe('Asha Rao');
    screen.unmount();
    record.me = null;
    await mount(null);
    section('owner');
    expect(screen.getByTestId('field-owner_name').props.value).toBe('');
    expect(screen.getByTestId('field-owner_email').props.value).toBe('');
  });

  it('says so when the venue is not the owner’s', async () => {
    record.myVenue = null;
    renderWithProviders(<VenueFormScreen />);
    expect(await screen.findByTestId('venue-form-not-found')).toBeOnTheScreen();
    expect(screen.queryByTestId('register-venue-panel-details')).toBeNull();
  });

  it('gives the reason a load failed, and loads again on retry', async () => {
    handlers.set(VenueRegistrationDocument, () => {
      throw new Error('Offline');
    });
    renderWithProviders(<VenueFormScreen />);
    expect(await screen.findByTestId('venue-form-load-error')).toHaveTextContent('Offline');
    handlers.set(VenueRegistrationDocument, () => record);
    press('venue-form-load-error-retry');
    await panel('details');
    expect(screen.queryByTestId('venue-form-load-error')).toBeNull();
  });
});

describe('VenueFormScreen — where the application stands', () => {
  it('is read-only under review, with no save and no submit', async () => {
    await mount({ status: 'SUBMITTED' });
    expect(screen.getByTestId('venue-form-status')).toBeOnTheScreen();
    expect(screen.getByTestId('register-venue-fields').props.pointerEvents).toBe('none');
    expect(screen.queryByTestId('register-venue-save')).toBeNull();
    section('review');
    expect(screen.queryByTestId('register-venue-submit')).toBeNull();
  });

  it('shows a rejected owner the reviewer’s notes, or where to look when there are none', async () => {
    await mount({ status: 'REJECTED', reviewer_notes: 'The licence has expired' });
    expect(screen.getByTestId('venue-form-status')).toHaveTextContent(/The licence has expired/);
    expect(screen.getByTestId('register-venue-save')).toBeOnTheScreen();
    screen.unmount();
    await mount({ status: 'REJECTED' });
    expect(screen.getByTestId('venue-form-status')).not.toHaveTextContent(/undefined|\{notes\}/);
  });

  it('offers an approved venue its public page', async () => {
    await mount({ status: 'APPROVED' });
    expect(mockCard).toHaveBeenCalledWith({ kind: 'VENUE', refId: 'v1', title: 'Blue Cafe' });
    screen.unmount();
    await mount({ status: 'APPROVED', venue_name: null });
    expect(mockCard).toHaveBeenLastCalledWith({ kind: 'VENUE', refId: 'v1', title: '' });
    expect(screen.getByTestId('venue-form-screen-title')).toHaveTextContent('Your venue');
  });
});

describe('VenueFormScreen — details', () => {
  it('names what is missing and sends nothing', async () => {
    mockVenueId = 'new';
    await mount(null);
    press('register-venue-save');
    expect(await screen.findByTestId('venue-cover-error')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-category-0-error')).toBeOnTheScreen();
    expect(screen.getByTestId('place-error')).not.toHaveTextContent('');
    expect(calls(SubmitVenueStep1Document)).toEqual([]);

    // Each fix clears its own message.
    press('venue-category-0-tennis');
    await waitFor(() => expect(screen.queryByTestId('venue-category-0-error')).toBeNull());
    press('pick-place');
    await waitFor(() => expect(screen.getByTestId('place-error')).toHaveTextContent(''));
    act(() => media('/venues/cover').uploaded('https://cdn/new-cover.jpg'));
    await waitFor(() => expect(screen.queryByTestId('venue-cover-error')).toBeNull());
  });

  it('saves a new venue and moves on to the documents, keeping the id it was given', async () => {
    mockVenueId = 'new';
    await mount(null);
    type('venue_name', 'Court House');
    type('description', 'Two courts and a small cafe by the lake.');
    type('address_line1', '12 Lake Road');
    press('venue-category-0-tennis');
    press('pick-place');
    act(() => media('/venues/cover').uploaded('https://cdn/c.jpg'));
    press('register-venue-save');
    await panel('documents');
    expect(calls(SubmitVenueStep1Document)).toEqual([
      {
        venue_id: null,
        input: expect.objectContaining({
          venue_name: 'Court House',
          city: 'Pune',
          locality: 'Baner',
          postal_code: '411045',
          cover_image_url: 'https://cdn/c.jpg',
        }),
      },
    ]);
    // The next step goes to the venue the first one created.
    press('venue-document-add');
    pickPdf('licence');
    press('venue-document-0-file-upload');
    await screen.findByTestId('venue-document-0-file-open');
    press('register-venue-save');
    await panel('owner');
    expect(calls(SubmitVenueStep1Document)).toHaveLength(1);
    expect(calls(SubmitVenueStep2Document)[0].venue_id).toBe('v9');
  });

  it('adds pictures once each, takes one off, and shows the one being cropped', async () => {
    await mount();
    press('venue-cover-pick');
    expect(media('/venues/cover').pick).toHaveBeenCalledWith(1, ['images']);
    press('venue-gallery-pick');
    expect(media('/venues/gallery').pick).toHaveBeenCalledWith(5, ['images']);
    act(() => media('/venues/gallery').uploaded('https://cdn/g2.jpg'));
    act(() => media('/venues/gallery').uploaded('https://cdn/g2.jpg'));
    expect(screen.getByTestId('venue-gallery-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-gallery-2')).toBeNull();
    press('venue-gallery-0-remove');
    expect(screen.queryByTestId('venue-gallery-1')).toBeNull();
    expect(mockCrop).not.toHaveBeenCalled();
    screen.unmount();
    media('/venues/cover').pending = { uri: 'cover' };
    media('/venues/gallery').pending = { uri: 'gallery' };
    await mount();
    expect(mockCrop).toHaveBeenLastCalledWith({ uri: 'cover' });
  });

  it('adds clips from the phone up to the server’s limit', async () => {
    await mount();
    press('venue-video-upload');
    const folder = VENUE_VIDEO_FOLDER;
    expect(media(folder).pick).toHaveBeenCalledWith(1, ['videos']);
    act(() => media(folder).uploaded('https://cdn/a.mp4'));
    act(() => media(folder).uploaded('https://cdn/b.mp4'));
    expect(screen.queryByTestId('venue-video-upload')).toBeNull();
    press('venue-videos-remove-0');
    expect(screen.getByTestId('venue-video-upload')).toBeOnTheScreen();
    press('register-venue-save');
    await panel('documents');
    expect(calls(SubmitVenueStep1Document)[0].input.videos).toEqual(['https://cdn/b.mp4']);
  });

  it('takes several categories up to the limit, and never the same one twice', async () => {
    await mount();
    expect(screen.queryByTestId('venue-category-0-remove')).toBeNull();
    press('venue-category-add');
    expect(screen.getByTestId('venue-category-add')).toBeDisabled();
    press('venue-category-1-tennis');
    expect(await screen.findByTestId('venue-category-1-error')).toBeOnTheScreen();
    press('register-venue-save');
    await waitFor(() => expect(calls(SubmitVenueStep1Document)).toEqual([]));
    press('venue-category-1-squash');
    await waitFor(() => expect(screen.queryByTestId('venue-category-1-error')).toBeNull());
    press('venue-category-0-remove');
    expect(screen.getByTestId('venue-category-0-picked')).toHaveTextContent('squash');
    expect(screen.queryByTestId('venue-category-0-remove')).toBeNull();
  });

  it('names the picked city for a screen reader and maps the address', async () => {
    await mount();
    expect(mockPlace.mock.lastCall?.[0].copy.cityAria('Pune')).toMatch(/Pune/);
    expect(screen.getByTestId('map')).toHaveTextContent(
      '12 Lake Road, Baner, Pune, Maharashtra, 411045, India',
    );
  });
});

describe('VenueFormScreen — documents', () => {
  const open = async (over: Record<string, unknown> = {}) => {
    await mount(over);
    section('documents');
  };

  it('asks for the documents first, then the tax ids', async () => {
    await open();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('venue-document-add')).toBeLessThan(tree.indexOf('venue-has_pan-switch'));
  });

  it('asks for the number and its proof only while a tax id is on', async () => {
    await open();
    expect(screen.queryByTestId('field-pan')).toBeNull();
    fireEvent(screen.getByTestId('venue-has_pan-switch'), 'valueChange', true);
    type('pan', 'ABCDE1234F');
    press('register-venue-save');
    expect(await screen.findByTestId('venue-has_pan-document-error')).toBeOnTheScreen();
    expect(calls(SubmitVenueStep2Document)).toEqual([]);

    pickPdf('pan');
    press('venue-has_pan-document-upload');
    await waitFor(() => expect(screen.queryByTestId('venue-has_pan-document-error')).toBeNull());
    expect(mockUploadPdf).toHaveBeenCalledWith(
      expect.objectContaining({ base64: 'pan' }),
      '/venues/docs',
    );
    // The proof sits beside its switch, never in the general list.
    expect(screen.queryByTestId('venue-document-1')).toBeNull();
    press('register-venue-save');
    await panel('owner');
    expect(calls(SubmitVenueStep2Document)[0].input).toMatchObject({
      pan: 'ABCDE1234F',
      documents: [pdf('Trade Licence'), { type: 'PAN Card', url: 'https://cdn/new.pdf' }],
    });
  });

  it('drops the proof with the switch, or by hand', async () => {
    await open({ pan: 'ABCDE1234F', documents: [pdf('Trade Licence'), pdf('PAN Card')] });
    expect(screen.getByTestId('venue-has_pan-document-open')).toBeOnTheScreen();
    press('venue-has_pan-document-remove');
    expect(await screen.findByTestId('venue-has_pan-document-upload')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-has_pan-document-remove')).toBeNull();
    screen.unmount();
    await open({ pan: 'ABCDE1234F', documents: [pdf('PAN Card'), pdf('Trade Licence')] });
    fireEvent(screen.getByTestId('venue-has_pan-switch'), 'valueChange', false);
    expect(screen.queryByTestId('field-pan')).toBeNull();
    expect(screen.getByTestId('venue-document-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-document-1')).toBeNull();
  });

  it('shows only the number when the server asks for no proof', async () => {
    handlers.set(VenueRegistrationConfigDocument, () => ({
      venueRegistrationConfig: { ...CONFIG, pan_doc_type: '' },
    }));
    await open({ pan: 'ABCDE1234F' });
    expect(screen.getByTestId('field-pan')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-has_pan-document-upload')).toBeNull();
  });

  it('adds a document of each free type, opens it and takes it off', async () => {
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await open();
    press('venue-document-0-file-open');
    expect(openUrl).toHaveBeenCalledWith('https://cdn/Trade-Licence.pdf');
    press('venue-document-add');
    expect(await screen.findByTestId('venue-documents-all-added')).toBeOnTheScreen();
    press('venue-document-0-file-remove');
    expect(screen.queryByTestId('venue-document-1')).toBeNull();
    press('venue-document-0-type-trigger');
    press('venue-document-0-type-option-Trade Licence');
    expect(screen.getByTestId('venue-document-0-type-trigger')).toHaveTextContent(/Trade Licence/);
    press('register-venue-save');
    expect(await screen.findByTestId('venue-document-0-file-error')).toBeOnTheScreen();
    openUrl.mockRestore();
  });

  it('asks for a document when there is none', async () => {
    await open({ documents: [] });
    press('register-venue-save');
    expect(await screen.findByTestId('venue-documents-error')).toBeOnTheScreen();
  });

  it('refuses the same file twice, and leaves a cancelled pick alone', async () => {
    await open({ documents: [] });
    press('venue-document-add');
    mockPickPdf.mockResolvedValueOnce(null);
    press('venue-document-0-file-upload');
    await waitFor(() => expect(mockPickPdf).toHaveBeenCalledTimes(1));
    expect(mockUploadPdf).not.toHaveBeenCalled();
    pickPdf('same');
    press('venue-document-0-file-upload');
    await screen.findByTestId('venue-document-0-file-open');
    press('venue-document-add');
    pickPdf('same');
    press('venue-document-1-file-upload');
    expect(await screen.findByTestId('venue-documents-file-error')).toHaveTextContent(
      /Trade Licence/,
    );
    expect(mockUploadPdf).toHaveBeenCalledTimes(1);
  });

  it('gives the reason an upload failed and lets it be tried again', async () => {
    await open({ documents: [] });
    press('venue-document-add');
    pickPdf('big');
    mockUploadPdf.mockRejectedValueOnce(new Error('File is too large'));
    press('venue-document-0-file-upload');
    expect(await screen.findByTestId('venue-documents-file-error')).toHaveTextContent(
      'File is too large',
    );
    pickPdf('small');
    press('venue-document-0-file-upload');
    await screen.findByTestId('venue-document-0-file-open');
    expect(screen.queryByTestId('venue-documents-file-error')).toBeNull();
  });
});

describe('VenueFormScreen — owner and payout', () => {
  it('saves the owner’s contact, then asks for the payout', async () => {
    await mount();
    section('owner');
    type('owner_name', 'Asha R');
    expect(screen.getByTestId('field-owner_email').props.editable).toBe(false);
    expect(
      within(screen.getByTestId('register-venue-fields')).getByTestId('dob-hint'),
    ).toBeTruthy();
    press('register-venue-save');
    await panel('payout');
    expect(calls(SubmitVenueStep3Document)[0]).toMatchObject({
      venue_id: 'v1',
      input: {
        owner_name: 'Asha R',
        owner_dob: '1990-06-15',
        bank_account: { payout_method: 'UPI' },
      },
    });
  });

  it('asks a bank transfer for the account and writes the IFSC in capitals', async () => {
    await mount();
    section('payout');
    expect(screen.getByTestId('field-upi_id')).toBeOnTheScreen();
    // The payout sentence introduces the choices.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('paid for bookings')).toBeGreaterThan(-1);
    expect(tree.indexOf('paid for bookings')).toBeLessThan(tree.indexOf('venue-payout-NEFT'));
    press('venue-payout-NEFT');
    expect(screen.queryByTestId('field-upi_id')).toBeNull();
    type('account_number', '123456789012');
    type('ifsc_code', 'hdfc0001234');
    expect(screen.getByTestId('field-ifsc_code').props.value).toBe('HDFC0001234');
    press('register-venue-save');
    await panel('review');
    expect(calls(SubmitVenueStep3Document)[0].input.bank_account).toMatchObject({
      payout_method: 'NEFT',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    });
  });

  it('needs a payout method', async () => {
    await mount({ bank_account: null });
    section('payout');
    expect(screen.queryByTestId('field-upi_id')).toBeNull();
    expect(screen.queryByTestId('field-account_number')).toBeNull();
    press('register-venue-save');
    expect(await screen.findByTestId('venue-payout-method-error')).toBeOnTheScreen();
  });

  it('stays on the section, with the server’s reason, when a save is refused', async () => {
    handlers.set(SubmitVenueStep3Document, () => {
      throw new Error('That UPI id was refused');
    });
    await mount();
    section('payout');
    press('register-venue-save');
    expect(await error()).toHaveTextContent('That UPI id was refused');
    expect(screen.getByTestId('register-venue-panel-payout')).toBeOnTheScreen();
  });

  it('sends the owner back to the details they skipped', async () => {
    await mount({ venue_name: '' });
    section('owner');
    press('register-venue-save');
    await panel('details');
    expect(await error()).toBeOnTheScreen();
    expect(calls(SubmitVenueStep3Document)).toEqual([]);
  });
});

describe('VenueFormScreen — review', () => {
  it('shows every answer and sends the venue, then opens it as submitted', async () => {
    await mount({
      gstin: '27ABCDE1234F1Z5',
      pan: 'ABCDE1234F',
      venue_categories: [TENNIS, { ...mockScopes.squash[0], ...mockScopes.squash[1] }],
      documents: [pdf('Trade Licence'), pdf('GST Certificate'), pdf('PAN Card')],
    });
    section('review');
    // The answers are gathered in their own card; the other sections sit on the page.
    const review = within(screen.getByTestId('register-venue-review-card')).getByTestId(
      'register-venue-review',
    );
    for (const text of ['Blue Cafe', '27ABCDE1234F1Z5', 'ABCDE1234F', 'asha@okaxis', '40'])
      expect(within(review).getByText(text)).toBeOnTheScreen();
    expect(
      within(review).getByText('Sports › Racket › Tennis\nSports › Racket › Squash'),
    ).toBeTruthy();
    press('register-venue-submit');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('VenueForm', { venueId: 'v9' }));
    expect(
      [
        SubmitVenueStep1Document,
        SubmitVenueStep2Document,
        SubmitVenueStep3Document,
        SubmitVenueFinalDocument,
      ].map((step) => calls(step).length),
    ).toEqual([1, 1, 1, 1]);
  });

  it('opens the first section with a gap instead of sending', async () => {
    await mount({ owner_phone: '' });
    section('review');
    press('register-venue-submit');
    await panel('owner');
    expect(await error()).toBeOnTheScreen();
    expect(calls(SubmitVenueFinalDocument)).toEqual([]);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('stays, with the server’s reason, when the venue is refused', async () => {
    handlers.set(SubmitVenueFinalDocument, () => {
      throw new Error('Verify your email first');
    });
    await mount();
    section('review');
    press('register-venue-submit');
    expect(await error()).toHaveTextContent('Verify your email first');
    expect(mockReplace).not.toHaveBeenCalled();
    section('details');
    expect(screen.queryByTestId('register-venue-error')).toBeNull();
  });
});

describe('VenueFormScreen — an approved venue', () => {
  const approved = {
    status: 'APPROVED',
    pan: 'ABCDE1234F',
    documents: [pdf('Trade Licence'), pdf('PAN Card')],
  };

  it('fixes the name, categories and place, and saves the rest', async () => {
    await mount(approved);
    expect(screen.getByTestId('field-venue_name').props.editable).toBe(false);
    expect(screen.getByText('Sports › Racket › Tennis')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-category-add')).toBeNull();
    expect(screen.getByTestId('venue-location-locked')).toHaveTextContent(
      'Baner, Pune, Maharashtra, India',
    );
    type('description', 'Now with a third court and longer hours.');
    press('register-venue-save-approved');
    await screen.findByTestId('register-venue-saved');
    expect(calls(UpdateApprovedVenueDocument)).toEqual([
      {
        venue_id: 'v1',
        input: expect.objectContaining({ description: 'Now with a third court and longer hours.' }),
      },
    ]);
    section('owner');
    expect(screen.queryByTestId('register-venue-saved')).toBeNull();
  });

  it('keeps verified documents, and locks a new one once it is saved', async () => {
    await mount(approved);
    section('documents');
    expect(screen.queryByTestId('venue-document-0-file-remove')).toBeNull();
    expect(screen.queryByTestId('venue-has_pan-document-remove')).toBeNull();
    expect(screen.getByTestId('field-pan').props.editable).toBe(false);
    press('venue-document-add');
    pickPdf('rent');
    press('venue-document-2-file-upload');
    await screen.findByTestId('venue-document-2-file-open');
    expect(screen.getByTestId('venue-document-2-file-remove')).toBeOnTheScreen();
    press('register-venue-save-approved');
    await screen.findByTestId('register-venue-saved');
    expect(calls(UpdateApprovedVenueDocument)[0].input.add_documents).toEqual([
      { type: 'Rent Agreement', url: 'https://cdn/new.pdf' },
    ]);
    expect(screen.queryByTestId('venue-document-2-file-remove')).toBeNull();
  });

  it('shows the payout as it is, with nothing to save', async () => {
    await mount(approved);
    section('payout');
    expect(screen.getByTestId('venue-payout-locked')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-payout-UPI')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-payout-NEFT')).toBeNull();
    expect(screen.getByTestId('field-upi_id').props.editable).toBe(false);
    expect(screen.queryByTestId('register-venue-save-approved')).toBeNull();
  });

  it('keeps an invalid edit back, and gives the server’s reason for a refused one', async () => {
    await mount(approved);
    type('description', '');
    press('register-venue-save-approved');
    await waitFor(() => expect(screen.getByTestId('field-description')).toBeTruthy());
    expect(calls(UpdateApprovedVenueDocument)).toEqual([]);
    type('description', 'Now with a third court and longer hours.');
    handlers.set(UpdateApprovedVenueDocument, () => {
      throw new Error('This venue is being reviewed');
    });
    press('register-venue-save-approved');
    expect(await error()).toHaveTextContent('This venue is being reviewed');
    expect(screen.queryByTestId('register-venue-saved')).toBeNull();
  });
});
