import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';

import * as docs from '@/graphql/profile';
import { CrmAppLocalesDocument, CrmAppNamespaceTranslationsDocument } from '@/graphql/localization';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { useAuthStore } from '@/stores/auth.store';
import { useLocaleStore } from '@/stores/locale.store';
import { renderWithTheme } from '@/test-utils';
import { ProfileScreen } from '../profile/ProfileScreen';

/** Profile: who is signed in, and the Profile tab (photo, name, bio, links, privacy, language, roles). */
jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));
const mockNavigate = jest.fn();
let mockParams: { tab?: string } | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: mockParams }),
}));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };

const me = {
  user_id: 'u1',
  first_name: 'Asha',
  last_name: 'Rao',
  email: 'asha@duncit.com',
  profile_photo: null as string | null,
  roles: ['CRM_MANAGER', 'HR_MANAGER'],
  bio: 'Runs the Lucknow desk',
  profile_visibility: 'PUBLIC',
  profile_links: [{ label: 'LinkedIn', url: 'https://linkedin.com/in/asha' }],
};
const PORTALS = [
  {
    key: 'crm',
    name: 'CRM',
    url: 'https://crm.duncit.com/',
    has_access: true,
    required_roles: ['CRM_MANAGER'],
  },
  {
    key: 'hr',
    name: 'HR',
    url: 'https://hr.duncit.com/',
    has_access: false,
    required_roles: ['HR_MANAGER'],
  },
];
const LOCALES = [
  { code: 'en-IN', label: 'English', english_label: 'English', is_rtl: false, is_default: true },
  { code: 'hi-IN', label: 'हिन्दी', english_label: 'Hindi', is_rtl: false, is_default: false },
];

type Answer = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Answer>;
const serve = (doc: unknown, answer: Answer) => answers.set(doc, answer);
const fail =
  (message: string): Answer =>
  () => {
    throw new Error(message);
  };
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const varsOf = (doc: unknown) => callsTo(doc).map(([, vars]) => vars);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockParams = undefined;
  answers = new Map<unknown, Answer>([
    [docs.CrmAppMyProfileDetailsDocument, () => ({ me })],
    [docs.CrmAppFeatureFlagsDocument, () => ({ publicFeatureFlags: [] })],
    [docs.CrmAppMyPortalAccessDocument, () => ({ myPortalAccess: PORTALS })],
    [
      docs.CrmAppUpdateMyProfileDocument,
      () => ({ updateMyProfile: { first_name: 'Asha', last_name: 'R' } }),
    ],
    [docs.CrmAppSetProfileVisibilityDocument, () => ({ updateMyProfileVisibility: {} })],
    [docs.CrmAppSetMyLocaleDocument, () => ({ setMyLocale: {} })],
    [CrmAppLocalesDocument, () => ({ publicLocales: LOCALES })],
    [CrmAppNamespaceTranslationsDocument, () => ({ publicTranslations: [] })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected request');
    return answer(vars);
  });
  useLocaleStore.setState({ locale: 'en-IN', isRtl: false, locales: [], catalogue: {} });
  useAuthStore.setState({
    user: {
      user_id: 'u1',
      first_name: 'Asha',
      last_name: 'Rao',
      email: 'asha@duncit.com',
      roles: ['CRM_MANAGER'],
    },
  });
});

const open = async () => {
  renderWithTheme(<ProfileScreen />);
  await screen.findByTestId('profile-about', {}, WAIT);
};

describe('who is signed in', () => {
  it('names the account and the app, with initials until there is a photo', async () => {
    await open();
    const card = within(screen.getByTestId('profile-identity'));
    expect(card.getByText('Asha Rao')).toBeOnTheScreen();
    expect(card.getByText('asha@duncit.com')).toBeOnTheScreen();
    expect(card.getByText('Signed in to Duncit CRM')).toBeOnTheScreen();
    expect(
      screen.getByTestId('profile-photo-initials', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('shows the photo when there is one', async () => {
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({
      me: { ...me, profile_photo: 'https://ik.imagekit.io/a.png' },
    }));
    await open();
    const photo = screen.getByTestId('profile-photo-image', { includeHiddenElements: true });
    expect(photo.props.source).toEqual({ uri: 'https://ik.imagekit.io/a.png' });
  });

  it('logs out after asking', async () => {
    const signOut = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signOut });
    await open();
    fireEvent.press(screen.getByTestId('profile-logout'));
    fireEvent.press(screen.getByTestId('profile-logout-confirm-cancel'));
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('profile-logout'));
    fireEvent.press(screen.getByTestId('profile-logout-confirm-confirm'));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });

  it('opens on the tab a link names, and links to the AI usage screen', async () => {
    mockParams = { tab: 'ai-usage' };
    renderWithTheme(<ProfileScreen />);
    await act(async () => undefined);
    fireEvent.press(screen.getByTestId('profile-ai-usage'));
    expect(mockNavigate).toHaveBeenCalledWith('AiUsage');
  });
});

describe('when the details cannot be read', () => {
  it('still says who is signed in and which roles they hold, and tries again', async () => {
    serve(docs.CrmAppMyProfileDetailsDocument, fail('offline'));
    renderWithTheme(<ProfileScreen />);
    expect(
      await screen.findByText('Could not load your profile details.', {}, WAIT),
    ).toBeOnTheScreen();
    expect(screen.getByText('Asha Rao')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-role-CRM_MANAGER')).toBeOnTheScreen();
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({ me }));
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('profile-about', {}, WAIT)).toBeOnTheScreen();
  });
});

describe('About you', () => {
  it('shows the bio and links, and opens a link', async () => {
    await open();
    expect(screen.getByTestId('profile-bio')).toHaveTextContent('Runs the Lucknow desk');
    fireEvent.press(screen.getByLabelText('LinkedIn'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://linkedin.com/in/asha');
  });

  it('says when there is no bio and no link', async () => {
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({
      me: { ...me, bio: null, profile_links: [] },
    }));
    await open();
    expect(screen.getByTestId('profile-bio')).toHaveTextContent('No bio yet.');
    expect(screen.getByText('No links added.')).toBeOnTheScreen();
  });

  it('saves an edit, without blank links, and shows the new name everywhere', async () => {
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.changeText(screen.getByTestId('field-last_name'), 'R');
    fireEvent.press(screen.getByTestId('profile-link-add'));
    fireEvent.press(screen.getByTestId('account-edit-submit'));
    expect(await screen.findByTestId('profile-saved', {}, WAIT)).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppUpdateMyProfileDocument)).toEqual([
      {
        input: {
          first_name: 'Asha',
          last_name: 'R',
          bio: 'Runs the Lucknow desk',
          profile_photo: null,
          profile_links: me.profile_links,
        },
      },
    ]);
    expect(useAuthStore.getState().user?.last_name).toBe('R');
    expect(callsTo(docs.CrmAppMyProfileDetailsDocument)).toHaveLength(2);
    expect(screen.queryByTestId('profile-details-form')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-saved-close'));
    expect(screen.queryByTestId('profile-saved')).toBeNull();
  });

  it('refuses a blank first name and a half-filled link, and sends nothing', async () => {
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.changeText(screen.getByTestId('field-first_name'), ' ');
    fireEvent.changeText(screen.getByTestId('profile-link-url-0'), 'not a link');
    fireEvent.press(screen.getByTestId('account-edit-submit'));
    expect(await screen.findByText('First name is required', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid URL')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppUpdateMyProfileDocument)).toHaveLength(0);
  });

  it('removes a link, stops at five, and lets go of an edit', async () => {
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.press(screen.getByTestId('profile-link-remove-0'));
    expect(screen.queryByTestId('profile-link-0')).toBeNull();
    for (let i = 0; i < 5; i += 1) fireEvent.press(screen.getByTestId('profile-link-add'));
    expect(screen.queryByTestId('profile-link-add')).toBeNull();
    fireEvent.press(screen.getByTestId('account-edit-cancel'));
    expect(screen.getByTestId('profile-bio')).toBeOnTheScreen();
  });

  it('keeps the form open with the reason when the save fails', async () => {
    serve(docs.CrmAppUpdateMyProfileDocument, fail('That name is not allowed'));
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.press(screen.getByTestId('account-edit-submit'));
    expect(await screen.findByTestId('account-edit-error', {}, WAIT)).toHaveTextContent(
      'That name is not allowed',
    );
    expect(screen.getByTestId('profile-details-form')).toBeOnTheScreen();
  });
});

describe('the photo', () => {
  const pick = launchImageLibraryAsync as jest.Mock;
  const picked = {
    canceled: false,
    assets: [{ uri: 'file:///me.jpg', fileName: 'me.jpg', mimeType: 'image/jpeg' }],
  };

  it('uploads the picked photo and saves its address', async () => {
    pick.mockResolvedValueOnce(picked);
    (uploadFile as jest.Mock).mockResolvedValueOnce('https://ik.imagekit.io/me.jpg');
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.press(screen.getByTestId('profile-photo-upload'));
    expect(await screen.findByTestId('profile-photo-remove', {}, WAIT)).toBeOnTheScreen();
    expect(uploadFile).toHaveBeenCalledWith(
      { uri: 'file:///me.jpg', name: 'me.jpg', type: 'image/jpeg' },
      '/users',
    );
    fireEvent.press(screen.getByTestId('account-edit-submit'));
    await waitFor(() => expect(callsTo(docs.CrmAppUpdateMyProfileDocument)).toHaveLength(1));
    expect(varsOf(docs.CrmAppUpdateMyProfileDocument)[0].input.profile_photo).toBe(
      'https://ik.imagekit.io/me.jpg',
    );
  });

  it('removes the photo, and changes nothing when the picker is closed', async () => {
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({
      me: { ...me, profile_photo: 'https://ik.imagekit.io/a.png' },
    }));
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.press(screen.getByTestId('profile-photo-upload'));
    await waitFor(() => expect(pick).toHaveBeenCalledTimes(1));
    expect(uploadFile).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('profile-photo-remove'));
    fireEvent.press(screen.getByTestId('account-edit-submit'));
    await waitFor(() => expect(callsTo(docs.CrmAppUpdateMyProfileDocument)).toHaveLength(1));
    expect(varsOf(docs.CrmAppUpdateMyProfileDocument)[0].input.profile_photo).toBeNull();
  });

  it('says why a photo was not uploaded', async () => {
    pick.mockResolvedValueOnce(picked);
    (uploadFile as jest.Mock).mockRejectedValueOnce(new Error('The file is too large'));
    await open();
    fireEvent.press(screen.getByTestId('account-edit'));
    fireEvent.press(screen.getByTestId('profile-photo-upload'));
    expect(await screen.findByTestId('profile-photo-error', {}, WAIT)).toHaveTextContent(
      'The file is too large',
    );
  });
});

describe('privacy', () => {
  it('makes the profile private and reads it again', async () => {
    let visibility = 'PUBLIC';
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({
      me: { ...me, profile_visibility: visibility },
    }));
    serve(docs.CrmAppSetProfileVisibilityDocument, (vars) => {
      visibility = String(vars.visibility);
      return { updateMyProfileVisibility: {} };
    });
    await open();
    expect(screen.getByTestId('profile-private-switch')).not.toBeChecked();
    fireEvent.press(screen.getByTestId('profile-private-switch'));
    await waitFor(() => expect(screen.getByTestId('profile-private-switch')).toBeChecked());
    fireEvent.press(screen.getByTestId('profile-private-switch'));
    await waitFor(() => expect(screen.getByTestId('profile-private-switch')).not.toBeChecked());
    expect(varsOf(docs.CrmAppSetProfileVisibilityDocument)).toEqual([
      { visibility: 'PRIVATE' },
      { visibility: 'PUBLIC' },
    ]);
  });

  it('keeps the switch as it was and says why when it cannot be changed', async () => {
    serve(docs.CrmAppSetProfileVisibilityDocument, fail('Try later'));
    await open();
    fireEvent.press(screen.getByTestId('profile-private-switch'));
    expect(await screen.findByTestId('profile-visibility-error', {}, WAIT)).toHaveTextContent(
      'Try later',
    );
    expect(screen.getByTestId('profile-private-switch')).not.toBeChecked();
  });
});

describe('language', () => {
  const flagOn = () => ({ publicFeatureFlags: [{ key: 'language_preference', enabled: true }] });

  it('is not offered while the flag is off, or with one language', async () => {
    useLocaleStore.setState({ locales: LOCALES });
    await open();
    expect(screen.queryByTestId('profile-language')).toBeNull();
  });

  it('is not offered with one language, even with the flag on', async () => {
    serve(docs.CrmAppFeatureFlagsDocument, flagOn);
    useLocaleStore.setState({ locales: LOCALES.slice(0, 1) });
    await open();
    await waitFor(() => expect(callsTo(docs.CrmAppFeatureFlagsDocument)).toHaveLength(1));
    expect(screen.queryByTestId('profile-language')).toBeNull();
  });

  it('switches the app at once, then keeps the choice on the account', async () => {
    serve(docs.CrmAppFeatureFlagsDocument, flagOn);
    serve(CrmAppNamespaceTranslationsDocument, () => ({
      publicTranslations: [{ key: 'mweb.common.language', value: 'भाषा' }],
    }));
    useLocaleStore.setState({ locales: LOCALES });
    await open();
    fireEvent.press(await screen.findByTestId('profile-language-picker', {}, WAIT));
    expect(screen.getByText('हिन्दी (Hindi)')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-language-picker-hi-IN'));
    expect((await screen.findAllByText('भाषा', {}, WAIT)).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(varsOf(docs.CrmAppSetMyLocaleDocument)).toEqual([{ locale: 'hi-IN' }]),
    );
    expect(await screen.findByText('Language updated', {}, WAIT)).toBeOnTheScreen();
    expect(useLocaleStore.getState().locale).toBe('hi-IN');
    expect(useAuthStore.getState().user?.locale).toBe('hi-IN');
  });

  it('stays in the new language and says so when the account could not be saved', async () => {
    serve(docs.CrmAppFeatureFlagsDocument, flagOn);
    serve(docs.CrmAppSetMyLocaleDocument, fail('Could not reach the server'));
    useLocaleStore.setState({ locales: LOCALES });
    await open();
    fireEvent.press(await screen.findByTestId('profile-language-picker', {}, WAIT));
    fireEvent.press(screen.getByTestId('profile-language-picker-hi-IN'));
    expect(await screen.findByTestId('language-error', {}, WAIT)).toHaveTextContent(
      'Could not reach the server',
    );
    expect(useLocaleStore.getState().locale).toBe('hi-IN');
    expect(useAuthStore.getState().user?.locale).toBeUndefined();
  });
});

describe('access roles', () => {
  it('lists each role with the consoles it opens, and opens one in the browser', async () => {
    await open();
    expect(
      within(screen.getByTestId('profile-role-CRM_MANAGER')).getByText('Crm Manager'),
    ).toBeOnTheScreen();
    // HR refuses this account, so its role opens nothing.
    expect(
      await within(screen.getByTestId('profile-role-HR_MANAGER')).findByText(
        'No portal link for this role.',
      ),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('profile-role-CRM_MANAGER-crm')));
    expect(Linking.openURL).toHaveBeenCalledWith('https://crm.duncit.com/');
  });

  it('says when no role is held, and when the consoles could not be read', async () => {
    serve(docs.CrmAppMyProfileDetailsDocument, () => ({ me: { ...me, roles: [] } }));
    serve(docs.CrmAppMyPortalAccessDocument, fail('offline'));
    await open();
    const card = within(screen.getByTestId('profile-roles'));
    expect(card.getByText('No roles assigned.')).toBeOnTheScreen();
    expect(
      await card.findByText('Could not load the portal list. Please try again.', {}, WAIT),
    ).toBeOnTheScreen();
  });
});
