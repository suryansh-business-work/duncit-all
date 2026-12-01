import { Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import type { MediaVisibility, UploadStorage } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { MEDIA_VISIBILITY, UPLOAD_STORAGE, vocabularyLabel, type Vocabulary } from '../../lib/labels';
import type { KeepOptions } from './queries';

const STORAGES: readonly UploadStorage[] = ['AUTO', 'VPS', 'IMAGEKIT'];
const VISIBILITIES: readonly MediaVisibility[] = ['PUBLIC', 'PRIVATE'];
/** The longest description the server keeps. */
const DESCRIPTION_MAX = 500;

/** What each choice means, in a sentence under its buttons. */
const STORAGE_HINTS: Readonly<Record<UploadStorage, string>> = {
  AUTO: 'uploads.upload.storageAutoHint',
  VPS: 'uploads.upload.storageVpsHint',
  IMAGEKIT: 'uploads.upload.storageImagekitHint',
};
const VISIBILITY_HINTS: Readonly<Record<MediaVisibility, string>> = {
  PUBLIC: 'uploads.upload.visibilityPublicHint',
  PRIVATE: 'uploads.upload.visibilityPrivateHint',
};

interface ChoiceProps<T extends string> {
  label: string;
  hint: string;
  value: T;
  values: readonly T[];
  vocabulary: Readonly<Record<string, Vocabulary>>;
  testId: string;
  onChange: (value: T) => void;
}

/** One pick out of a few, always with one picked. */
function Choice<T extends string>({ label, hint, value, values, vocabulary, testId, onChange }: Readonly<ChoiceProps<T>>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="subtitle2" component="h3">
        {label}
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={value}
        aria-label={label}
        onChange={(_event, next: T | null) => {
          if (next !== null) onChange(next);
        }}
      >
        {values.map((each) => (
          <ToggleButton key={each} value={each} data-testid={`${testId}-${each}`}>
            {vocabularyLabel(vocabulary, each, t)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} role="status">
        {hint}
      </Typography>
    </Stack>
  );
}

interface KeepOptionsCardProps {
  keep: KeepOptions;
  onChange: (keep: KeepOptions) => void;
}

/** Where the next files are kept, who may open them, and what they are. Shared by every way to upload below it. */
export default function KeepOptionsCard({ keep, onChange }: Readonly<KeepOptionsCardProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('uploads.upload.keepTitle')}>
      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <Choice
            label={t('uploads.upload.storage')}
            hint={t(STORAGE_HINTS[keep.storage])}
            value={keep.storage}
            values={STORAGES}
            vocabulary={UPLOAD_STORAGE}
            testId="uploads-storage"
            onChange={(storage) => onChange({ ...keep, storage })}
          />
          <Choice
            label={t('uploads.upload.visibility')}
            hint={t(VISIBILITY_HINTS[keep.visibility])}
            value={keep.visibility}
            values={VISIBILITIES}
            vocabulary={MEDIA_VISIBILITY}
            testId="uploads-visibility"
            onChange={(visibility) => onChange({ ...keep, visibility })}
          />
        </Stack>
        <TextField
          size="small"
          fullWidth
          label={t('uploads.upload.description')}
          helperText={t('uploads.upload.descriptionHint')}
          value={keep.description}
          onChange={(event) => onChange({ ...keep, description: event.target.value })}
          slotProps={{ htmlInput: { maxLength: DESCRIPTION_MAX } }}
        />
      </Stack>
    </SectionCard>
  );
}
