import { useEffect, useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import RhfTextField from '../../../forms/components/RhfTextField';
import { useTranslation } from '../../../i18n/useTranslation';
import { NO_OWN_OPTION_CAP, makeOwnEntrySchema, type OwnEntryProps, type OwnEntryValues } from './own-entry.types';

function OwnEntryInput({ groupLabel, maxLength, taken, initial, onAdd, onClose, testId }: Readonly<OwnEntryProps & { onClose: () => void }>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => zodResolver(makeOwnEntrySchema(t, maxLength, taken)) as unknown as Resolver<OwnEntryValues>,
    [t, maxLength, taken],
  );
  const { control, handleSubmit, setFocus } = useForm<OwnEntryValues>({ resolver, defaultValues: { entry: initial } });
  // Opened by the owner pressing "+", so the typing starts where they asked for it.
  useEffect(() => setFocus('entry'), [setFocus]);
  const submit = handleSubmit(({ entry }) => onAdd(entry));

  return (
    <Stack
      component="form"
      noValidate
      direction="row"
      spacing={0.5}
      sx={{ alignItems: 'flex-start', width: '100%' }}
      data-testid={testId}
      onSubmit={(event) => fireAndForget(submit(event), logs.mWeb, 'venueAmenities', 'ownEntry')}
    >
      <RhfTextField
        control={control}
        name="entry"
        size="small"
        label={t('partners.registerVenuePage.ownEntryLabel', { vars: { group: groupLabel } })}
        hint={maxLength < NO_OWN_OPTION_CAP ? t('partners.registerVenuePage.ownEntryHint', { vars: { max: maxLength } }) : undefined}
      />
      <DuncitIconButton type="submit" aria-label={t('partners.registerVenuePage.addOwnEntry')} data-testid={`${testId}-check`}>
        <CheckRoundedIcon />
      </DuncitIconButton>
      <DuncitIconButton aria-label={t('shell.common.cancel')} onClick={onClose} data-testid={`${testId}-close`}>
        <CloseRoundedIcon />
      </DuncitIconButton>
    </Stack>
  );
}

/** The "+" at the end of a chip list; pressed, it opens the input that adds an entry of the venue's own. */
export default function OwnEntryForm(props: Readonly<OwnEntryProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (open) {
    const add = (entry: string) => {
      props.onAdd(entry);
      setOpen(false);
    };
    return <OwnEntryInput {...props} testId={`${props.testId}-form`} onAdd={add} onClose={() => setOpen(false)} />;
  }
  return (
    <Stack direction="row">
      <DuncitButton
        variant="outlined"
        size="small"
        startIcon={<AddRoundedIcon />}
        aria-label={t('partners.registerVenuePage.addOwnEntryTo', { vars: { group: props.groupLabel } })}
        onClick={() => setOpen(true)}
        data-testid={props.testId}
      >
        {t('partners.registerVenuePage.addOwnEntry')}
      </DuncitButton>
    </Stack>
  );
}
