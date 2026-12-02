import { useMemo } from 'react';
import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { GroupChoice } from '../queries';
import { BATCH_WINDOWS, INTERVAL_BOUNDS, groupKey, type SettingsForm, type SettingsFormInput } from './whatsapp-settings.types';

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  index: number;
  choices: readonly GroupChoice[];
  onRemove: (index: number) => void;
}

const INTERVAL_BOX = { htmlInput: { min: INTERVAL_BOUNDS.min, max: INTERVAL_BOUNDS.max } };

/** One group the club posts to: which group (through which number), whether it is primary, and how often it may hear from us. */
export default function DestinationRow({ control, index, choices, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const groups = useMemo(
    () =>
      choices.map((choice) => ({
        value: groupKey(choice.account_key, choice.group_jid),
        label: [choice.name || choice.group_jid, choice.community_name, `+${choice.account_phone}`].filter(Boolean).join(' · '),
        disabled: !choice.can_post,
      })),
    [choices],
  );
  const batches = BATCH_WINDOWS.map((minutes) => ({ value: String(minutes), label: t('directory.clubs.whatsapp.batchMinutes', { vars: { minutes } }) }));
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }} data-testid={`club-wa-destination-${index}`}>
      <RhfSelect control={control} name={`destinations.${index}.group`} label={t('directory.clubs.whatsapp.group')} options={groups} sx={{ flex: 2, minWidth: 220 }} />
      <RhfSelect control={control} name={`destinations.${index}.batch_minutes`} label={t('directory.clubs.whatsapp.batch')} options={batches} sx={{ flex: 1, minWidth: 140 }} />
      <RhfTextField control={control} name={`destinations.${index}.min_interval_minutes`} type="number" label={t('directory.clubs.whatsapp.interval')} slotProps={INTERVAL_BOX} sx={{ flex: 1, minWidth: 160 }} />
      <RhfSwitch control={control} name={`destinations.${index}.primary`} label={t('directory.clubs.whatsapp.primary')} />
      <RhfSwitch control={control} name={`destinations.${index}.enabled`} label={t('directory.clubs.whatsapp.groupOn')} />
      <DuncitIconButton aria-label={t('directory.clubs.whatsapp.removeGroup')} onClick={() => onRemove(index)}>
        <DeleteOutlinedIcon />
      </DuncitIconButton>
    </Stack>
  );
}
