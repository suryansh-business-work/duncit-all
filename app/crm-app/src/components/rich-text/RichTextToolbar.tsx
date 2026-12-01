import { ScrollView } from 'react-native';
import { XStack, YStack } from 'tamagui';

import type { IconName } from '@/components/mobile/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';
import type { EditorCommand, EditorState, MarkCommand } from './editorProtocol';
import { ToolbarButton } from './ToolbarButton';

interface Props {
  state: EditorState;
  send: (command: EditorCommand) => void;
  onLink: () => void;
  onTable: () => void;
  onImage: () => void;
  uploading: boolean;
}

interface Action {
  command: MarkCommand;
  icon: IconName;
  label: string;
  active?: boolean;
  disabled?: boolean;
}

function Divider() {
  return <YStack width={1} marginVertical="$2" backgroundColor="$borderColor" role="separator" />;
}

/**
 * The portal editor's toolbar, in its order, as one row a thumb scrolls
 * sideways above the keyboard.
 */
export function RichTextToolbar({
  state,
  send,
  onLink,
  onTable,
  onImage,
  uploading,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const buttons = (actions: readonly Action[]) =>
    actions.map(({ command, ...button }) => (
      <ToolbarButton
        key={command}
        {...button}
        onPress={() => send({ type: command })}
        testID={`rich-text-${command}`}
      />
    ));
  return (
    <YStack
      role="toolbar"
      aria-label={t('shell.richText.toolbarLabel')}
      backgroundColor="$surface"
      borderTopWidth={1}
      borderColor="$borderColor"
      testID="rich-text-toolbar"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        <XStack paddingHorizontal="$2">
          {buttons([
            {
              command: 'bold',
              icon: 'format-bold',
              label: t('shell.richText.bold'),
              active: state.bold,
            },
            {
              command: 'italic',
              icon: 'format-italic',
              label: t('shell.richText.italic'),
              active: state.italic,
            },
            {
              command: 'underline',
              icon: 'format-underlined',
              label: t('shell.richText.underline'),
              active: state.underline,
            },
            {
              command: 'strike',
              icon: 'format-strikethrough',
              label: t('shell.richText.strike'),
              active: state.strike,
            },
            {
              command: 'heading',
              icon: 'title',
              label: t('shell.richText.heading'),
              active: state.heading,
            },
          ])}
          <Divider />
          {buttons([
            {
              command: 'bulletList',
              icon: 'format-list-bulleted',
              label: t('shell.richText.bulletList'),
              active: state.bulletList,
            },
            {
              command: 'numberedList',
              icon: 'format-list-numbered',
              label: t('shell.richText.numberedList'),
              active: state.numberedList,
            },
            {
              command: 'quote',
              icon: 'format-quote',
              label: t('shell.richText.quote'),
              active: state.quote,
            },
          ])}
          <Divider />
          <ToolbarButton
            icon="link"
            label={t('shell.richText.addLink')}
            active={Boolean(state.link)}
            onPress={onLink}
            testID="rich-text-link"
          />
          {buttons([
            {
              command: 'unlink',
              icon: 'link-off',
              label: t('shell.richText.removeLink'),
              disabled: !state.link,
            },
            {
              command: 'clear',
              icon: 'format-clear',
              label: t('shell.richText.clearFormatting'),
            },
          ])}
          <Divider />
          <ToolbarButton
            icon="table-chart"
            label={t('shell.richText.table')}
            active={state.table}
            onPress={onTable}
            testID="rich-text-table-menu"
          />
          <ToolbarButton
            icon="image"
            label={uploading ? t('shell.richText.imageUploading') : t('shell.richText.image')}
            busy={uploading}
            onPress={onImage}
            testID="rich-text-image-button"
          />
          <Divider />
          {buttons([
            {
              command: 'undo',
              icon: 'undo',
              label: t('shell.richText.undo'),
              disabled: !state.undo,
            },
            {
              command: 'redo',
              icon: 'redo',
              label: t('shell.richText.redo'),
              disabled: !state.redo,
            },
          ])}
        </XStack>
      </ScrollView>
    </YStack>
  );
}
