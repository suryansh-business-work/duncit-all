import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import ContactMapPanel from '../found-contacts/ContactMapPanel';
import AudienceListHeader from '../target-audience-page/AudienceListHeader';
import type { AudienceListRow } from '../target-audience-page/helpers';
import CountsPanel from './CountsPanel';
import LeadTable from './LeadTable';
import RemovableMembers from './RemovableMembers';
import { leadTypeLabel } from './labels';
import { groupSummaries } from './rule-summary';
import { CRM_AUDIENCE_COUNTS, CRM_AUDIENCE_FIELDS, CRM_AUDIENCE_MEMBERS_TABLE } from './queries';
import type { CrmAudienceCounts, CrmAudienceField } from './types';

/** A saved CRM list: how it was built, how big it is and who is in it. */
export default function CrmListDetail({ list }: Readonly<{ list: AudienceListRow }>) {
  const { t } = useTranslation();
  const [checkedAt, setCheckedAt] = useState('');
  const counts = useQuery<{ crmAudienceCounts: CrmAudienceCounts }>(CRM_AUDIENCE_COUNTS, {
    variables: { list_id: list.id },
    fetchPolicy: 'cache-and-network',
  });
  const fields = useQuery<{ crmAudienceFields: CrmAudienceField[] }>(CRM_AUDIENCE_FIELDS);
  const fieldMap = useMemo(() => new Map((fields.data?.crmAudienceFields ?? []).map((field) => [field.key, field])), [fields.data]);
  const groups = list.crm_groups ?? [];
  const summaries = groupSummaries(t, list.crm_match, groups, fieldMap);

  const chips = (
    <>
      {list.lead_types.map((type) => (
        <Chip key={type} size="small" variant="outlined" label={leadTypeLabel(t, type)} />
      ))}
      {list.search && <Chip size="small" variant="outlined" label={t('marketing.crmAudience.searchedFor', { vars: { search: list.search } })} />}
      {groups.length === 0 && !list.search && <Chip size="small" variant="outlined" label={t('marketing.targetAudience.noFiltersEveryone')} />}
      {groups.map((group, index) => (
        <Chip
          key={JSON.stringify(group)}
          size="small"
          variant="outlined"
          label={summaries[index]}
          sx={{ maxWidth: '100%', height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 } }}
        />
      ))}
    </>
  );

  return (
    <Stack spacing={2}>
      <AudienceListHeader list={list} chips={chips} />
      {counts.error && <Alert severity="error">{parseApiError(counts.error, t('marketing.crmAudience.previewFailed'))}</Alert>}
      <CountsPanel counts={counts.data?.crmAudienceCounts ?? null} loading={counts.loading} />
      <ContactMapPanel key={list.id} listId={list.id} onChecked={setCheckedAt} />
      {list.mode === 'FIXED' ? (
        <>
          <Alert severity="info">{t('marketing.crmAudience.remove.fixed')}</Alert>
          <LeadTable query={CRM_AUDIENCE_MEMBERS_TABLE} root="crmAudienceMembersTable" variables={{ list_id: list.id }} version={`${list.id}:${checkedAt}`} />
        </>
      ) : (
        <RemovableMembers listId={list.id} checkedAt={checkedAt} />
      )}
    </Stack>
  );
}
