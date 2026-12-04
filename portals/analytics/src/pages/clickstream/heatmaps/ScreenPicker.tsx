import { useQuery } from '@apollo/client/react';
import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { CLICKSTREAM_HEATMAP_LIST } from './queries';

interface Props {
  filter: ClickstreamFilterInput;
  value: string;
  onChange: (screen: string) => void;
}

/** A screen that has heatmap data in the period (or any screen name typed in). */
export default function ScreenPicker({ filter, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading } = useQuery(CLICKSTREAM_HEATMAP_LIST, { variables: { filter, limit: 100 } });
  const screens = [...new Set((data?.listClickstreamHeatmaps.heatmaps ?? []).map((row) => row.screen))];
  return (
    <Autocomplete<string, false, false, true>
      freeSolo
      options={screens}
      loading={loading}
      value={value || null}
      onChange={(_event, next) => onChange(next ?? '')}
      sx={{ maxWidth: 420 }}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          label={t('analytics.clickstream.col.screen')}
          slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'data-testid': 'clickstream-screen-picker' } }}
        />
      )}
    />
  );
}
