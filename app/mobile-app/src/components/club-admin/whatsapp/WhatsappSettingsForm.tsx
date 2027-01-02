import { useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import {
  clubWaSettingsMessages,
  clubWaViewOfErrors,
  isClubWaFormView,
  makeClubWaSettingsSchema,
  toClubWaSettingsInput,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsInput,
  type ClubWaSettingsValues,
  type ClubWaView,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import type { ClubWhatsappGroupChoice } from './clubWhatsapp.convert';
import { WhatsappFollowerUpdatesField } from './WhatsappFollowerUpdatesField';
import { WhatsappGroupsField } from './WhatsappGroupsField';
import { WhatsappHubFields } from './WhatsappHubFields';
import { WhatsappTemplatesField } from './WhatsappTemplatesField';
import { WhatsappTriggersField } from './WhatsappTriggersField';

interface Props {
  initial: ClubWaSettingsFormInput;
  choices: readonly ClubWhatsappGroupChoice[];
  busy: boolean;
  /** The page on screen; `null` is the hub. The form stays mounted on every page, so edits are kept. */
  view: ClubWaView | null;
  onView: (view: ClubWaView | null) => void;
  /** The hub's other rows, above Save. */
  extra?: ReactNode;
  /** Rejects when the server refuses; the form says why beside Save. */
  onSave: (input: ClubWaSettingsInput) => Promise<void>;
}

/** The club's WhatsApp automation: on or paused, its groups, what it announces and in which words — the MUI settings form's twin. */
export function WhatsappSettingsForm({
  initial,
  choices,
  busy,
  view,
  onView,
  extra,
  onSave,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => makeClubWaSettingsSchema(clubWaSettingsMessages(t)), [t]);
  const { control, handleSubmit } = useForm<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>(
    {
      resolver: zodResolver(schema),
      defaultValues: initial,
    },
  );

  const submit = handleSubmit(
    async (values) => {
      setError(null);
      try {
        await onSave(toClubWaSettingsInput(values));
      } catch (failure) {
        setError(toErrorMessage(failure, t('mweb.common.somethingWentWrong')));
      }
    },
    // A refused field may sit on another page: open it, so its message is read.
    (errors) => onView(clubWaViewOfErrors(errors, view)),
  );

  if (!isClubWaFormView(view)) return null;

  return (
    <YStack gap={12} testID="club-wa-settings-form">
      {view === null ? <WhatsappHubFields control={control} onView={onView} /> : null}
      {view === 'groups' ? <WhatsappGroupsField control={control} choices={choices} /> : null}
      {view === 'announce' ? <WhatsappTriggersField control={control} /> : null}
      {view === 'followers' ? <WhatsappFollowerUpdatesField control={control} /> : null}
      {view === 'templates' ? <WhatsappTemplatesField control={control} /> : null}
      {view === null ? extra : null}
      {error ? (
        <YStack role="alert">
          <NoticeCard tone="danger" title={error} testID="club-wa-settings-error" />
        </YStack>
      ) : null}
      <PinnedActions testID="club-wa-settings-bar">
        <DuncitButton
          label={t('shell.common.save')}
          icon={<MaterialIcons name="save" size={18} color={onPrimary} />}
          loading={busy}
          disabled={busy}
          fullWidth
          onPress={() => {
            submit().catch(() => undefined);
          }}
          testID="club-wa-settings-save"
        />
      </PinnedActions>
    </YStack>
  );
}
