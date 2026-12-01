import { useQuery } from '@apollo/client/react';
import { Autocomplete, FormControlLabel, Stack, Switch, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { COMBINE_OPTIONS, type CombineData, type NamedRecord } from '../queries';
import type { PreviewControls } from './usePreviewControls';

interface PickerProps {
  label: string;
  options: readonly NamedRecord[];
  value: NamedRecord[];
  onChange: (picked: NamedRecord[]) => void;
}

/** What a preview link takes of each system, less the record it is of. */
const MOST = 9;

/** The newest of each system: what is looked for is nearly always among them. */
const NEWEST = { page: 1, page_size: 100 };

function RecordPicker({ label, options, value, onChange }: Readonly<PickerProps>) {
  return (
    <Autocomplete<NamedRecord, true>
      multiple
      size="small"
      options={[...options]}
      value={value}
      onChange={(_event, picked) => onChange(picked)}
      getOptionLabel={({ name }) => name}
      getOptionKey={({ id }) => id}
      getOptionDisabled={() => value.length >= MOST}
      isOptionEqualToValue={(option, picked) => option.id === picked.id}
      renderInput={(params) => <TextField {...params} label={label} />}
      sx={{ flex: 1, minWidth: 220 }}
    />
  );
}

/** What is shown together with the record: what is live there now, and other saved campaigns and occasions. */
export default function PreviewCombine({ controls, recordId }: Readonly<{ controls: PreviewControls; recordId?: string }>) {
  const { t } = useTranslation();
  const { data } = useQuery<CombineData>(COMBINE_OPTIONS, { variables: { query: NEWEST } });
  const others = (rows: readonly NamedRecord[] | undefined) => (rows ?? []).filter(({ id }) => id !== recordId);
  return (
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <FormControlLabel control={<Switch checked={controls.withActive} onChange={(_event, on) => controls.setWithActive(on)} />} label={t('marketing.websiteExperience.preview.withActive')} />
      <RecordPicker label={t('marketing.websiteExperience.preview.withCampaigns')} options={others(data?.websiteCampaignsTable.rows)} value={controls.campaigns} onChange={controls.setCampaigns} />
      <RecordPicker label={t('marketing.websiteExperience.preview.withOccasions')} options={others(data?.websiteOccasionsTable.rows)} value={controls.occasions} onChange={controls.setOccasions} />
    </Stack>
  );
}
