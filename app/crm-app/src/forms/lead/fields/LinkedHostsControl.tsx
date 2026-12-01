import { useCallback, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Label, Text, XStack, YStack } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { DuncitButton } from '@/components/DuncitButton';
import { IconButton } from '@/components/mobile/IconButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import type { LinkedHost } from '@/features/leads/editor/values';
import { CrmAppHostLeadPickDocument } from '@/graphql/leadEditor';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { gqlRequest } from '@/services/graphql.client';
import type { LeadFieldProps } from './fieldProps';

interface HostRow extends LinkedHost {
  host_type?: string | null;
  city?: string | null;
  lead_status?: string | null;
}

interface SearchProps {
  linked: readonly LinkedHost[];
  onToggle: (host: LinkedHost) => void;
}

/** Host leads matching the search, page by page; a tick links one. */
function HostSearch({ linked, onToggle }: Readonly<SearchProps>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { hostLeadsTable } = await gqlRequest(CrmAppHostLeadPickDocument, {
        query: { search: search.trim() || null, page, page_size: pageSize },
      });
      return { rows: hostLeadsTable.rows, total: hostLeadsTable.total };
    },
    [search],
  );
  const list = usePagedSearch<HostRow>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/LinkedHosts',
  });
  const details = (host: HostRow) =>
    [host.host_name, host.host_type, host.city, host.lead_status].filter(Boolean).join(' · ');
  return (
    <YStack gap="$2">
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t('crmApp.editor.searchHosts')}
        testID="lead-host-search"
      />
      {list.rows.map((host) => (
        <CheckRow
          key={host.id}
          checked={linked.some((other) => other.id === host.id)}
          onChange={() => onToggle({ id: host.id, host_name: host.host_name })}
          label={details(host)}
          testID={`lead-host-${host.id}`}
        />
      ))}
      <StateView
        inline
        loading={list.loading}
        error={list.error}
        empty={list.rows.length === 0 ? t('crmApp.editor.noHosts') : null}
        onRetry={list.refresh}
      />
      {list.hasMore && !list.loading ? (
        <DuncitButton
          label={t('campaignHistory.loadMore')}
          onPress={list.loadMore}
          variant="outline"
          testID="lead-host-more"
        />
      ) : null}
    </YStack>
  );
}

/** Linked Host Leads (venues): the host leads tied to this venue, found by searching, taken out by tapping. */
export function LinkedHostsControl({
  field,
  control,
  setValue,
}: Readonly<LeadFieldProps<'linkedHosts'>>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const watched = useWatch({ control, name: 'linked_hosts' as never }) as unknown;
  const linked = (Array.isArray(watched) ? watched : []) as LinkedHost[];

  const toggle = (host: LinkedHost) => {
    const next = linked.some((other) => other.id === host.id)
      ? linked.filter((other) => other.id !== host.id)
      : [...linked, host];
    setValue('linked_hosts' as never, next as never);
    setValue('linked_host_ids' as never, next.map((other) => other.id) as never, {
      shouldDirty: true,
    });
  };

  return (
    <YStack gap="$2" testID="lead-linked_host_ids">
      <Label fontWeight="600">{t(field.labelKey)}</Label>
      {linked.map((host) => (
        <XStack key={host.id} alignItems="center" gap="$2" testID={`lead-linked-${host.id}`}>
          <Text flex={1}>{host.host_name}</Text>
          <IconButton
            icon={{ name: 'close' }}
            label={t('shell.a11y.removeNamed', { vars: { name: host.host_name } })}
            onPress={() => toggle(host)}
            testID={`lead-linked-${host.id}-remove`}
          />
        </XStack>
      ))}
      <DuncitButton
        label={t('crmApp.editor.pickHosts')}
        onPress={() => setOpen(true)}
        variant="outline"
        testID="lead-linked-pick"
      />
      {field.hintKey ? (
        <Text color="$muted" fontSize="$2">
          {t(field.hintKey)}
        </Text>
      ) : null}
      <TabSheet
        open={open}
        title={t(field.labelKey)}
        onClose={() => setOpen(false)}
        testID="lead-linked-sheet"
      >
        {open ? <HostSearch linked={linked} onToggle={toggle} /> : null}
      </TabSheet>
    </YStack>
  );
}
