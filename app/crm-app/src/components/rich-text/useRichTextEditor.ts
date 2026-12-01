import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';
import { randomUUID } from 'expo-crypto';
import { useTheme } from 'tamagui';
import { logs } from '@duncit/logs';

import { editorDocument, type EditorColors } from './editorDocument';
import {
  commandScript,
  EMPTY_EDITOR_STATE,
  readEditorMessage,
  type EditorCommand,
  type EditorState,
} from './editorProtocol';
import { normalizedRichHtml } from './htmlText';
import { sanitizeHtml } from './sanitizeHtml';

/** What the page falls back on until the theme has answered. */
const UNSET = 'inherit';

/** The theme's colours as the page's stylesheet needs them. */
function useEditorColors(): EditorColors {
  const theme = useTheme();
  const background = theme.background?.val ?? UNSET;
  const ink = theme.color?.val ?? UNSET;
  const muted = theme.muted?.val ?? UNSET;
  const border = theme.borderColor?.val ?? UNSET;
  const soft = theme.soft?.val ?? UNSET;
  const accent = theme.accentText?.val ?? UNSET;
  const accentSoft = theme.primarySoft?.val ?? UNSET;
  return useMemo(
    () => ({ background, ink, muted, border, soft, accent, accentSoft }),
    [background, ink, muted, border, soft, accent, accentSoft],
  );
}

interface Options {
  /** The body, as HTML. */
  value: string;
  onChange: (html: string) => void;
  label: string;
  placeholder: string;
}

/**
 * The editor's page and its two-way messages: every edit comes back cleaned,
 * and a body changed from outside (an AI rewrite) is put into the page, which
 * keeps it as one step of its undo history.
 */
export function useRichTextEditor({ value, onChange, label, placeholder }: Readonly<Options>) {
  const colors = useEditorColors();
  const web = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<EditorState>(EMPTY_EDITOR_STATE);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  /** The body the page holds, so only a change from outside is sent to it. */
  const held = useRef(value);
  const latest = useRef(value);
  latest.current = value;

  // Built once, and again only when the theme changes: the page opens with the body as it is then.
  const source = useMemo(
    () => ({
      html: editorDocument({
        html: sanitizeHtml(latest.current),
        label,
        placeholder,
        colors,
        nonce: randomUUID(),
      }),
    }),
    [colors, label, placeholder],
  );

  const send = useCallback((command: EditorCommand) => {
    web.current?.injectJavaScript(commandScript(command));
  }, []);

  useEffect(() => {
    if (!ready || value === held.current) return;
    held.current = value;
    send({ type: 'setHtml', html: sanitizeHtml(value) });
  }, [ready, value, send]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = readEditorMessage(event.nativeEvent.data);
    switch (message?.type) {
      case 'ready':
        setReady(true);
        web.current?.requestFocus();
        send({ type: 'focus' });
        return;
      case 'change':
        held.current = normalizedRichHtml(sanitizeHtml(message.html));
        onChange(held.current);
        return;
      case 'state':
        setState(message.state);
        return;
      case 'mention':
        setMentionQuery(message.query);
        return;
      default:
        logs.crmApp.warn('crm-app/useRichTextEditor', 'message', { reason: 'not understood' });
    }
  };

  return { web, source, state, mentionQuery, send, onMessage };
}
