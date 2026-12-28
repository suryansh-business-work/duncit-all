import { useState } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { RichTextField } from '../RichTextField';

const mockInject = jest.fn();
jest.mock('react-native-webview', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WebView: ({ ref, ...props }: { ref: React.Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return React.createElement(View, props);
    },
  };
});

const mockUpload = {
  uploading: false,
  error: undefined as string | undefined,
  pending: null as unknown,
  stage: 'processing',
  progress: null,
  pick: jest.fn().mockResolvedValue(undefined),
  confirm: jest.fn(),
  cancel: jest.fn(),
};
let mockUploaded: (url: string) => void;
const mockFolder = jest.fn();
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (folder: string, onUploaded: (url: string) => void) => {
    mockFolder(folder);
    mockUploaded = onUploaded;
    return mockUpload;
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/components/media-crop/MediaCropDialog', () => ({ MediaCropDialog: () => null }));

const page = () => screen.getByTestId('terms-page');
const send = (message: object) =>
  fireEvent(page(), 'message', { nativeEvent: { data: JSON.stringify(message) } });
const state = (over = {}) => ({
  type: 'state',
  active: {},
  link: '',
  canUndo: false,
  canRedo: false,
  ...over,
});

let view: ReturnType<typeof renderWithProviders>;
let setOutside: (html: string) => void;
function Host({ onChange, ...rest }: { onChange: jest.Mock; error?: string }) {
  const [value, setValue] = useState('<p>old</p>');
  setOutside = setValue;
  return (
    <RichTextField
      testID="terms"
      label="Your terms"
      hint="Shown to guests"
      imageFolder="/venues"
      value={value}
      onChange={(html) => {
        onChange(html);
        setValue(html);
      }}
      {...rest}
    />
  );
}
const renderField = (props = {}) => {
  const onChange = jest.fn();
  view = renderWithProviders(<Host onChange={onChange} {...props} />);
  return onChange;
};

beforeEach(() => {
  mockInject.mockClear();
  mockUpload.pick.mockClear();
  Object.assign(mockUpload, { uploading: false, error: undefined, pending: null });
});

describe('RichTextField', () => {
  it('opens on the stored text, under its label and hint', () => {
    renderField();
    expect(page().props.source.html).toContain(String.raw`"\u003cp>old\u003c/p>"`);
    expect(screen.getByText('Your terms')).toBeOnTheScreen();
    expect(screen.getByText('Shown to guests')).toBeOnTheScreen();
    expect(mockFolder).toHaveBeenLastCalledWith('/venues');
  });

  it('passes on what is typed without reloading or rewriting the page', () => {
    const onChange = renderField();
    const source = page().props.source;
    send({ type: 'change', html: '<p>new</p>' });
    expect(onChange).toHaveBeenCalledWith('<p>new</p>');
    expect(page().props.source).toBe(source);
    expect(mockInject).not.toHaveBeenCalled();
  });

  it('writes a value changed from outside into the page', () => {
    renderField();
    act(() => setOutside('<p>reset</p>'));
    expect(mockInject).toHaveBeenCalledWith('window.duncitEditor.setHtml("<p>reset</p>"); true;');
  });

  it('grows with the text between its smallest and largest height', () => {
    renderField();
    const height = () => page().props.style.height;
    expect(height()).toBe(140);
    send({ type: 'height', height: 260 });
    expect(height()).toBe(260);
    send({ type: 'height', height: 5000 });
    expect(height()).toBe(420);
    send({ type: 'height', height: 10 });
    expect(height()).toBe(140);
  });

  it('ignores a message that is not the editor’s', () => {
    const onChange = renderField();
    fireEvent(page(), 'message', { nativeEvent: { data: 'noise' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('terms-bold').props['aria-pressed']).toBe(false);
  });

  it.each([
    'bold',
    'italic',
    'underline',
    'strike',
    'heading',
    'bulletList',
    'numberedList',
    'quote',
    'clearFormatting',
  ])('runs %s from its button', (name) => {
    renderField();
    fireEvent.press(screen.getByTestId(`terms-${name}`));
    expect(mockInject).toHaveBeenCalledWith(`window.duncitEditor.run("${name}"); true;`);
  });

  it('offers undo, redo and remove link only when there is something to act on', () => {
    renderField();
    for (const name of ['undo', 'redo', 'removeLink']) {
      fireEvent.press(screen.getByTestId(`terms-${name}`));
    }
    expect(mockInject).not.toHaveBeenCalled();

    send(state({ active: { bold: true }, link: 'https://x.in', canUndo: true, canRedo: true }));
    expect(screen.getByTestId('terms-bold').props['aria-pressed']).toBe(true);
    for (const name of ['undo', 'redo', 'removeLink']) {
      fireEvent.press(screen.getByTestId(`terms-${name}`));
      expect(mockInject).toHaveBeenLastCalledWith(`window.duncitEditor.run("${name}"); true;`);
    }
  });

  it('adds a link only once its address is complete', async () => {
    renderField();
    fireEvent.press(screen.getByTestId('terms-addLink'));
    fireEvent.changeText(screen.getByTestId('field-link_url'), 'duncit.com');
    fireEvent.press(screen.getByTestId('terms-link-apply'));
    await waitFor(() => expect(screen.getByTestId('link_url-error')).toBeOnTheScreen());
    expect(mockInject).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('field-link_url'), ' https://duncit.com ');
    fireEvent(screen.getByTestId('field-link_url'), 'submitEditing');
    await waitFor(() =>
      expect(mockInject).toHaveBeenCalledWith(
        'window.duncitEditor.link("https://duncit.com"); true;',
      ),
    );
    expect(screen.queryByTestId('field-link_url')).toBeNull();
  });

  it('opens the link dialog on the link under the cursor, and leaves it alone on Cancel', () => {
    renderField();
    send(state({ link: 'https://x.in' }));
    fireEvent.press(screen.getByTestId('terms-addLink'));
    expect(screen.getByTestId('field-link_url').props.value).toBe('https://x.in');
    fireEvent.press(screen.getByTestId('terms-link-cancel'));
    expect(screen.queryByTestId('field-link_url')).toBeNull();
    expect(mockInject).not.toHaveBeenCalled();
  });

  it('picks one photo and puts the uploaded picture in the text', () => {
    renderField();
    fireEvent.press(screen.getByTestId('terms-image'));
    expect(mockUpload.pick).toHaveBeenCalledWith(1, ['images']);
    act(() => mockUploaded('https://x/a.jpg'));
    expect(mockInject).toHaveBeenCalledWith('window.duncitEditor.image("https://x/a.jpg"); true;');
  });

  it('waits while a picture uploads', () => {
    mockUpload.uploading = true;
    renderField();
    expect(screen.getByLabelText('Uploading picture…')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('terms-image'));
    expect(mockUpload.pick).not.toHaveBeenCalled();
  });

  it('says when a picture failed, unless the crop sheet is still showing why', () => {
    mockUpload.error = 'boom';
    renderField();
    expect(
      screen.getByText('That picture could not be uploaded. Please try again.'),
    ).toBeOnTheScreen();
    view.unmount();
    mockUpload.pending = {};
    renderField();
    expect(screen.queryByTestId('terms-error')).toBeNull();
  });

  it('shows the form’s own error first', () => {
    mockUpload.error = 'boom';
    renderField({ error: 'Too long' });
    expect(screen.getByText('Too long')).toBeOnTheScreen();
  });

  it('never follows a link out of the editor', () => {
    renderField();
    const allows = page().props.onShouldStartLoadWithRequest;
    expect(allows({ url: 'about:blank' })).toBe(true);
    expect(allows({ url: 'https://x.in' })).toBe(false);
  });
});
