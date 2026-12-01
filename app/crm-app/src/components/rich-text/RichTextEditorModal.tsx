import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { Glyph } from '@/components/mobile/Glyph';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import type { RichTextMention } from './editorProtocol';
import { htmlToText } from './htmlText';
import { LinkDialog } from './LinkDialog';
import { RichTextToolbar } from './RichTextToolbar';
import { TableSheet } from './TableSheet';
import { useImproveRichText } from './useImproveRichText';
import { useInsertImage } from './useInsertImage';
import { useRichTextEditor } from './useRichTextEditor';

const SCOPE = 'crm-app/RichTextEditorModal';
/** Only the page the app hands over: a link never leads the editor somewhere else. */
const OWN_PAGE = ['about:blank'];
const MENTIONS_HEIGHT = 200;

export type RenderMentions = (query: string, pick: (person: RichTextMention) => void) => ReactNode;

interface Props {
  value: string;
  onChange: (html: string) => void;
  label: string;
  placeholder: string;
  /** What the text is, for "Improve with AI" (the portal's own words). */
  aiContext: string;
  /** Turns on @mentions: draws the people for what was typed after "@". */
  renderMentions?: RenderMentions;
  onClose: () => void;
  testID: string;
}

/**
 * The portal's rich-text editor as a full page: the text above, the toolbar
 * right over the keyboard, and Improve with AI beside Done. Every edit is kept
 * as it is made, so Done and back only close it.
 */
export function RichTextEditorModal({
  value,
  onChange,
  label,
  placeholder,
  aiContext,
  renderMentions,
  onClose,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<'link' | 'table' | null>(null);
  const { web, source, state, mentionQuery, send, onMessage } = useRichTextEditor({
    value,
    onChange,
    label,
    placeholder,
  });
  const { improve, improving, improveError, clearImproveError } = useImproveRichText(
    value,
    aiContext,
    onChange,
  );
  const { insert, uploading, imageError, clearImageError } = useInsertImage((src, alt) =>
    send({ type: 'image', src, alt }),
  );
  // One slot, so the newer failure wins rather than stacking two messages.
  const error = imageError ?? improveError;
  const clearError = () => {
    clearImageError();
    clearImproveError();
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
        <YStack
          flex={1}
          paddingTop={Platform.OS === 'ios' ? 0 : insets.top}
          paddingBottom={insets.bottom}
          backgroundColor="$background"
          role="dialog"
          aria-label={label}
          testID={testID}
        >
          <XStack
            alignItems="center"
            gap="$2"
            paddingHorizontal="$4"
            paddingVertical="$2"
            borderBottomWidth={1}
            borderColor="$borderColor"
          >
            <Text flex={1} fontSize="$5" fontWeight="800" role="heading" numberOfLines={1}>
              {label}
            </Text>
            <DuncitButton
              label={improving ? t('shell.richText.improving') : t('shell.richText.improve')}
              onPress={() => fireAndForget(improve(), logs.crmApp, SCOPE, 'improve')}
              variant="outline"
              size="sm"
              icon={<Glyph icon={{ name: 'auto-awesome' }} ink="accentText" size={16} />}
              disabled={!htmlToText(value)}
              loading={improving}
              testID={`${testID}-improve`}
            />
            <DuncitButton
              label={t('crm.components.done')}
              onPress={onClose}
              size="sm"
              testID={`${testID}-done`}
            />
          </XStack>
          <YStack flex={1}>
            <WebView
              ref={web}
              source={source}
              originWhitelist={OWN_PAGE}
              onMessage={onMessage}
              hideKeyboardAccessoryView
              keyboardDisplayRequiresUserAction={false}
              domStorageEnabled={false}
              allowFileAccess={false}
              setSupportMultipleWindows={false}
              // The page paints itself in the theme; until it has, this keeps dark mode from flashing white.
              style={{ backgroundColor: theme.background?.val }}
              accessibilityLabel={t('shell.richText.editorLabel')}
              testID={`${testID}-editor`}
            />
          </YStack>
          {error ? (
            <YStack padding="$2">
              <TabAlert tone="danger" onClose={clearError} testID={`${testID}-error`}>
                {error}
              </TabAlert>
            </YStack>
          ) : null}
          {renderMentions && mentionQuery !== null ? (
            <ScrollView
              style={{ maxHeight: MENTIONS_HEIGHT, flexGrow: 0 }}
              keyboardShouldPersistTaps="always"
              accessibilityLabel={t('shell.richText.mentionList')}
            >
              {renderMentions(mentionQuery, (person) => send({ type: 'mention', ...person }))}
            </ScrollView>
          ) : null}
          <RichTextToolbar
            state={state}
            send={send}
            onLink={() => setSheet('link')}
            onTable={() => setSheet('table')}
            onImage={() => fireAndForget(insert(), logs.crmApp, SCOPE, 'insertImage')}
            uploading={uploading}
          />
        </YStack>
      </KeyboardAvoidingView>
      <TableSheet
        open={sheet === 'table'}
        inTable={state.table}
        onAction={(action) => send({ type: 'table', action })}
        onClose={() => setSheet(null)}
      />
      {sheet === 'link' ? (
        <LinkDialog
          currentUrl={state.link}
          onApply={(url) => {
            setSheet(null);
            send({ type: 'link', url });
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </Modal>
  );
}
