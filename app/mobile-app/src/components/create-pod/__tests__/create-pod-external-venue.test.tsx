/**
 * A pod at an external venue: the choice and what it costs, the warning that the
 * host deals with the venue, the host's past venues, Google's suggestions and
 * the note before Create Pod. mWeb twin: externalVenue.test.
 */
import { useForm } from 'react-hook-form';
import { Linking, Text } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { WarningBanner } from '@/components/WarningBanner';
import {
  blankCreatePodForm,
  type CreatePodForm,
  type CreatePodFormValues,
} from '@/components/create-pod/create-pod.types';
import { OwnVenueReviewNote } from '@/components/create-pod/own-venue/OwnVenueReviewNote';
import { OwnVenueRules } from '@/components/create-pod/own-venue/OwnVenueRules';
import { VenueSourceStep } from '@/components/create-pod/own-venue/VenueSourceStep';
import { renderWithProviders } from '@/utils/test-utils';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: () => ({
    uploading: false,
    error: undefined,
    pending: null,
    stage: 'processing' as const,
    progress: null,
    pick: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
  }),
}));

/** Typed queries settle after a pause. */
const SETTLED = { timeout: 3000 };

const options = {
  own_venue_enabled: true,
  duncit_venue_commission_pct: 8,
  own_venue_commission_pct: 12,
  google_search_enabled: true,
  max_images: 5,
};
const saved = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Venue ${id}`,
  address: `${id} Lake Road`,
  landmark: '',
  google_place_id: null,
  image_urls: [] as string[],
  review_status: 'APPROVED',
  ...over,
});
const place = {
  place_id: 'p1',
  name: 'Cafe Blue',
  address: '1 Blue Street',
  maps_url: 'https://maps.example/p1',
  photos: [
    {
      url: 'https://img.example/1.jpg',
      author_name: 'Asha',
      author_url: 'https://maps.example/asha',
    },
    { url: 'https://img.example/2.jpg', author_name: 'Ravi', author_url: null },
  ],
};
const suggestion = { place_id: 'p1', primary_text: 'Cafe Blue', secondary_text: 'Pune' };

type Doc = { definitions: { name?: { value: string } }[] };
let answers: Record<string, () => Promise<unknown>>;

beforeEach(() => {
  answers = {
    MobileHostVenueOptions: () => Promise.resolve({ hostVenueOptions: options }),
    MobileMyHostVenues: () => Promise.resolve({ myHostVenues: [] }),
    MobileHostVenuePlaceSearch: () => Promise.resolve({ hostVenuePlaceSearch: [suggestion] }),
    MobileHostVenuePlace: () => Promise.resolve({ hostVenuePlace: place }),
  };
  mockRequest.mockReset();
  mockRequest.mockImplementation((doc: Doc) =>
    (answers[doc.definitions[0]?.name?.value ?? ''] ?? (() => Promise.resolve({})))(),
  );
});

let form: CreatePodForm;

interface HarnessProps {
  values?: Partial<CreatePodFormValues>;
  venueSettled?: boolean;
  forClubAdmin?: boolean;
}

function Harness({
  values = {},
  venueSettled = false,
  forClubAdmin = false,
}: Readonly<HarnessProps>) {
  form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, ...values },
  });
  return (
    <VenueSourceStep form={form} venueSettled={venueSettled} forClubAdmin={forClubAdmin}>
      <Text testID="duncit-venue-step">duncit</Text>
    </VenueSourceStep>
  );
}

const external = { venue_source: 'OWN' as const };
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const typeInto = (testID: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(testID), text);

describe('the venue choice', () => {
  it('offers an external venue with each commission, and says who deals with it once picked', async () => {
    renderWithProviders(<Harness values={{ venue_id: 'v1' }} />);
    expect(await screen.findByTestId('create-pod-venue-source-own')).toHaveTextContent(
      /External venue.*12% commission/,
    );
    expect(screen.getByTestId('create-pod-venue-source-duncit')).toHaveTextContent(/8% commission/);
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();

    press('create-pod-venue-source-own');
    expect(form.getValues()).toMatchObject({ venue_source: 'OWN', venue_id: '' });
    expect(screen.queryByTestId('duncit-venue-step')).toBeNull();
    const warning = await screen.findByTestId('own-venue-warning');
    expect(warning).toHaveTextContent(/Duncit has no involvement with this venue/);
    expect(warning).toHaveTextContent(/12% commission, the rest is yours/);
    // Picking it again changes nothing; the Duncit venue brings its step back.
    press('create-pod-venue-source-own');
    press('create-pod-venue-source-duncit');
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();
  });

  it('draws no choice while Finance offers no rate for it', async () => {
    answers.MobileHostVenueOptions = () =>
      Promise.resolve({ hostVenueOptions: { ...options, own_venue_enabled: false } });
    renderWithProviders(<Harness />);
    await act(async () => {});
    expect(screen.queryByTestId('create-pod-venue-source')).toBeNull();
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();
  });

  it('keeps the Duncit step when the options cannot be read', async () => {
    answers.MobileHostVenueOptions = () => Promise.reject(new Error('down'));
    renderWithProviders(<Harness />);
    await act(async () => {});
    expect(screen.queryByTestId('create-pod-venue-source')).toBeNull();
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();
  });

  it('asks nothing once the venue is settled', async () => {
    renderWithProviders(<Harness venueSettled />);
    await act(async () => {});
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('only names an external venue to a Club Admin, who may move the pod to Duncit', () => {
    renderWithProviders(
      <Harness values={{ ...external, own_venue_name: 'Rooftop' }} forClubAdmin />,
    );
    expect(screen.getByTestId('host-venue-edit-note')).toHaveTextContent(/external venue: Rooftop/);
    expect(screen.queryByTestId('field-own_venue_name')).toBeNull();
    press('host-venue-edit-move');
    expect(form.getValues('venue_source')).toBe('DUNCIT');
    expect(screen.getByTestId('duncit-venue-step')).toBeOnTheScreen();
  });
});

describe('the host’s past venues', () => {
  const rows = [
    saved('a', {
      address: '',
      google_place_id: 'g1',
      image_urls: ['https://img.example/a.jpg'],
      landmark: 'Gate 2',
    }),
    saved('b', { review_status: 'PENDING' }),
    saved('c', { review_status: 'REJECTED' }),
    saved('d', { address: '' }),
  ];

  it('lists three, the rest on request, and fills the form from the one tapped', async () => {
    answers.MobileMyHostVenues = () => Promise.resolve({ myHostVenues: rows });
    renderWithProviders(<Harness values={external} />);
    expect(screen.getByTestId('own-venue-saved-loading')).toBeOnTheScreen();
    const first = await screen.findByTestId('own-venue-saved-a');
    expect(first).toHaveTextContent(/Linked to a Google Maps place.*Approved last time/);
    expect(screen.getByTestId('own-venue-saved-b')).toHaveTextContent(/In review/);
    expect(screen.getByTestId('own-venue-saved-c')).toHaveTextContent(/Not approved last time/);
    expect(screen.queryByTestId('own-venue-saved-d')).toBeNull();
    press('own-venue-saved-more');
    expect(screen.getByTestId('own-venue-saved-d')).toBeOnTheScreen();
    press('own-venue-saved-more');
    expect(screen.queryByTestId('own-venue-saved-d')).toBeNull();

    await act(async () => {
      press('own-venue-saved-a');
    });
    expect(form.getValues()).toMatchObject({
      own_venue_name: 'Venue a',
      own_venue_landmark: 'Gate 2',
      own_venue_place_id: 'g1',
      own_venue_images: 'https://img.example/a.jpg',
    });
    expect(screen.getByTestId('own-venue-saved-a')).toHaveProp('aria-pressed', true);
    // The details fold away once filled, and open on request.
    expect(screen.queryByTestId('field-own_venue_name')).toBeNull();
    press('own-venue-details-fold-toggle');
    expect(screen.getByTestId('field-own_venue_name')).toHaveProp('value', 'Venue a');
  });

  it('holds the folded details open when one of them is refused', async () => {
    answers.MobileMyHostVenues = () => Promise.resolve({ myHostVenues: [rows[1]] });
    renderWithProviders(<Harness values={external} />);
    await screen.findByTestId('own-venue-saved-b');
    await act(async () => {
      press('own-venue-saved-b');
    });
    expect(screen.queryByTestId('own-venue-saved-more')).toBeNull();
    await act(async () => form.setError('own_venue_address', { message: 'Add an address' }));
    expect(screen.getByTestId('field-own_venue_address')).toBeOnTheScreen();
  });

  it('says the list failed, retries, and shows nothing for a first-time host', async () => {
    answers.MobileMyHostVenues = () => Promise.reject(new Error('down'));
    renderWithProviders(<Harness values={external} />);
    await screen.findByTestId('own-venue-saved-error');
    answers.MobileMyHostVenues = () => Promise.resolve({ myHostVenues: [] });
    await act(async () => {
      press('own-venue-saved-retry');
    });
    await waitFor(() => expect(screen.queryByTestId('own-venue-saved-error')).toBeNull());
    expect(screen.queryByTestId('own-venue-saved')).toBeNull();
    expect(screen.getByTestId('field-own_venue_name')).toBeOnTheScreen();
  });
});

describe('finding the venue on Google', () => {
  it('links the suggestion picked, starting the name from the host’s words', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<Harness values={external} />);
    await screen.findByTestId('own-venue-search');
    typeInto('own-venue-search', 'cafe bl');
    fireEvent.press(await screen.findByTestId('own-venue-option-p1', {}, SETTLED));
    expect(form.getValues()).toMatchObject({
      own_venue_place_id: 'p1',
      own_venue_name: 'cafe bl',
    });
    // The place as Google has it now, each photo with its author.
    expect(await screen.findByText('1 Blue Street', {}, SETTLED)).toBeOnTheScreen();
    // Both Google photos wear the 4px photo corner.
    const photos = screen.UNSAFE_getAllByType(AppImage).filter((p) => p.props.style?.width === 112);
    expect(photos.map((p) => p.props.style.borderRadius)).toEqual([radii.xs, radii.xs]);
    fireEvent.press(screen.getByText('Ravi'));
    expect(open).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Asha'));
    expect(open).toHaveBeenCalledWith('https://maps.example/asha');
    press('own-venue-place-remove');
    expect(form.getValues('own_venue_place_id')).toBe('');
    expect(screen.queryByTestId('own-venue-place')).toBeNull();
    open.mockRestore();
  });

  it('keeps a name the host already typed', async () => {
    renderWithProviders(<Harness values={{ ...external, own_venue_name: 'Kept' }} />);
    await screen.findByTestId('own-venue-search');
    typeInto('own-venue-search', 'cafe bl');
    fireEvent.press(await screen.findByTestId('own-venue-option-p1', {}, SETTLED));
    expect(form.getValues('own_venue_name')).toBe('Kept');
  });

  it('says so when nothing is found', async () => {
    answers.MobileHostVenuePlaceSearch = () => Promise.resolve({ hostVenuePlaceSearch: [] });
    renderWithProviders(<Harness values={external} />);
    await screen.findByTestId('own-venue-search');
    typeInto('own-venue-search', 'nowhere');
    expect(
      await screen.findByText('No places found. Type the details below.', {}, SETTLED),
    ).toBeOnTheScreen();
  });

  it('says so when the search fails', async () => {
    answers.MobileHostVenuePlaceSearch = () => Promise.reject(new Error('down'));
    renderWithProviders(<Harness values={external} />);
    await screen.findByTestId('own-venue-search');
    typeInto('own-venue-search', 'cafe');
    expect(
      await screen.findByText(
        'Google search is not available right now. Type the details below.',
        {},
        SETTLED,
      ),
    ).toBeOnTheScreen();
  });

  it('is left out while search is switched off', async () => {
    answers.MobileHostVenueOptions = () =>
      Promise.resolve({ hostVenueOptions: { ...options, google_search_enabled: false } });
    renderWithProviders(<Harness values={external} />);
    // The rate on the card says the options have arrived.
    await waitFor(() =>
      expect(screen.getByTestId('create-pod-venue-source-own')).toHaveTextContent(/12% commission/),
    );
    expect(screen.queryByTestId('own-venue-search')).toBeNull();
  });
});

describe('what is said about an external venue', () => {
  function Note({ values }: Readonly<{ values: Partial<CreatePodFormValues> }>) {
    const noteForm = useForm<CreatePodFormValues>({
      defaultValues: { ...blankCreatePodForm, ...values },
    });
    return <OwnVenueReviewNote form={noteForm} />;
  }

  it('says again before Create Pod who deals with it and that Duncit reviews it', () => {
    renderWithProviders(<Note values={external} />);
    const note = screen.getByTestId('own-venue-review-note');
    expect(note).toHaveTextContent(/Talk to the venue and arrange everything with it yourself/);
    expect(note).toHaveTextContent(/once it is approved/);
  });

  it('says nothing for a virtual pod', () => {
    renderWithProviders(<Note values={{ ...external, pod_mode: 'VIRTUAL' }} />);
    expect(screen.queryByTestId('own-venue-review-note')).toBeNull();
  });

  it('names no commission while none is known', () => {
    renderWithProviders(<OwnVenueRules pct={null} />);
    expect(screen.getByTestId('own-venue-warning')).toHaveTextContent(/No venue charge is taken/);
  });

  it('also takes a single line', () => {
    renderWithProviders(<WarningBanner testID="one" text="Only this" />);
    expect(within(screen.getByTestId('one')).getByText('Only this')).toBeOnTheScreen();
  });
});
