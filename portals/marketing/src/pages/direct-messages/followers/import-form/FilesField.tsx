import { useId, useRef, useState, type ChangeEvent } from 'react';
import { FormHelperText, Stack, Typography } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { mergeFiles, parseFollowersFile, type ParsedFile } from './parse-file';
import type { ChosenFiles } from './follower-file.types';

interface Props {
  value: ChosenFiles | null;
  onChange: (files: ChosenFiles) => void;
  error?: string;
  disabled: boolean;
}

const UNREADABLE: ParsedFile = { rows: [], skipped: 0, problem: 'UNREADABLE' };

/** A file that cannot be opened is one that cannot be used, told like any other. */
const readOne = async (file: File): Promise<ParsedFile> => {
  try {
    return parseFollowersFile(file.name, await file.text());
  } catch {
    return UNREADABLE;
  }
};

/** Choose the files and say what was read from them. Nothing leaves the browser until the form is sent. */
export default function FilesField({ value, onChange, error, disabled }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    // The same file can be chosen again after it was put right.
    event.target.value = '';
    if (files.length === 0) return;
    setReading(true);
    const parsed = await Promise.all(files.map(readOne));
    setReading(false);
    onChange({ ...mergeFiles(parsed), names: files.map((file) => file.name) });
  };

  const read = value && !value.problem ? value : null;
  const people = read?.rows.length;
  // `count` would replace the formatted number, so the form of the sentence is picked here.
  const readKey = people === 1 ? 'marketing.followers.fileRead.one' : 'marketing.followers.fileRead.other';
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <input ref={input} type="file" accept=".json,.csv,.txt" multiple hidden onChange={pick} aria-label={t('marketing.followers.fileChoose')} data-testid="follower-file-input" />
      <DuncitButton variant="outlined" startIcon={<UploadFileIcon />} loading={reading} disabled={disabled} onClick={() => input.current?.click()} aria-describedby={hintId}>
        {t('marketing.followers.fileChoose')}
      </DuncitButton>
      <Typography variant="body2" role="status" data-testid="follower-file-read">
        {read
          ? t(readKey, { vars: { count: read.rows.length.toLocaleString(locale), files: read.names.join(', ') } })
          : value?.names.join(', ') ?? t('marketing.followers.fileNone')}
      </Typography>
      {read && read.skipped > 0 && (
        <Typography variant="caption" color="warning.main">
          {t('marketing.followers.fileLeftOut', { count: read.skipped })}
        </Typography>
      )}
      <FormHelperText id={hintId} error={Boolean(error)} sx={{ m: 0 }}>
        {error ?? t('marketing.followers.fileHint')}
      </FormHelperText>
    </Stack>
  );
}
