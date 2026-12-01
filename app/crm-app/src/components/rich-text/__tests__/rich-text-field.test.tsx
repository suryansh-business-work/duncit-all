import { useForm, useWatch } from 'react-hook-form';
import { Text } from 'tamagui';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { logs } from '@duncit/logs';

import { CrmAppImproveRichTextDocument } from '@/graphql/richText';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { renderWithTheme } from '@/test-utils';
import { EMPTY_EDITOR_STATE, type EditorCommand, type EditorState } from '../editorProtocol';
import { RichTextField } from '../RichTextField';
import type { RenderMentions } from '../RichTextEditorModal';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));

/** The rich-text field: a preview that opens the editor, whose page and toolbar drive each other. */

const request = gqlRequest as jest.Mock;
const upload = uploadFile as jest.Mock;
const pickImage = ImagePicker.launchImageLibraryAsync as jest.Mock;
const { __injected: injected } = jest.requireMock('react-native-webview') as {
  __injected: jest.Mock;
};
const onValue = jest.fn();

interface FormProps {
  initial?: string;
  renderMentions?: RenderMentions;
}

function Form({ initial = '', renderMentions }: Readonly<FormProps>) {
  const { control, handleSubmit } = useForm({ defaultValues: { body: initial } });
  onValue(useWatch({ control, name: 'body' }));
  return (
    <>
      <RichTextField
        control={control}
        name="body"
        label="Message"
        aiContext="CRM lead email"
        renderMentions={renderMentions}
        testID="body"
      />
      <Text onPress={handleSubmit(() => undefined)}>save</Text>
    </>
  );
}

const open = async (props: FormProps = {}) => {
  const view = renderWithTheme(<Form {...props} />);
  fireEvent.press(screen.getByTestId('body'));
  await screen.findByTestId('body-editor-editor');
  return view;
};
const page = () => screen.getByTestId('body-editor-editor');
const say = (message: unknown) =>
  fireEvent(page(), 'message', { nativeEvent: { data: JSON.stringify(message) } });
const inState = (state: Partial<EditorState>) =>
  say({ type: 'state', state: { ...EMPTY_EDITOR_STATE, ...state } });
/** The commands sent to the page, in order. */
const commands = (): EditorCommand[] =>
  injected.mock.calls.map(([script]: [string]) =>
    JSON.parse(script.slice(script.indexOf('run(') + 'run('.length, script.lastIndexOf(');'))),
  );
const value = () => onValue.mock.calls.at(-1)?.[0];

beforeEach(() => {
  jest.clearAllMocks();
  upload.mockResolvedValue('https://ik.imagekit.io/x/turf.png');
});

describe('RichTextField', () => {
  it('shows the placeholder, then the text as it reads, and opens the editor on a tap', async () => {
    await open();
    expect(screen.getByLabelText('Message: Start writing…')).toBeOnTheScreen();
    say({ type: 'change', html: '<p>Hi <b>there</b></p>' });
    expect(value()).toBe('<p>Hi <b>there</b></p>');
    fireEvent.press(screen.getByTestId('body-editor-done'));
    expect(screen.queryByTestId('body-editor')).toBeNull();
    expect(screen.getByTestId('body-preview')).toBeOnTheScreen();
    expect(screen.getByLabelText('Message: Hi there')).toBeOnTheScreen();
  });

  it('keeps the stored body untouched until something in it is edited', async () => {
    const stored = "<p style='color: red' data-x=1>Hi</p>";
    await open({ initial: stored });
    say({ type: 'ready' });
    inState({ bold: true });
    fireEvent.press(screen.getByTestId('body-editor-done'));
    expect(value()).toBe(stored);
  });

  it('opens the page with the body cleaned, its own script and no way to another page', async () => {
    await open({ initial: '<p onclick="x()">Hi</p><script>evil()</script>' });
    const { source, originWhitelist } = page().props as {
      source: { html: string };
      originWhitelist: string[];
    };
    expect(source.html).toContain('Content-Security-Policy');
    expect(source.html).not.toContain('evil()');
    expect(source.html).not.toContain('onclick');
    expect(originWhitelist).toEqual(['about:blank']);
  });

  it('cleans what comes back, and takes a body without content as empty', async () => {
    await open();
    say({ type: 'change', html: '<p onclick="x()">Hi</p><img src="javascript:x">' });
    expect(value()).toBe('<p>Hi</p>');
    say({ type: 'change', html: '<p><br></p>' });
    expect(value()).toBe('');
  });

  it('puts the caret in the page once it is ready, and notes a message it does not understand', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    await open();
    say({ type: 'ready' });
    expect(commands()).toEqual([{ type: 'focus' }]);
    fireEvent(page(), 'message', { nativeEvent: { data: 'gibberish' } });
    expect(warn).toHaveBeenCalledWith('crm-app/useRichTextEditor', 'message', {
      reason: 'not understood',
    });
    // What the page itself wrote is never sent back to it.
    say({ type: 'change', html: '<p>typed</p>' });
    expect(commands()).toHaveLength(1);
  });
});

describe('toolbar', () => {
  it('sends each formatting command, in the portal editor’s order', async () => {
    await open();
    inState({ link: 'https://a.co', undo: true, redo: true });
    const marks = [
      'bold',
      'italic',
      'underline',
      'strike',
      'heading',
      'bulletList',
      'numberedList',
      'quote',
      'unlink',
      'clear',
      'undo',
      'redo',
    ];
    marks.forEach((mark) => fireEvent.press(screen.getByTestId(`rich-text-${mark}`)));
    expect(commands()).toEqual(marks.map((type) => ({ type })));
  });

  it('announces what the caret is in, and turns off what cannot be done', async () => {
    await open();
    expect(screen.getByLabelText('Remove link')).toBeDisabled();
    expect(screen.getByLabelText('Undo')).toBeDisabled();
    inState({ bold: true, link: 'https://a.co', undo: true });
    expect(screen.getByLabelText('Bold')).toBeSelected();
    expect(screen.getByLabelText('Italic')).not.toBeSelected();
    expect(screen.getByLabelText('Add link')).toBeSelected();
    expect(screen.getByLabelText('Remove link')).toBeEnabled();
    expect(screen.getByLabelText('Undo')).toBeEnabled();
    expect(screen.getByLabelText('Redo')).toBeDisabled();
  });

  it('adds a link only when it is a complete address', async () => {
    await open();
    inState({ link: 'https://old.co' });
    fireEvent.press(screen.getByTestId('rich-text-link'));
    expect(screen.getByTestId('rich-text-link-url').props.value).toBe('https://old.co');
    fireEvent.changeText(screen.getByTestId('rich-text-link-url'), 'duncit.com');
    await act(async () => fireEvent.press(screen.getByTestId('rich-text-link-dialog-submit')));
    expect(screen.getByTestId('rich-text-link-url-error')).toHaveTextContent(
      'Use a complete http, https, mailto or tel URL.',
    );
    expect(commands()).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('rich-text-link-url'), ' https://duncit.com ');
    await act(async () => fireEvent.press(screen.getByTestId('rich-text-link-dialog-submit')));
    expect(commands()).toEqual([{ type: 'link', url: 'https://duncit.com' }]);
    expect(screen.queryByTestId('rich-text-link-dialog')).toBeNull();
    fireEvent.press(screen.getByTestId('rich-text-link'));
    fireEvent.press(screen.getByTestId('rich-text-link-dialog-cancel'));
    expect(screen.queryByTestId('rich-text-link-dialog')).toBeNull();
  });

  it('offers the ten table actions, only Insert outside a table', async () => {
    await open();
    fireEvent.press(screen.getByTestId('rich-text-table-menu'));
    fireEvent.press(screen.getByTestId('rich-text-table-sheet-deleteRow'));
    expect(commands()).toHaveLength(0);
    fireEvent.press(screen.getByTestId('rich-text-table-sheet-insert'));
    expect(commands()).toEqual([{ type: 'table', action: 'insert' }]);
    inState({ table: true });
    expect(screen.getByLabelText('Table')).toBeSelected();
    const actions = [
      'addRowBefore',
      'addRowAfter',
      'deleteRow',
      'addColumnBefore',
      'addColumnAfter',
      'deleteColumn',
      'toggleHeaderRow',
      'mergeOrSplit',
      'remove',
    ];
    actions.forEach((action) => {
      fireEvent.press(screen.getByTestId('rich-text-table-menu'));
      fireEvent.press(screen.getByTestId(`rich-text-table-sheet-${action}`));
    });
    expect(commands().slice(1)).toEqual(actions.map((action) => ({ type: 'table', action })));
    fireEvent.press(screen.getByTestId('rich-text-table-menu'));
    fireEvent.press(screen.getByTestId('rich-text-table-sheet-cancel'));
    expect(screen.queryByTestId('rich-text-table-sheet')).toBeNull();
  });
});

describe('pictures', () => {
  const asset = { uri: 'file:///p/turf.png', fileName: 'turf.png', mimeType: 'image/png' };
  const press = () =>
    act(async () => fireEvent.press(screen.getByTestId('rich-text-image-button')));

  it('uploads the picture first and puts it in second', async () => {
    let finish: (url: string) => void = () => undefined;
    upload.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
    );
    pickImage.mockResolvedValueOnce({ canceled: false, assets: [asset] });
    await open();
    await press();
    expect(screen.getByLabelText('Uploading picture…')).toBeBusy();
    expect(commands()).toHaveLength(0);
    await act(async () => finish('https://ik.imagekit.io/x/turf.png'));
    expect(upload).toHaveBeenCalledWith(
      { uri: 'file:///p/turf.png', name: 'turf.png', type: 'image/png' },
      '/rich-text',
    );
    expect(commands()).toEqual([
      { type: 'image', src: 'https://ik.imagekit.io/x/turf.png', alt: 'turf.png' },
    ]);
    expect(screen.getByLabelText('Insert picture')).toBeOnTheScreen();
  });

  it('names a picture the library gave no details for', async () => {
    pickImage.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///p/IMG_1' }] });
    await open();
    await press();
    expect(upload).toHaveBeenCalledWith(
      { uri: 'file:///p/IMG_1', name: 'IMG_1', type: 'image/jpeg' },
      '/rich-text',
    );
  });

  it('puts in nothing when the person backs out, and says when the upload fails', async () => {
    jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    await open();
    await press();
    expect(upload).not.toHaveBeenCalled();
    pickImage.mockResolvedValueOnce({ canceled: false, assets: [asset] });
    upload.mockRejectedValueOnce(new Error('HTTP 500'));
    await press();
    expect(screen.getByTestId('body-editor-error')).toHaveTextContent(
      'That picture could not be uploaded. Please try again.',
      { exact: false },
    );
    expect(commands()).toHaveLength(0);
    fireEvent.press(screen.getByTestId('body-editor-error-close'));
    expect(screen.queryByTestId('body-editor-error')).toBeNull();
  });
});

describe('Improve with AI', () => {
  const improve = () => act(async () => fireEvent.press(screen.getByTestId('body-editor-improve')));

  it('rewrites the text with the portal’s context, cleaned, in the page and the field', async () => {
    request.mockResolvedValueOnce({
      aiImproveRichText: ' <p>Better</p><script>x</script> ',
    });
    await open({ initial: '<p>bad</p>' });
    say({ type: 'ready' });
    await improve();
    expect(request).toHaveBeenCalledWith(CrmAppImproveRichTextDocument, {
      input: { html: '<p>bad</p>', context: 'CRM lead email' },
    });
    expect(value()).toBe('<p>Better</p>');
    expect(commands()).toContainEqual({ type: 'setHtml', html: '<p>Better</p>' });
  });

  it('has nothing to improve in an empty text', async () => {
    await open({ initial: '<p></p>' });
    expect(screen.getByTestId('body-editor-improve')).toBeDisabled();
    await improve();
    expect(request).not.toHaveBeenCalled();
  });

  it('says why when it fails or answers with nothing, and keeps the text', async () => {
    await open({ initial: '<p>mine</p>' });
    request.mockRejectedValueOnce(new Error('AI limit reached'));
    await improve();
    expect(screen.getByTestId('body-editor-error')).toHaveTextContent('AI limit reached', {
      exact: false,
    });
    request.mockResolvedValueOnce({ aiImproveRichText: '<p></p>' });
    await improve();
    expect(screen.getByTestId('body-editor-error')).toHaveTextContent(
      'AI could not improve this text. Please try again.',
      { exact: false },
    );
    expect(value()).toBe('<p>mine</p>');
  });

  it('drops an answer that comes after the editor closed', async () => {
    let finish: (answer: object) => void = () => undefined;
    request.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await open({ initial: '<p>mine</p>' });
    await improve();
    fireEvent.press(screen.getByTestId('body-editor-done'));
    await act(async () => finish({ aiImproveRichText: '<p>late</p>' }));
    expect(value()).toBe('<p>mine</p>');
  });
});

describe('mentions', () => {
  const renderMentions: RenderMentions = (query, pick) => (
    <Text onPress={() => pick({ id: 'u1', label: 'Asha' })}>{`people for "${query}"`}</Text>
  );

  it('offers people for what is typed after "@", and puts the picked one in the text', async () => {
    await open({ renderMentions });
    expect(screen.queryByText(/people for/)).toBeNull();
    say({ type: 'mention', query: 'As' });
    fireEvent.press(await screen.findByText('people for "As"'));
    expect(commands()).toEqual([{ type: 'mention', id: 'u1', label: 'Asha' }]);
    say({ type: 'mention', query: null });
    await waitFor(() => expect(screen.queryByText(/people for/)).toBeNull());
  });

  it('is off where nobody can be mentioned', async () => {
    await open();
    say({ type: 'mention', query: 'As' });
    expect(screen.queryByText(/people for/)).toBeNull();
  });
});
