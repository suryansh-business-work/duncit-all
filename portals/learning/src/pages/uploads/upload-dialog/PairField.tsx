import { useEffect, useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { SEARCH_DEBOUNCE_MS } from '../../../lib/learning';
import { LEARNING_PAIR_OPTIONS } from '../queries';
import type { VideoFormOutput, VideoFormValues } from './video.types';

interface PairOption {
  id: string;
  title: string;
  pair_key?: string | null;
}

interface Props {
  control: Control<VideoFormValues, unknown, VideoFormOutput>;
  portal: string;
  language: VideoFormValues['language'];
  /** The recording being edited, which is never offered. */
  videoId?: string;
}

/** Picks the recording of this video in the other language, out of the same console's. */
export default function PairField({ control, portal, language, videoId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name: 'pair_with' });
  const pairKey = useController({ control, name: 'pair_key' }).field.value;
  const scope = `${portal}:${language}`;
  const [chosen, setChosen] = useState<{ scope: string; option: PairOption } | null>(null);
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const { data, loading } = useQuery<{ learningVideosTable: { rows: PairOption[] } }>(LEARNING_PAIR_OPTIONS, {
    variables: { portal, query: { search: search || null, page: 1, page_size: 20, filters: [{ field: 'language', op: 'eq', value: language === 'hi' ? 'en' : 'hi' }] } },
    skip: !portal,
  });
  const options = (data?.learningVideosTable.rows ?? []).filter((row) => row.id !== videoId);
  const paired = pairKey ? options.find((row) => row.pair_key === pairKey) : undefined;

  // A pick made for another console or language no longer fits: drop it.
  const stale = chosen !== null && chosen.scope !== scope;
  const { onChange } = field;
  useEffect(() => {
    if (!stale) return;
    setChosen(null);
    setText('');
    onChange('');
  }, [stale, onChange]);

  return (
    <Autocomplete
      options={options}
      loading={loading}
      value={stale ? null : (chosen?.option ?? null)}
      filterOptions={(rows) => rows}
      getOptionLabel={(row) => row.title}
      getOptionKey={(row) => row.id}
      isOptionEqualToValue={(row, value) => row.id === value.id}
      onInputChange={(_event, next, reason) => reason === 'input' && setText(next)}
      onChange={(_event, next) => {
        setChosen(next ? { scope, option: next } : null);
        onChange(next?.id ?? '');
      }}
      onBlur={field.onBlur}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('learning.uploads.pairWith')}
          helperText={paired ? t('learning.uploads.pairedWith', { vars: { title: paired.title } }) : t('learning.uploads.pairWithHint')}
        />
      )}
    />
  );
}
