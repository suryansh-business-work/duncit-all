import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import {
  BrandIntegrationProvider,
  BrandShippingMode,
  CatalogDeletionKind,
  EcommBrandStatus,
} from '@/generated/graphql/graphql';
import {
  MyPartnerIntegrationsDocument,
  SavePartnerIntegrationDocument,
} from '@/graphql/brand-integrations';
import { DeleteMyBrandDocument, SetMyBrandActiveDocument } from '@/graphql/brand-list';
import {
  BrandConsentPolicyDocument,
  BrandWizardDocument,
  DisconnectBrandIntegrationDocument,
  SaveBrandDocument,
  SignBrandConsentDocument,
  SubmitBrandDocument,
  UseBrandIntegrationDocument,
  WithdrawBrandDocument,
} from '@/graphql/brand-wizard';
import {
  CatalogDeletionPreviewDocument,
  RequestCatalogDeletionDocument,
} from '@/graphql/catalog-deletion';
import {
  pickVerificationImage,
  pickVerificationPdf,
  uploadVerificationDoc,
} from '@/hooks/verificationDocs';
import { BrandWizardScreen } from '@/screens/BrandWizardScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
let mockParams: { id?: string; step?: string } | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    goBack: jest.fn(),
    navigate: mockNavigate,
    replace: mockReplace,
  }),
  useRoute: () => ({ params: mockParams }),
}));
// The library, the crop sheet and the upload have their own suites; the logo's
// upload is the first of the two, the cover's the second.
const mockUploads: ((url: string) => void)[] = [];
const mockPick = jest.fn().mockResolvedValue(undefined);
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (_folder: string, uploaded: (url: string) => void) => {
    mockUploads.push(uploaded);
    return {
      uploading: false,
      pending: null,
      pick: mockPick,
      confirm: jest.fn(),
      cancel: jest.fn(),
    };
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/components/media-crop/MediaCropDialog', () => ({ MediaCropDialog: () => null }));
jest.mock('@/hooks/verificationDocs', () => ({
  pickVerificationImage: jest.fn(),
  pickVerificationPdf: jest.fn(),
  uploadVerificationDoc: jest.fn(),
}));

const mockRequest = graphqlRequest as jest.Mock;
const mockPhoto = pickVerificationImage as jest.Mock;
const mockPdf = pickVerificationPdf as jest.Mock;
const mockUploadDoc = uploadVerificationDoc as jest.Mock;

const account = (over: Record<string, unknown> = {}) => ({
  provider: BrandIntegrationProvider.Razorpay,
  configured: true,
  connected: true,
  checked_at: null,
  message: '',
  details: [],
  identifier: 'rzp_live_1',
  has_secret: true,
  pickup_location: '',
  live_mode: true,
  has_webhook_secret: false,
  sandbox: false,
  sandbox_identifier: null,
  has_sandbox_secret: false,
  sandbox_api_url: null,
  connection_id: null,
  ...over,
});
const NOT_SET = { configured: false, connected: false, identifier: '', live_mode: false };
const NOTHING_CONNECTED = {
  shiprocket: account({ ...NOT_SET, provider: BrandIntegrationProvider.Shiprocket }),
  razorpay: account(NOT_SET),
};
const BOTH_CONNECTED = {
  shiprocket: account({ provider: BrandIntegrationProvider.Shiprocket, connection_id: 's1' }),
  razorpay: account({ connection_id: 'r1' }),
};
const BRAND = {
  id: 'b1',
  brand_name: 'Paws',
  logo_url: 'https://cdn.example.com/logo.png',
  cover_image_url: '',
  tagline: 'Pet things',
  description: 'Treats and collars made in Pune.',
  product_categories: ['Pets'],
  website_url: '',
  instagram_url: '',
  contact_person: 'Asha',
  contact_email: 'hi@paws.in',
  contact_phone: '',
  registered_business_name: 'Paws LLP',
  gstin: '',
  pan: 'ABCDE1234F',
  established_year: 2020,
  address_line1: '12, MG Road, Camp',
  city: 'Pune',
  state: 'Maharashtra',
  postal_code: '411001',
  country: 'India',
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  upi_id: '',
  documents: [{ type: 'GST', url: 'https://cdn.example.com/gst.pdf' }],
  status: EcommBrandStatus.Draft,
  is_active: true,
  live: false,
  integration_waived: false,
  reviewer_notes: '',
  shipping_mode: BrandShippingMode.OwnShiprocket,
  integrations: NOTHING_CONNECTED as Record<string, unknown> | null,
  consent: {
    accepted: false,
    signed_name: '',
    signed_at: null,
    current: false,
    available: true,
  } as Record<string, unknown> | null,
  completion: { next_step: 8 } as { next_step: number } | null,
};
const SIGNED = {
  accepted: true,
  signed_name: 'Asha Rao',
  signed_at: '2026-11-01T00:00:00.000Z',
  current: true,
  available: true,
};
const POLICY = { id: 'p1', title: 'Brand Consent', content: '<p>Ship on time.</p>' };

type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
/** The brand the server holds; every read answers it, and a save writes over it. */
let brand: typeof BRAND | null;
let handlers: Map<unknown, Handler>;
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const fail = (message: string) => () => {
  throw new Error(message);
};

const open = (params: typeof mockParams, over: Partial<typeof BRAND> | null = {}) => {
  mockParams = params;
  brand = over && params?.id ? { ...BRAND, ...over } : null;
  renderWithProviders(<BrandWizardScreen />);
};
const type = (name: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${name}`), text);
/** Waits until something leaves the screen, without printing the whole tree when it has not yet. */
const gone = (id: string) =>
  waitFor(() => {
    if (screen.queryByTestId(id)) throw new Error(`${id} is still shown`);
  });
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
/** Every step lives in the sheet behind the progress card. */
const openSteps = () => press('brand-wizard-all-steps');
/** Opens the sheet and presses one step in it. */
const pickStep = (key: string) => {
  openSteps();
  press(`brand-wizard-step-${key}`);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUploads.length = 0;
  handlers = new Map<unknown, Handler>([
    [
      BrandWizardDocument,
      ({ saved }) => ({
        me: { user_id: 'u1', email: 'me@paws.in' },
        ...(saved ? { myEcommBrand: brand } : {}),
      }),
    ],
    [
      SaveBrandDocument,
      ({ id, input }) => {
        brand = { ...BRAND, ...brand, ...(input as object), id: (id as string) ?? 'b9' };
        return { saveEcommBrand: brand };
      },
    ],
    [BrandConsentPolicyDocument, () => ({ brandConsentPolicy: POLICY })],
    [MyPartnerIntegrationsDocument, () => ({ myPartnerIntegrations: [] })],
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Vars) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars ?? {}))
      : Promise.reject(new Error('unexpected operation'));
  });
});

describe('opening the wizard', () => {
  it('starts a new brand on its details, with the account email filled in', async () => {
    open(undefined);
    expect(screen.getByTestId('brand-wizard-loading')).toBeTruthy();
    expect(await screen.findByTestId('brand-wizard-panel-details')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-screen-title')).toHaveTextContent('New brand');
    expect(screen.getByTestId('field-contact_email').props.value).toBe('me@paws.in');
    // Nowhere to go back to from the first step.
    expect(screen.queryByTestId('brand-wizard-back')).toBeNull();
    expect(
      within(screen.getByTestId('brand-wizard-footer')).getByTestId('brand-wizard-next'),
    ).toBeTruthy();
    expect(screen.queryByTestId('brand-danger-zone')).toBeNull();
    expect(calls(BrandWizardDocument)[0][1]).toEqual({ id: '', saved: false });
  });

  it('opens a draft on its next unfinished step, or the step a link names', async () => {
    open({ id: 'b1' }, { completion: { next_step: 4 } });
    expect(await screen.findByTestId('brand-wizard-panel-categories')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-screen-title')).toHaveTextContent('Paws');
    screen.unmount();
    open({ id: 'b1', step: 'business' }, { completion: null, brand_name: '' });
    expect(await screen.findByTestId('brand-wizard-panel-business')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-screen-title')).toHaveTextContent('Edit brand');
    screen.unmount();
    open({ id: 'b1', step: 'nope' }, { completion: null });
    expect(await screen.findByTestId('brand-wizard-panel-details')).toBeTruthy();
  });

  it('says when the brand is not the partner’s', async () => {
    open({ id: 'b1' }, null);
    expect(await screen.findByTestId('brand-wizard-not-found')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-steps')).toBeNull();
  });

  it('offers Retry when it cannot load', async () => {
    const answer = handlers.get(BrandWizardDocument)!;
    handlers.set(BrandWizardDocument, fail('Server down'));
    open(undefined);
    expect(await screen.findByTestId('brand-wizard-load-error')).toHaveTextContent(/Server down/);
    expect(screen.queryByTestId('brand-wizard-loading')).toBeNull();
    handlers.set(BrandWizardDocument, (vars) => ({ ...(answer(vars) as object), me: null }));
    press('brand-wizard-load-error-retry');
    expect(await screen.findByTestId('brand-wizard-panel-details')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-load-error')).toBeNull();
    expect(screen.getByTestId('field-contact_email').props.value).toBe('');
  });
});

describe('the progress card', () => {
  it('heads the open step and opens every step in a sheet, which closes again', async () => {
    open({ id: 'b1', step: 'business' });
    await screen.findByTestId('brand-wizard-panel-business');
    expect(screen.getByTestId('brand-wizard-all-steps')).toHaveTextContent(/2\. Business/);
    expect(screen.getByTestId('brand-wizard-all-steps')).toHaveTextContent(
      /% complete · All steps/,
    );
    expect(screen.queryByTestId('brand-wizard-steps')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-progress-errors')).toBeNull();
    openSteps();
    expect(screen.getByText(/Ten short steps/)).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-step-details')).toHaveTextContent(/Done/);
    press('brand-wizard-step-details');
    expect(screen.getByTestId('brand-wizard-panel-details')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-steps')).toBeNull();
  });
});

describe('typing and saving', () => {
  it('makes the brand on the first Next, then saves over it', async () => {
    open(undefined);
    await screen.findByTestId('brand-wizard-panel-details');
    type('brand_name', 'Tails');
    type('description', 'Leashes woven by hand in Pune.');
    press('brand-wizard-next');
    expect(await screen.findByTestId('brand-wizard-panel-business')).toBeTruthy();
    expect(calls(SaveBrandDocument)[0][1]).toMatchObject({
      id: null,
      input: { brand_name: 'Tails', contact_email: 'me@paws.in' },
    });
    type('gstin', '27abcde1234f1z5');
    expect(screen.getByTestId('field-gstin').props.value).toBe('27ABCDE1234F1Z5');
    press('brand-wizard-save-draft');
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/saved/i);
    expect(calls(SaveBrandDocument)[1][1]).toMatchObject({
      id: 'b9',
      input: { gstin: '27ABCDE1234F1Z5' },
    });
    press('brand-wizard-back');
    expect(screen.getByTestId('brand-wizard-panel-details')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-notice')).toBeNull();
  });

  it('stays on a step whose field is wrong, and lists the problem on the step', async () => {
    open({ id: 'b1', step: 'address' });
    await screen.findByTestId('brand-wizard-panel-address');
    type('postal_code', '12');
    press('brand-wizard-next');
    await waitFor(() =>
      expect(screen.getByTestId('brand-wizard-progress-errors')).toHaveTextContent(/PIN/i),
    );
    openSteps();
    expect(screen.getByTestId('brand-wizard-step-address')).toHaveTextContent(/PIN/i);
    expect(screen.getByTestId('brand-wizard-panel-address')).toBeTruthy();
    expect(calls(SaveBrandDocument)).toHaveLength(0);
  });

  it('stays put and says why when the server refuses a save', async () => {
    handlers.set(SaveBrandDocument, fail('Name taken'));
    open({ id: 'b1', step: 'details' });
    await screen.findByTestId('brand-wizard-panel-details');
    press('brand-wizard-next');
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Name taken/);
    expect(screen.getByTestId('brand-wizard-panel-details')).toBeTruthy();
  });

  it('opens a finished or earlier step from the list, but not one still ahead', async () => {
    open({ id: 'b1', step: 'business' }, { product_categories: [] });
    await screen.findByTestId('brand-wizard-panel-business');
    // A step still ahead does nothing, so the sheet stays open.
    pickStep('categories');
    expect(screen.getByTestId('brand-wizard-panel-business')).toBeTruthy();
    press('brand-wizard-step-media');
    expect(screen.getByTestId('brand-wizard-panel-media')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-steps')).toBeNull();
    // Skipped while still missing something: now it says so, and opens.
    openSteps();
    expect(screen.getByTestId('brand-wizard-step-categories')).toHaveTextContent(/missing/i);
    press('brand-wizard-step-categories');
    expect(screen.getByTestId('brand-wizard-panel-categories')).toBeTruthy();
  });
});

describe('payout', () => {
  it.each([
    ['still to be connected', NOTHING_CONNECTED],
    ['connected', BOTH_CONNECTED],
  ])('says Razorpay is %s', async (_case, integrations) => {
    open({ id: 'b1', step: 'payout' }, { integrations });
    const note = await screen.findByTestId('brand-wizard-razorpay-confirmation');
    const connected = integrations === BOTH_CONNECTED;
    expect(note).toHaveTextContent(connected ? /is connected/i : /connect/i);
    type('upi_id', 'paws@okhdfc');
    expect(screen.getByTestId('field-upi_id').props.value).toBe('paws@okhdfc');
  });
});

describe('categories', () => {
  it('adds a trimmed category once, by the button or the keyboard, and removes it', async () => {
    open({ id: 'b1', step: 'categories' }, { product_categories: [] });
    expect(await screen.findByTestId('brand-wizard-category-empty')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-category-add')).toBeDisabled();
    type('brand-wizard-category-input', '  Toys ');
    press('brand-wizard-category-add');
    type('brand-wizard-category-input', 'Toys');
    fireEvent(screen.getByTestId('field-brand-wizard-category-input'), 'submitEditing');
    expect(
      within(screen.getByTestId('brand-wizard-category-list')).getAllByText('Toys'),
    ).toHaveLength(1);
    press('brand-wizard-category-remove-Toys');
    expect(screen.getByTestId('brand-wizard-category-empty')).toBeTruthy();
  });
});

describe('logo and cover', () => {
  it('uploads, shows, and removes each picture, and asks for the logo', async () => {
    open({ id: 'b1', step: 'media' });
    expect(await screen.findByTestId('brand-wizard-logo-image')).toBeTruthy();
    press('brand-wizard-logo-remove');
    expect(screen.getByTestId('brand-wizard-logo-missing')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-logo-image')).toBeNull();
    press('brand-wizard-cover-pick');
    expect(mockPick).toHaveBeenCalledWith(1, ['images']);
    act(() => mockUploads.at(-1)!('https://cdn.example.com/cover.png'));
    expect(screen.getByTestId('brand-wizard-cover-image')).toBeTruthy();
  });
});

describe('documents', () => {
  it('adds a photo and a PDF, renames, opens and removes them', async () => {
    const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    mockPhoto.mockResolvedValue({ uri: 'file:///a.jpg' });
    mockPdf.mockResolvedValue({ uri: 'file:///b.pdf' });
    mockUploadDoc
      .mockResolvedValueOnce('https://cdn.example.com/a.jpg')
      .mockResolvedValueOnce('https://cdn.example.com/b.pdf');
    open({ id: 'b1', step: 'documents' }, { documents: [] });
    expect(await screen.findByTestId('brand-wizard-documents-empty')).toBeTruthy();
    press('brand-wizard-document-add-photo');
    expect(await screen.findByTestId('brand-wizard-document-0')).toBeTruthy();
    expect(mockUploadDoc).toHaveBeenCalledWith({ uri: 'file:///a.jpg' }, '/brands/media');
    press('brand-wizard-document-add-pdf');
    expect(await screen.findByTestId('brand-wizard-document-1')).toBeTruthy();
    type('documents.0.type', 'PAN card');
    press('brand-wizard-document-1-open');
    expect(link).toHaveBeenCalledWith('https://cdn.example.com/b.pdf');
    press('brand-wizard-document-1-remove');
    expect(screen.queryByTestId('brand-wizard-document-1')).toBeNull();
    expect(screen.getByTestId('field-documents.0.type').props.value).toBe('PAN card');
    link.mockRestore();
  });

  it('leaves the list alone when nothing is picked, and says when an upload fails', async () => {
    mockPdf.mockResolvedValue(null);
    mockPhoto.mockRejectedValue(new Error('Too large'));
    open({ id: 'b1', step: 'documents' }, { documents: [] });
    await screen.findByTestId('brand-wizard-documents-empty');
    press('brand-wizard-document-add-pdf');
    await waitFor(() => expect(mockPdf).toHaveBeenCalled());
    expect(mockUploadDoc).not.toHaveBeenCalled();
    press('brand-wizard-document-add-photo');
    expect(await screen.findByTestId('brand-wizard-document-error')).toHaveTextContent(/Too large/);
    expect(screen.getByTestId('brand-wizard-documents-empty')).toBeTruthy();
  });
});

describe('review and submit', () => {
  it('lists what still blocks the submission, and jumps back to a section', async () => {
    open({ id: 'b1', step: 'review' }, { registered_business_name: '' });
    const blocked = await screen.findByTestId('brand-review-blocked');
    expect(blocked).toHaveTextContent(/Business/);
    expect(blocked).toHaveTextContent(/Consent/i);
    expect(blocked).not.toHaveTextContent(/Integration/);
    expect(screen.getByTestId('brand-review-details')).toHaveTextContent(/Paws/);
    expect(screen.getByTestId('brand-review-business')).toHaveTextContent(/Not provided/i);
    expect(screen.getByTestId('brand-wizard-submit')).toBeDisabled();
    press('brand-review-edit-business');
    expect(screen.getByTestId('brand-wizard-panel-business')).toBeTruthy();
  });

  it('submits a finished brand and moves on to its accounts', async () => {
    handlers.set(SubmitBrandDocument, () => {
      brand = { ...brand!, status: EcommBrandStatus.Submitted };
      return { submitEcommBrand: { id: 'b1', status: EcommBrandStatus.Submitted } };
    });
    open({ id: 'b1', step: 'review' }, { consent: SIGNED, integrations: BOTH_CONNECTED });
    await screen.findByTestId('brand-review-integrations');
    expect(screen.queryByTestId('brand-review-blocked')).toBeNull();
    press('brand-wizard-submit');
    expect(await screen.findByTestId('brand-wizard-panel-integration')).toBeTruthy();
    expect(calls(SubmitBrandDocument)[0][1]).toEqual({ id: 'b1' });
    expect(await screen.findByTestId('brand-wizard-under-review')).toBeTruthy();
  });

  it('checks the whole form first and stays when a field is wrong', async () => {
    open({ id: 'b1', step: 'review' }, { consent: SIGNED, upi_id: 'nonsense' });
    await screen.findByTestId('brand-wizard-panel-review');
    press('brand-wizard-submit');
    await waitFor(() => expect(screen.getByTestId('brand-wizard-notice')).toBeTruthy());
    openSteps();
    expect(screen.getByTestId('brand-wizard-step-payout')).toHaveTextContent(/UPI/i);
    expect(calls(SaveBrandDocument)).toHaveLength(0);
    expect(screen.getByTestId('brand-wizard-panel-review')).toBeTruthy();
  });

  it('stays on review when the server refuses the submission', async () => {
    handlers.set(SubmitBrandDocument, fail('Not ready'));
    open({ id: 'b1', step: 'review' }, { consent: SIGNED });
    await screen.findByTestId('brand-wizard-panel-review');
    press('brand-wizard-submit');
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Not ready/);
    expect(screen.getByTestId('brand-wizard-panel-review')).toBeTruthy();
  });
});

describe('a brand in review, approved or sent back', () => {
  it('locks a submitted brand until it is withdrawn', async () => {
    handlers.set(WithdrawBrandDocument, () => {
      brand = { ...brand!, status: EcommBrandStatus.Draft };
      return { withdrawEcommBrand: { id: 'b1', status: EcommBrandStatus.Draft } };
    });
    open({ id: 'b1', step: 'categories' }, { status: EcommBrandStatus.Submitted, brand_name: '' });
    expect(await screen.findByTestId('brand-wizard-under-review')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-screen-title')).toHaveTextContent('Brand details');
    expect(screen.queryByTestId('brand-wizard-category-add')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-category-remove-Pets')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-save-draft')).toBeNull();
    // Reading on saves nothing.
    press('brand-wizard-next');
    expect(await screen.findByTestId('brand-wizard-panel-media')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-logo-pick')).toBeNull();
    expect(calls(SaveBrandDocument)).toHaveLength(0);
    press('brand-wizard-withdraw');
    expect(await screen.findByTestId('brand-wizard-logo-pick')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-under-review')).toBeNull();
    expect(calls(WithdrawBrandDocument)[0][1]).toEqual({ id: 'b1' });
    expect(screen.getByTestId('brand-wizard-notice')).toBeTruthy();
  });

  it('reads an approved brand in any order, with nothing to edit', async () => {
    open({ id: 'b1', step: 'documents' }, { status: EcommBrandStatus.Approved });
    expect(await screen.findByTestId('brand-wizard-approved')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-document-add-pdf')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-document-0-remove')).toBeNull();
    pickStep('review');
    expect(screen.getByTestId('brand-review-details')).toBeTruthy();
    expect(screen.queryByTestId('brand-review-edit-details')).toBeNull();
    pickStep('consent');
    expect(await screen.findByTestId('brand-consent-policy')).toBeTruthy();
    expect(screen.queryByTestId('brand-consent-sign')).toBeNull();
  });

  it('shows what the reviewer sent back', async () => {
    open({ id: 'b1' }, { status: EcommBrandStatus.Rejected, reviewer_notes: 'Blurry logo' });
    expect(await screen.findByTestId('brand-wizard-rejected')).toHaveTextContent(/Blurry logo/);
  });
});

describe('consent', () => {
  it('is signed by a tick and a name, and then reads as signed', async () => {
    handlers.set(SignBrandConsentDocument, () => {
      brand = { ...brand!, consent: SIGNED };
      return { signBrandConsent: { accepted: true, current: true } };
    });
    let answer = (_policy: unknown): void => undefined;
    handlers.set(BrandConsentPolicyDocument, () => new Promise((resolve) => (answer = resolve)));
    open({ id: 'b1', step: 'consent' }, { consent: null });
    expect(await screen.findByTestId('brand-consent-loading')).toBeTruthy();
    await act(async () => answer({ brandConsentPolicy: POLICY }));
    expect(await screen.findByTestId('brand-consent-policy')).toHaveTextContent('Ship on time.');
    press('brand-consent-sign');
    expect(await screen.findByTestId('brand-consent-accept-error')).toBeTruthy();
    expect(calls(SignBrandConsentDocument)).toHaveLength(0);
    press('brand-consent-accept');
    type('signed_name', 'Asha Rao');
    press('brand-consent-sign');
    expect(await screen.findByTestId('brand-consent-signed')).toHaveTextContent(/Asha Rao/);
    expect(calls(SignBrandConsentDocument)[0][1]).toEqual({ id: 'b1', signed_name: 'Asha Rao' });
    expect(screen.queryByTestId('brand-consent-sign')).toBeNull();
  });

  it('asks again when the wording changed, and says why a signature was refused', async () => {
    handlers.set(SignBrandConsentDocument, fail('Try later'));
    open({ id: 'b1', step: 'consent' }, { consent: { ...SIGNED, current: false } });
    expect(await screen.findByTestId('brand-consent-outdated')).toBeTruthy();
    press('brand-consent-accept');
    press('brand-consent-sign');
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Try later/);
  });

  it('says when no policy is published, and tells a failed load apart from that', async () => {
    handlers.set(BrandConsentPolicyDocument, () => ({ brandConsentPolicy: null }));
    open({ id: 'b1', step: 'consent' });
    expect(await screen.findByTestId('brand-consent-unavailable')).toBeTruthy();
    screen.unmount();
    handlers.set(BrandConsentPolicyDocument, fail('No policy service'));
    open({ id: 'b1', step: 'consent' });
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/No policy service/);
    expect(screen.queryByTestId('brand-consent-unavailable')).toBeNull();
  });

  it('has nothing to sign or connect before the brand is saved', async () => {
    open({ step: 'review' });
    expect(await screen.findByTestId('brand-review-blocked')).toBeTruthy();
    screen.unmount();
    open({ step: 'consent' });
    expect(await screen.findByTestId('brand-wizard-panel-consent')).toBeTruthy();
    expect(calls(BrandConsentPolicyDocument)).toHaveLength(0);
    screen.unmount();
    open({ step: 'integration' });
    expect(await screen.findByTestId('brand-wizard-panel-integration')).toBeTruthy();
    expect(calls(MyPartnerIntegrationsDocument)).toHaveLength(0);
    press('brand-wizard-finish');
    expect(mockReplace).toHaveBeenCalledWith('BrandList');
  });
});

describe('integration', () => {
  const connection = (over: Record<string, unknown>) => ({
    id: 'r1',
    provider: BrandIntegrationProvider.Razorpay,
    label: 'Main Razorpay',
    status: account(),
    brands: [],
    ...over,
  });
  const picker = 'integration-picker-razorpay';

  it('picks a saved account that passed its check, and says so', async () => {
    handlers.set(MyPartnerIntegrationsDocument, () => ({
      myPartnerIntegrations: [
        connection({}),
        connection({ id: 'r2', label: 'Old', status: account({ connected: false }) }),
      ],
    }));
    handlers.set(UseBrandIntegrationDocument, () => {
      brand = { ...brand!, integrations: BOTH_CONNECTED };
      return { useBrandIntegration: { provider: 'RAZORPAY', connected: true } };
    });
    open({ id: 'b1', step: 'integration' });
    fireEvent.press(await screen.findByTestId(`${picker}-select-trigger`));
    expect(screen.getByTestId(`${picker}-select-option-r2`)).toHaveTextContent(/fail/i);
    press(`${picker}-select-option-r1`);
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Razorpay/);
    expect(calls(UseBrandIntegrationDocument)[0][1]).toEqual({
      id: 'b1',
      provider: BrandIntegrationProvider.Razorpay,
      integration_id: 'r1',
    });
    await waitFor(() =>
      expect(screen.getByTestId(`${picker}-select-trigger`)).toHaveTextContent(/Main Razorpay/),
    );
    expect(screen.getByTestId('integration-picker-shiprocket-empty')).toBeTruthy();
    press('brand-integration-manage');
    expect(mockNavigate).toHaveBeenCalledWith('BrandIntegrations');
    press('brand-wizard-finish');
    expect(mockReplace).toHaveBeenCalledWith('BrandDetails', { id: 'b1' });
  });

  it('adds an account and picks it once it passed its check', async () => {
    let connected = false;
    handlers.set(SavePartnerIntegrationDocument, () => ({
      savePartnerIntegration: connection({ id: 'r9', status: account({ connected }) }),
    }));
    handlers.set(UseBrandIntegrationDocument, () => ({
      useBrandIntegration: { provider: 'RAZORPAY', connected: true },
    }));
    open({ id: 'b1', step: 'integration' });
    const add = async () => {
      fireEvent.press(await screen.findByTestId(`${picker}-add`));
      type('label', 'New one');
      type('key_id', 'rzp_live_abcdefgh12');
      type('key_secret', 'super-secret-key');
      press('connection-razorpay-save');
      await gone('connection-razorpay-save');
    };
    await add();
    expect(calls(UseBrandIntegrationDocument)).toHaveLength(0);
    connected = true;
    await add();
    await waitFor(() => expect(calls(UseBrandIntegrationDocument)).toHaveLength(1));
    fireEvent.press(screen.getByTestId(`${picker}-add`));
    press('connection-razorpay-cancel');
    await gone('connection-razorpay-save');
  });

  it('disconnects after asking, and says when it could not', async () => {
    handlers.set(DisconnectBrandIntegrationDocument, fail('Orders are open'));
    open(
      { id: 'b1', step: 'integration' },
      { integrations: { ...BOTH_CONNECTED, razorpay: account({ connected: false }) } },
    );
    fireEvent.press(await screen.findByTestId(`${picker}-disconnect`));
    press(`${picker}-disconnect-confirm-cancel`);
    expect(calls(DisconnectBrandIntegrationDocument)).toHaveLength(0);
    press(`${picker}-disconnect`);
    press(`${picker}-disconnect-confirm-confirm`);
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Orders are open/);
    expect(calls(DisconnectBrandIntegrationDocument)[0][1]).toEqual({
      id: 'b1',
      provider: BrandIntegrationProvider.Razorpay,
    });
  });

  it('offers Retry when the saved accounts cannot load', async () => {
    handlers.set(MyPartnerIntegrationsDocument, fail('Vault closed'));
    open({ id: 'b1', step: 'integration' });
    expect(await screen.findByTestId('brand-integration-load-error')).toHaveTextContent(
      /Vault closed/,
    );
    expect(screen.queryByTestId(`${picker}-empty`)).toBeNull();
    handlers.set(MyPartnerIntegrationsDocument, () => ({ myPartnerIntegrations: [] }));
    press('brand-integration-retry');
    expect(await screen.findByTestId(`${picker}-empty`)).toBeTruthy();
    expect(screen.queryByTestId('brand-integration-load-error')).toBeNull();
  });

  it.each([
    ['live', { live: true, integrations: BOTH_CONNECTED }, /live/i],
    ['live without its accounts, by exception', { live: true, integration_waived: true }, /live/i],
    ['ready and waiting for approval', { integrations: BOTH_CONNECTED }, /approv/i],
    ['approved and still missing an account', { status: EcommBrandStatus.Approved }, /approved/i],
    ['with no accounts read', { integrations: null }, /both/i],
  ])('says where a brand %s stands', async (_case, over, words) => {
    open({ id: 'b1', step: 'integration' }, over);
    expect(await screen.findByTestId('brand-integration-live')).toHaveTextContent(words);
    expect(screen.queryByTestId('brand-shipping-legacy-courier')).toBeNull();
  });

  it('explains the courier an older brand still ships with', async () => {
    open({ id: 'b1', step: 'integration' }, { shipping_mode: BrandShippingMode.DuncitCourier });
    expect(await screen.findByTestId('brand-shipping-legacy-courier')).toBeTruthy();
  });
});

describe('pausing and deleting', () => {
  it('pauses an approved brand, then offers to put it back', async () => {
    handlers.set(SetMyBrandActiveDocument, ({ active }) => {
      brand = { ...brand!, is_active: active as boolean };
      return { setMyEcommBrandActive: { id: 'b1', is_active: active } };
    });
    open({ id: 'b1' }, { status: EcommBrandStatus.Approved });
    fireEvent.press(await screen.findByTestId('brand-danger-pause'));
    press('brand-pause-confirm-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('brand-danger-pause')).toHaveTextContent(/Reactivate/i),
    );
    expect(calls(SetMyBrandActiveDocument)[0][1]).toEqual({ id: 'b1', active: false });
    expect(screen.getByTestId('brand-wizard-notice')).toHaveTextContent(/visibility updated/i);
  });

  it('deletes a draft outright, after a refusal is shown', async () => {
    handlers.set(DeleteMyBrandDocument, fail('Has products'));
    open({ id: 'b1' }, { brand_name: '' });
    fireEvent.press(await screen.findByTestId('brand-danger-delete'));
    expect(screen.queryByTestId('brand-danger-pause')).toBeNull();
    press('brand-delete-confirm-cancel');
    press('brand-danger-delete');
    press('brand-delete-confirm-confirm');
    expect(await screen.findByTestId('brand-wizard-notice')).toHaveTextContent(/Has products/);
    handlers.set(DeleteMyBrandDocument, () => ({ deleteMyEcommBrand: true }));
    if (!screen.queryByTestId('brand-delete-confirm-confirm')) press('brand-danger-delete');
    press('brand-delete-confirm-confirm');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('BrandList'));
  });

  it('asks for an approved brand’s deletion by request', async () => {
    handlers.set(CatalogDeletionPreviewDocument, () => ({
      catalogDeletionPreview: {
        kind: CatalogDeletionKind.Brand,
        window: { earliest: '2026-12-10', latest: '2027-01-10' },
        impact: { open_orders: 0, open_returns: 0, orders: [], products: [] },
      },
    }));
    handlers.set(RequestCatalogDeletionDocument, () => ({
      requestCatalogDeletion: { id: 'd1' },
    }));
    open({ id: 'b1' }, { status: EcommBrandStatus.Approved });
    fireEvent.press(await screen.findByTestId('brand-danger-delete'));
    expect(await screen.findByTestId('deletion-request-sheet')).toBeTruthy();
    fireEvent.press(await screen.findByTestId('deletion-request-cancel'));
    await gone('deletion-request-sheet');
    press('brand-danger-delete');
    fireEvent.press(await screen.findByTestId('deletion-request-submit'));
    expect(await screen.findByTestId('brand-wizard-notice')).toBeTruthy();
    expect(calls(RequestCatalogDeletionDocument)).toHaveLength(1);
  });
});
