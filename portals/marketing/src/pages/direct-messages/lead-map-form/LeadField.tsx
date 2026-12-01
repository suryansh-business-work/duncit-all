import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, Chip, ListItemText, Stack, TextField } from '@mui/material';
import { useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatLeadType } from '../../inbox-page/dm.queries';
import { LEAD_MATCH_LABEL, LEAD_TYPE_LABEL } from '../copy';
import { SOCIAL_CHAT_LEAD_OPTIONS, type SocialChatLeadOption } from '../queries';
import type { LeadMapValues } from './lead-map.types';

const SEARCH_DELAY_MS = 300;
const NONE: SocialChatLeadOption[] = [];
const keyOf = (option: SocialChatLeadOption): string => `${option.type}:${option.lead_id}`;

interface Props {
  control: Control<LeadMapValues>;
  conversationId: string;
  type: SocialChatLeadType | '';
}

/** The lead a chat's person is, searched on the server. Those that already are this person (their handle, phone or email) come first and say so. */
export default function LeadField({ control, conversationId, type }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name: 'lead' });
  const [typed, setTyped] = useState('');
  const search = useDebouncedValue(typed.trim(), SEARCH_DELAY_MS);
  const { data, loading, error } = useQuery<{ socialChatLeadOptions: SocialChatLeadOption[] }>(SOCIAL_CHAT_LEAD_OPTIONS, {
    variables: { conversation_id: conversationId, type: type || null, search },
    fetchPolicy: 'cache-and-network',
  });
  const problem = fieldState.error?.message ?? (error ? parseApiError(error) : undefined);
  return (
    <Autocomplete<SocialChatLeadOption>
      options={data?.socialChatLeadOptions ?? NONE}
      loading={loading}
      value={field.value}
      // The server has searched; filtering again here would drop what it matched on a number or a handle.
      filterOptions={(options) => options}
      onInputChange={(_event, value, reason) => setTyped(reason === 'input' ? value : '')}
      onChange={(_event, option) => field.onChange(option)}
      onBlur={field.onBlur}
      getOptionKey={keyOf}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(a, b) => keyOf(a) === keyOf(b)}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', width: '100%', flexWrap: 'wrap' }}>
            <ListItemText primary={option.name} secondary={[t(LEAD_TYPE_LABEL[option.type]), option.detail].filter(Boolean).join(' · ')} />
            {option.matched_on.map((match) => (
              <Chip key={match} size="small" color="success" variant="outlined" label={t(LEAD_MATCH_LABEL[match])} />
            ))}
          </Stack>
        </li>
      )}
      loadingText={t('marketing.chats.leadSearching')}
      noOptionsText={t('marketing.chats.leadNone')}
      renderInput={(params) => (
        <TextField {...params} required inputRef={field.ref} label={t('marketing.chats.lead')} error={Boolean(problem)} helperText={problem ?? t('marketing.chats.leadHint')} />
      )}
    />
  );
}
