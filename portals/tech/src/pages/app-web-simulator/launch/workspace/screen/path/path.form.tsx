import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { pathSchema, type PathValues } from './path.types';

interface Props {
  busy: boolean;
  onSubmit: (path: string) => Promise<unknown>;
}

/** Goes to a path inside the application that is open. */
export default function PathFormBody({ busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      pathSchema({
        pathRequired: t('simulator.browse.pathRequired'),
        startPath: t('simulator.launch.error.startPath'),
        startPathLong: t('simulator.launch.error.startPathLong'),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<PathValues>({ resolver: zodResolver(schema), defaultValues: { path: '' } });
  return (
    <Stack component="form" noValidate direction="row" spacing={1} sx={{ flex: 1, minWidth: 220, alignItems: 'flex-start' }} onSubmit={handleSubmit(({ path }) => onSubmit(path))} aria-label={t('simulator.browse.goTo')}>
      <RhfTextField control={control} name="path" size="small" label={t('simulator.browse.path')} hint={t('simulator.browse.pathHint')} />
      <DuncitButton type="submit" variant="outlined" loading={busy}>
        {t('simulator.browse.go')}
      </DuncitButton>
    </Stack>
  );
}
