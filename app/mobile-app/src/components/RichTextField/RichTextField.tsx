import { useEffect, useMemo, useRef, useState } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { YStack } from 'tamagui';

import { FIELD_RADIUS, Field } from '@/components/Field';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';

import { buildEditorPage, editorCall, IDLE_STATE, readEditorMessage } from './editorPage';
import { RichTextLinkDialog } from './RichTextLinkDialog';
import { RichTextToolbar } from './RichTextToolbar';

interface Props {
  testID: string;
  label: string;
  /** The stored HTML; '' when nothing is written. */
  value: string;
  onChange: (html: string) => void;
  /** Where a picture put into the text is stored. */
  imageFolder: string;
  hint?: string;
  error?: string;
  required?: boolean;
  placeholder?: string;
  minHeight?: number;
}

/** Past this the text scrolls inside the box, so the page around it stays reachable. */
const MAX_HEIGHT = 420;

/** Nothing may navigate the editor away: a link in the text is edited, not followed. */
const staysOnPage = ({ url }: { url: string }) => url === 'about:blank';

/**
 * Formatted text on a phone: a toolbar over a page that holds the text. Reads
 * and writes the same HTML as the web's DuncitRichTextInput, so either side can
 * edit what the other wrote.
 */
export function RichTextField({
  testID,
  label,
  value,
  onChange,
  imageFolder,
  hint,
  error,
  required,
  placeholder,
  minHeight = 140,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color, muted, surface, accent, borderColor } = useThemeColors();
  const settings = useUploadSettings();
  const page = useRef<WebView>(null);
  /** What the page holds now, so only a change from outside is written into it. */
  const shown = useRef(value);
  const [state, setState] = useState(IDLE_STATE);
  const [height, setHeight] = useState(minHeight);
  const [linking, setLinking] = useState(false);

  const call = (...args: Parameters<typeof editorCall>) =>
    page.current?.injectJavaScript(editorCall(...args));
  const upload = useMediaUpload(imageFolder, (url) => call('image', url));

  const hintText = placeholder ?? t('shell.richText.placeholder');
  // Rebuilt for a new theme or language only: typing must never reload the page.
  const source = useMemo(
    () => ({
      html: buildEditorPage({
        html: shown.current,
        label,
        placeholder: hintText,
        minHeight,
        colors: { color, muted, surface, accent, borderColor },
      }),
    }),
    [label, hintText, minHeight, color, muted, surface, accent, borderColor],
  );

  useEffect(() => {
    if (value === shown.current) return;
    shown.current = value;
    page.current?.injectJavaScript(editorCall('setHtml', value));
  }, [value]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = readEditorMessage(event.nativeEvent.data);
    if (message?.type === 'change') {
      shown.current = message.html;
      onChange(message.html);
    } else if (message?.type === 'height') {
      setHeight(Math.min(MAX_HEIGHT, Math.max(minHeight, message.height)));
    } else if (message) {
      setState(message);
    }
  };
  const uploadError = upload.error && !upload.pending ? t('shell.richText.imageFailed') : undefined;

  return (
    <Field
      label={label}
      required={required}
      hint={hint}
      error={error ?? uploadError}
      testID={testID}
    >
      <YStack
        testID={testID}
        borderWidth={1}
        borderColor={error ? '$danger' : '$borderColor'}
        borderRadius={FIELD_RADIUS}
        backgroundColor="$surface"
        overflow="hidden"
      >
        <RichTextToolbar
          testID={testID}
          state={state}
          uploading={upload.uploading}
          onCommand={(command) => call('run', command)}
          onLink={() => setLinking(true)}
          onImage={() => fireAndForget(upload.pick(1, ['images']))}
        />
        <WebView
          ref={page}
          testID={`${testID}-page`}
          source={source}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={staysOnPage}
          onMessage={onMessage}
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          nestedScrollEnabled
          style={{ height, backgroundColor: surface }}
        />
      </YStack>
      {linking ? (
        <RichTextLinkDialog
          testID={testID}
          currentUrl={state.link}
          onClose={() => setLinking(false)}
          onApply={(url) => {
            setLinking(false);
            call('link', url);
          }}
        />
      ) : null}
      <MediaCropDialog
        media={upload.pending}
        settings={settings}
        uploading={upload.uploading}
        stage={upload.stage}
        progress={upload.progress}
        error={upload.error}
        onConfirm={upload.confirm}
        onCancel={upload.cancel}
      />
    </Field>
  );
}
