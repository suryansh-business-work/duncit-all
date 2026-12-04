import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { useClubAutoPodEditor } from '@/hooks/useClubAutoPodEditor';
import { ClubAutoPodEditorScreen } from '@/screens/ClubAutoPodEditorScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { vars?: Record<string, string> }) =>
    opts?.vars ? `${key}:${Object.values(opts.vars).join(',')}` : key;
  return { useTranslation: () => ({ t }) };
});
const mockReplace = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace, goBack: mockGoBack }),
  useRoute: () => ({ params: { clubId: 'c1' } }),
}));
jest.mock('@/hooks/useClubAutoPodEditor', () => ({ useClubAutoPodEditor: jest.fn() }));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({
    title,
    testID,
    children,
  }: {
    title: string;
    testID: string;
    children: unknown;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View testID={testID}>
        <Text testID="screen-title">{title}</Text>
        {children}
      </View>
    );
  },
}));
// The uploaders open device pickers; a text box stands in for what they write.
jest.mock('@/components/create-pod/MediaUploadField', () => ({
  MediaUploadField: ({
    value,
    onChange,
    error,
  }: {
    value: string;
    onChange: (v: string) => void;
    error?: string;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, TextInput, View } = require('react-native');
    return (
      <View>
        <TextInput testID="media" value={value} onChangeText={onChange} />
        {error ? <Text testID="media-error">{error}</Text> : null}
      </View>
    );
  },
}));
jest.mock('@/components/create-pod/ReelUploadField', () => ({ ReelUploadField: () => null }));
jest.mock('@/components/create-pod/product-picker', () => ({
  PodProductsField: ({
    value,
    onChange,
  }: {
    value: unknown[];
    onChange: (v: unknown[]) => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable testID="add-product" onPress={() => onChange([{ product_id: 'p1', quantity: 1 }])}>
        <Text testID="product-count">{value.length}</Text>
      </Pressable>
    );
  },
}));

const editorMock = jest.mocked(useClubAutoPodEditor);
const club = { id: 'c1', club_name: 'Runners', category_id: 'sub-1' };

const baseEditor = (patch: Record<string, unknown> = {}) => ({
  isLoading: false,
  hasError: false,
  notFound: false,
  club,
  products: [],
  busy: false,
  saveError: null,
  submit: jest.fn().mockResolvedValue(true),
  refetch: jest.fn(),
  ...patch,
});

const mount = (editor = baseEditor()) => {
  editorMock.mockReturnValue(editor as unknown as ReturnType<typeof useClubAutoPodEditor>);
  renderWithProviders(<ClubAutoPodEditorScreen />);
  return editor;
};

const fillValid = () => {
  fireEvent.changeText(screen.getByTestId('field-pod_title'), 'Sunday Run');
  fireEvent.changeText(screen.getByTestId('field-pod_description'), 'An easy 5k by the lake');
  fireEvent.changeText(screen.getByTestId('media'), 'https://img.example/a.jpg');
};

beforeEach(() => {
  mockReplace.mockClear();
  mockGoBack.mockClear();
});

describe('ClubAutoPodEditorScreen', () => {
  it('shows a spinner while the club loads', () => {
    mount(baseEditor({ isLoading: true, club: null }));
    expect(screen.getByTestId('club-auto-pod-editor-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-auto-pod-fields')).toBeNull();
  });

  it('offers a retry when the club fails to load', () => {
    const editor = mount(baseEditor({ hasError: true, club: null }));
    expect(screen.getByTestId('club-auto-pod-editor-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-auto-pod-editor-error-retry'));
    expect(editor.refetch).toHaveBeenCalled();
  });

  it('says so when the club cannot be found', () => {
    mount(baseEditor({ notFound: true, club: null }));
    expect(screen.getByTestId('club-auto-pod-editor-not-found')).toHaveTextContent(
      'clubAdmin.editor.notFound',
    );
  });

  it('refuses to open the form for a club with no category, and goes back', () => {
    mount(baseEditor({ club: { ...club, category_id: null } }));
    expect(screen.getByTestId('club-auto-pod-editor-no-category')).toHaveTextContent(
      'mweb.autoPods.clubCategoryMissing',
    );
    expect(screen.queryByTestId('club-auto-pod-fields')).toBeNull();
    fireEvent.press(screen.getByTestId('club-auto-pod-editor-back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('names the club and explains who fills in the rest', () => {
    mount();
    expect(screen.getByTestId('screen-title')).toHaveTextContent('mweb.autoPods.newTitle');
    expect(screen.getByTestId('club-auto-pod-editor-hint')).toHaveTextContent(
      'mweb.autoPods.clubHint:Runners',
    );
    expect(screen.getByTestId('club-auto-pod-submit')).toHaveTextContent('podForm.autoPod.rollOut');
  });

  it('blocks an incomplete template with the field messages', async () => {
    const editor = mount();
    fireEvent.press(screen.getByTestId('club-auto-pod-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('club-auto-pod-editor-fix')).toHaveTextContent(
        'podForm.autoPod.fixErrors',
      ),
    );
    expect(screen.getByTestId('media-error')).toHaveTextContent('podForm.autoPod.mediaRequired');
    expect(editor.submit).not.toHaveBeenCalled();
  });

  it('rolls the template out and opens the Auto Pods queue with a notice', async () => {
    const editor = mount();
    fillValid();
    fireEvent.press(screen.getByTestId('club-auto-pod-submit'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ClubAutoPods', { notice: 'opened' }),
    );
    expect(editor.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        pod_title: 'Sunday Run',
        media_text: 'https://img.example/a.jpg',
        pod_mode: 'PHYSICAL',
      }),
    );
  });

  it('stays on the form and shows why when the save fails', async () => {
    const editor = mount(
      baseEditor({ submit: jest.fn().mockResolvedValue(false), saveError: 'Club is suspended' }),
    );
    expect(screen.getByTestId('club-auto-pod-editor-save-error')).toHaveTextContent(
      'Club is suspended',
    );
    fillValid();
    fireEvent.press(screen.getByTestId('club-auto-pod-submit'));
    await waitFor(() => expect(editor.submit).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows the saving label while the write is in flight', () => {
    mount(baseEditor({ busy: true }));
    // A busy button draws a spinner in place of its words and keeps them as its accessible name.
    const submit = screen.getByTestId('club-auto-pod-submit');
    expect(submit.props['aria-label']).toBe('podForm.autoPod.saving');
    expect(submit.props['aria-busy']).toBe(true);
    expect(screen.getByTestId('club-auto-pod-submit-spinner')).toBeOnTheScreen();
  });

  it('drops products and hides the picker when the pod turns virtual', async () => {
    const editor = mount();
    fireEvent.press(screen.getByTestId('add-product'));
    expect(screen.getByTestId('product-count')).toHaveTextContent('1');

    fireEvent.press(screen.getByTestId('club-auto-pod-mode-VIRTUAL'));
    expect(screen.queryByTestId('add-product')).toBeNull();
    fireEvent.press(screen.getByTestId('club-auto-pod-mode-PHYSICAL'));
    expect(screen.getByTestId('product-count')).toHaveTextContent('0');

    fireEvent.press(screen.getByTestId('club-auto-pod-mode-VIRTUAL'));
    fillValid();
    fireEvent.press(screen.getByTestId('club-auto-pod-submit'));
    await waitFor(() =>
      expect(editor.submit).toHaveBeenCalledWith(
        expect.objectContaining({ pod_mode: 'VIRTUAL', product_requests: [] }),
      ),
    );
  });
});
