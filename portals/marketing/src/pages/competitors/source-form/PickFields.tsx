import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Controller, type Control } from 'react-hook-form';
import { Alert, Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { KIND_LABEL } from '../copy';
import { useCompetitorFormat } from '../format';
import { COMPETITOR_OWN_ACCOUNTS, COMPETITOR_WHATSAPP_GROUPS } from '../queries';
import type { OwnAccount, WhatsappGroup } from '../types';
import type { SourceFormValues } from './source.types';

const TYPING_MS = 300;

interface FieldProps {
  control: Control<SourceFormValues>;
  busy: boolean;
}

/** A group one of the linked WhatsApp numbers is in, searched as it is typed. */
function GroupField({ control, busy }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const { number } = useCompetitorFormat();
  const [typed, setTyped] = useState('');
  const search = useDebouncedValue(typed, TYPING_MS);
  const { data, loading, error } = useQuery<{ competitorWhatsappGroups: WhatsappGroup[] }>(COMPETITOR_WHATSAPP_GROUPS, { variables: { search } });
  const options = data?.competitorWhatsappGroups ?? [];
  return (
    <>
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      <Controller
        control={control}
        name="group"
        render={({ field: { onChange, onBlur, ref }, fieldState }) => (
          <Autocomplete<WhatsappGroup>
            options={options}
            loading={loading}
            disabled={busy}
            filterOptions={(all) => all}
            getOptionLabel={({ name, members }) => t('marketing.competitors.form.groupOption', { vars: { name, members: number(members) } })}
            isOptionEqualToValue={(a, b) => a.jid === b.jid}
            getOptionKey={({ jid }) => jid}
            noOptionsText={t('marketing.competitors.form.noGroups')}
            onInputChange={(_event, value, reason) => {
              if (reason === 'input') setTyped(value);
            }}
            onChange={(_event, option) => onChange(option?.jid ?? '')}
            onBlur={onBlur}
            renderInput={(params) => (
              <TextField {...params} inputRef={ref} label={t('marketing.competitors.form.group')} error={!!fieldState.error} helperText={fieldState.error?.message ?? t('marketing.competitors.form.groupHint')} />
            )}
          />
        )}
      />
    </>
  );
}

/** One of Duncit's own accounts, as connected in Social Accounts. */
function AccountField({ control, busy }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ competitorOwnAccounts: OwnAccount[] }>(COMPETITOR_OWN_ACCOUNTS);
  const options = data?.competitorOwnAccounts ?? [];
  return (
    <>
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      <Controller
        control={control}
        name="account"
        render={({ field: { onChange, onBlur, ref }, fieldState }) => (
          <Autocomplete<OwnAccount>
            options={options}
            loading={loading}
            disabled={busy}
            getOptionLabel={({ platform, name, handle }) => `${t(KIND_LABEL[platform])} · ${name || handle}`}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            getOptionKey={({ id }) => id}
            noOptionsText={t('marketing.competitors.form.noAccounts')}
            onChange={(_event, option) => onChange(option?.id ?? '')}
            onBlur={onBlur}
            renderInput={(params) => (
              <TextField {...params} inputRef={ref} label={t('marketing.competitors.form.account')} error={!!fieldState.error} helperText={fieldState.error?.message ?? t('marketing.competitors.form.accountHint')} />
            )}
          />
        )}
      />
    </>
  );
}

/** The picker of the way that was chosen. */
export default function PickFields({ control, way, busy }: Readonly<FieldProps & { way: 'WHATSAPP' | 'ACCOUNT' }>) {
  return way === 'WHATSAPP' ? <GroupField control={control} busy={busy} /> : <AccountField control={control} busy={busy} />;
}
