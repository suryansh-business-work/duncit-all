import { useCallback, useRef, useState, type ReactElement } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import type { WaAccount, WaRef } from '@/features/wa/types';
import { useContactFilters } from '@/features/whatsapp-generator/contactFilters';
import { useContactFacets } from '@/features/whatsapp-generator/useContactFacets';
import type { ReloadRef } from '@/hooks/useReloadRef';
import { AccountFilter } from './AccountFilter';
import { BrowserHeader } from './BrowserHeader';
import { CommunitiesTab } from './CommunitiesTab';
import { GroupsTab } from './GroupsTab';
import { UsersTab } from './UsersTab';

interface Props {
  /** Drawn above the lists: the number's health and the linked accounts. */
  top: ReactElement;
  accounts: readonly WaAccount[];
}

/**
 * What was extracted from WhatsApp: people, groups and communities, each read
 * from the server page by page. A community opens its groups and a group opens
 * its people — the portal's browser on the phone. The account filter limits all
 * three, and what Extract reads, to one account. With nothing connected the last
 * extraction can still be filtered and added to leads.
 */
export function WhatsAppBrowser({ top, accounts }: Readonly<Props>) {
  const [tab, setTab] = useState('users');
  const [account, setAccount] = useState('');
  const [community, setCommunity] = useState<WaRef | null>(null);
  const filters = useContactFilters(account);
  const facets = useContactFacets(account);
  const reloadRef = useRef<ReloadRef['current']>(null);
  const { refetch } = facets;
  const reload = useCallback(() => {
    reloadRef.current?.();
    fireAndForget(refetch(), logs.crmApp, 'crm-app/WhatsAppBrowser', 'refetchFacets');
  }, [refetch]);

  const { showGroup, clear } = filters;
  // A group or community picked before may not be one of this account's.
  const showAccount = useCallback(
    (phone: string) => {
      setAccount(phone);
      setCommunity(null);
      clear();
    },
    [clear],
  );
  const openGroup = useCallback(
    (group: WaRef) => {
      showGroup(group);
      setTab('users');
    },
    [showGroup],
  );
  const openCommunity = useCallback((next: WaRef) => {
    setCommunity(next);
    setTab('groups');
  }, []);

  const header = (
    <>
      {top}
      <BrowserHeader
        tab={tab}
        onTab={setTab}
        accounts={accounts}
        account={account}
        accountFilter={
          <AccountFilter
            accounts={accounts}
            facets={facets.facets?.accounts ?? []}
            value={account}
            onChange={showAccount}
          />
        }
        onChanged={reload}
      />
    </>
  );
  if (tab === 'groups')
    return (
      <GroupsTab
        account={account}
        accounts={accounts}
        community={community}
        onClearCommunity={() => setCommunity(null)}
        onOpenGroup={openGroup}
        top={header}
        reloadRef={reloadRef}
      />
    );
  if (tab === 'communities')
    return (
      <CommunitiesTab
        account={account}
        accounts={accounts}
        onOpenCommunity={openCommunity}
        top={header}
        reloadRef={reloadRef}
      />
    );
  return (
    <UsersTab
      filters={filters}
      facets={facets}
      accounts={accounts}
      top={header}
      reloadRef={reloadRef}
    />
  );
}
