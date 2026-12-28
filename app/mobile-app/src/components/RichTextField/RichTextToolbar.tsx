import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import type { EditorState, RichTextCommand } from './editorPage';

interface Props {
  testID: string;
  state: EditorState;
  /** A picture is on its way to the server. */
  uploading: boolean;
  onCommand: (command: RichTextCommand) => void;
  onLink: () => void;
  onImage: () => void;
}

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface ToolProps {
  testID: string;
  icon: IconName;
  label: string;
  action: () => void;
  active?: boolean;
  disabled?: boolean;
  busy?: boolean;
}

function Tool({ testID, icon, label, action, active, disabled, busy }: Readonly<ToolProps>) {
  const { color, accent } = useThemeColors();
  const tint = active ? accent : color;
  const blocked = disabled || busy;
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={active}
      aria-disabled={blocked}
      aria-busy={busy}
      width={44}
      height={44}
      alignItems="center"
      justifyContent="center"
      borderRadius={12}
      backgroundColor={active ? '$soft' : 'transparent'}
      opacity={disabled ? 0.45 : 1}
      pressStyle={PRESS_STYLE.inline}
      onPress={blocked ? undefined : action}
    >
      {busy ? (
        <Spinner size="small" color={tint} />
      ) : (
        <MaterialIcons name={icon} size={22} color={tint} />
      )}
    </XStack>
  );
}

/** The formatting buttons above the text — the same set, in the same order, as the web editor's. */
export function RichTextToolbar({
  testID,
  state,
  uploading,
  onCommand,
  onLink,
  onImage,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const formats: { name: RichTextCommand; icon: IconName; label: string }[] = [
    { name: 'bold', icon: 'format-bold', label: t('shell.richText.bold') },
    { name: 'italic', icon: 'format-italic', label: t('shell.richText.italic') },
    { name: 'underline', icon: 'format-underlined', label: t('shell.richText.underline') },
    { name: 'strike', icon: 'format-strikethrough', label: t('shell.richText.strike') },
    { name: 'heading', icon: 'title', label: t('shell.richText.heading') },
    { name: 'bulletList', icon: 'format-list-bulleted', label: t('shell.richText.bulletList') },
    { name: 'numberedList', icon: 'format-list-numbered', label: t('shell.richText.numberedList') },
    { name: 'quote', icon: 'format-quote', label: t('shell.richText.quote') },
  ];
  return (
    <XStack
      testID={`${testID}-toolbar`}
      role="toolbar"
      aria-label={t('shell.richText.toolbarLabel')}
      flexWrap="wrap"
      paddingHorizontal={4}
      borderBottomWidth={1}
      borderColor="$borderColor"
    >
      {formats.map(({ name, icon, label }) => (
        <Tool
          key={name}
          testID={`${testID}-${name}`}
          icon={icon}
          label={label}
          active={Boolean(state.active[name])}
          action={() => onCommand(name)}
        />
      ))}
      <Tool
        testID={`${testID}-addLink`}
        icon="link"
        label={t('shell.richText.addLink')}
        active={Boolean(state.link)}
        action={onLink}
      />
      <Tool
        testID={`${testID}-removeLink`}
        icon="link-off"
        label={t('shell.richText.removeLink')}
        disabled={!state.link}
        action={() => onCommand('removeLink')}
      />
      <Tool
        testID={`${testID}-clearFormatting`}
        icon="format-clear"
        label={t('shell.richText.clearFormatting')}
        action={() => onCommand('clearFormatting')}
      />
      <Tool
        testID={`${testID}-image`}
        icon="image"
        label={t(uploading ? 'shell.richText.imageUploading' : 'shell.richText.image')}
        busy={uploading}
        action={onImage}
      />
      <Tool
        testID={`${testID}-undo`}
        icon="undo"
        label={t('shell.richText.undo')}
        disabled={!state.canUndo}
        action={() => onCommand('undo')}
      />
      <Tool
        testID={`${testID}-redo`}
        icon="redo"
        label={t('shell.richText.redo')}
        disabled={!state.canRedo}
        action={() => onCommand('redo')}
      />
    </XStack>
  );
}
