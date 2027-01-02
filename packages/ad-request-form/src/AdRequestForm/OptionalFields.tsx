import type { ReactNode } from 'react';
import { useFormState, type Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import GroupsIcon from '@mui/icons-material/Groups';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../i18n/useTranslation';
import type { AdRequestFormValues } from '../ad-request.types';
import OptionalFold from './OptionalFold';

interface Props {
  control: Control<AdRequestFormValues>;
  /** The member apps' phone layout: each field behind its own expandable row. */
  folded: boolean;
}

/** Where the ad opens and who it should reach: the form's two optional fields. */
export default function OptionalFields({ control, folded }: Readonly<Props>) {
  const { t } = useTranslation();
  const { errors } = useFormState({ control, name: ['redirect_url', 'target_audience'] });

  const fields = [
    {
      name: 'redirect_url' as const,
      icon: <LinkIcon />,
      label: t('adRequest.form.redirectUrl'),
      hint: t('adRequest.form.redirectUrlHint'),
      rows: undefined,
    },
    {
      name: 'target_audience' as const,
      icon: <GroupsIcon />,
      label: t('adRequest.form.targetAudience'),
      hint: t('adRequest.form.targetAudienceHint'),
      rows: 2,
    },
  ];

  return fields.map(({ name, icon, label, hint, rows }) => {
    const input: ReactNode = (
      <RhfTextField
        control={control}
        name={name}
        label={label}
        multiline={Boolean(rows)}
        minRows={rows}
        hint={folded ? undefined : hint}
      />
    );
    return (
      <Grid key={name} size={12}>
        {folded ? (
          <OptionalFold testId={`ad-fold-${name}`} icon={icon} title={label} hint={hint} forceOpen={Boolean(errors[name])}>
            {input}
          </OptionalFold>
        ) : (
          input
        )}
      </Grid>
    );
  });
}
