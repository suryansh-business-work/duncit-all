import { useFieldArray, useFormState, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import {
  CLUB_WA_BLANK_DESTINATION,
  CLUB_WA_MAX_GROUPS,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { ClubWhatsappGroupChoice } from './clubWhatsapp.convert';
import { WhatsappDestinationRow } from './WhatsappDestinationRow';
import { WhatsappSubheading } from './WhatsappSection';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
  choices: readonly ClubWhatsappGroupChoice[];
}

/** The club's groups: up to ten, one of them primary, added only once a linked account is in a group. */
export function WhatsappGroupsField({ control, choices }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const { fields, append, remove } = useFieldArray({ control, name: 'destinations' });
  const { errors } = useFormState({ control, name: 'destinations' });
  const listError = errors.destinations?.root?.message ?? errors.destinations?.message;
  const cannotAdd = choices.length === 0 || fields.length >= CLUB_WA_MAX_GROUPS;

  const add = () =>
    append({
      ...CLUB_WA_BLANK_DESTINATION,
      // The number box holds its text, as every other row's does.
      min_interval_minutes: String(CLUB_WA_BLANK_DESTINATION.min_interval_minutes),
      primary: fields.length === 0,
    });

  return (
    <YStack gap={10}>
      <WhatsappSubheading
        title={t('directory.clubs.whatsapp.groupsTitle')}
        hint={t('directory.clubs.whatsapp.groupsHint')}
      />
      {choices.length === 0 ? (
        <NoticeCard
          tone="warning"
          title={t('directory.clubs.whatsapp.noGroups')}
          testID="club-wa-no-groups"
        />
      ) : null}
      {fields.map((field, index) => (
        <WhatsappDestinationRow
          key={field.id}
          control={control}
          index={index}
          choices={choices}
          onRemove={remove}
        />
      ))}
      {listError ? (
        <YStack role="alert">
          <NoticeCard tone="warning" title={listError} testID="club-wa-groups-error" />
        </YStack>
      ) : null}
      <XStack>
        <DuncitButton
          label={t('directory.clubs.whatsapp.addGroup')}
          variant="outline"
          icon={<MaterialIcons name="add" size={18} color={primary} />}
          disabled={cannotAdd}
          onPress={add}
          testID="club-wa-add-group"
        />
      </XStack>
    </YStack>
  );
}
