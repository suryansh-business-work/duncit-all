import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import { DuncitButton } from '@duncit/buttons';
import { useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import ContactMapPanel from '../found-contacts/ContactMapPanel';
import AudienceListHeader from './AudienceListHeader';
import AudienceTable from './AudienceTable';
import RemoveMemberDialog from './RemoveMemberDialog';
import { AddUsersDialog } from './add-users-dialog';
import { criterionLabel } from './criterion-label';
import { AUDIENCE_LIST_MEMBERS_TABLE } from './queries';
import type { AudienceListRow, AudienceRow } from './helpers';

/** Who is in a saved In-App list right now. The server resolves the filters, the
 * people added and removed by hand, and the list's mode, so this page reads one
 * query. A fixed list offers no way to change who is in it. */
export default function InAppListDetail({ list }: Readonly<{ list: AudienceListRow }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat();
  const refetchRef = useRef<(() => void) | null>(null);
  const [adding, setAdding] = useState(false);
  const [checkedAt, setCheckedAt] = useState('');
  const [removing, setRemoving] = useState<AudienceRow | null>(null);
  const fixed = list.mode === 'FIXED';

  const fetchRows = useApolloTableFetch<AudienceRow>(
    client,
    AUDIENCE_LIST_MEMBERS_TABLE,
    'audienceListMembersTable',
    { extraVariables: { list_id: list.id } },
    [list.id, checkedAt],
  );
  // Stable so the memo below — and the columns it builds — survive a repaint.
  const onRemove = useCallback((row: AudienceRow) => setRemoving(row), []);
  const columnDeps = useMemo(
    () => ({ formatDate: formatDateTime, onRemove: fixed ? undefined : onRemove, mapped: true }),
    [fixed, formatDateTime, onRemove],
  );

  // Only the rows need asking for again: both member mutations return the list
  // with its counts, which Apollo normalises straight into the header's chips.
  const onMembersChanged = () => refetchRef.current?.();

  const chips = (
    <>
      {list.manual_member_count > 0 && (
        <Chip
          size="small"
          variant="outlined"
          label={t('marketing.targetAudience.nAddedByHand', { vars: { count: list.manual_member_count } })}
        />
      )}
      {/* A removal is otherwise invisible: the count simply drops, and nobody
          can tell the list is holding people out. */}
      {list.excluded_member_count > 0 && (
        <Chip
          size="small"
          variant="outlined"
          label={t('marketing.targetAudience.nRemovedByHand', { vars: { count: list.excluded_member_count } })}
        />
      )}
      {list.search && (
        <Chip size="small" variant="outlined" label={t('marketing.crmAudience.searchedFor', { vars: { search: list.search } })} />
      )}
      {list.filters.length === 0 && !list.search && (
        <Chip size="small" variant="outlined" label={t('marketing.targetAudience.noFiltersEveryone')} />
      )}
      {list.filters.map((f) => (
        <Chip key={`${f.field}-${f.op}`} size="small" variant="outlined" label={criterionLabel(t, f)} />
      ))}
    </>
  );

  return (
    <Stack spacing={2}>
      <AudienceListHeader
        list={list}
        chips={chips}
        actions={
          fixed ? undefined : (
            <DuncitButton variant="contained" startIcon={<PersonAddAlt1Icon />} onClick={() => setAdding(true)}>
              {t('marketing.targetAudience.addUser')}
            </DuncitButton>
          )
        }
      />
      <ContactMapPanel key={list.id} listId={list.id} onChecked={setCheckedAt} />
      <AudienceTable fetchRows={fetchRows} columnDeps={columnDeps} refetchRef={refetchRef} />
      <AddUsersDialog open={adding} listId={list.id} onClose={() => setAdding(false)} onAdded={onMembersChanged} />
      {removing && (
        <RemoveMemberDialog
          listId={list.id}
          member={removing}
          onClose={() => setRemoving(null)}
          onRemoved={onMembersChanged}
        />
      )}
    </Stack>
  );
}
