import { useCallback, useRef, useState, type ReactElement } from 'react';

import type { WaRef } from '@/features/wa/types';
import { useContactFilters } from '@/features/whatsapp-generator/contactFilters';
import type { ReloadRef } from '@/hooks/useReloadRef';
import { BrowserHeader, type WaTab } from './BrowserHeader';
import { CommunitiesTab } from './CommunitiesTab';
import { GroupsTab } from './GroupsTab';
import { UsersTab } from './UsersTab';

interface Props {
  /** Drawn above the lists: the number's health and the linked account. */
  top: ReactElement;
  /** False when only the last extraction is here; it can still be filtered and added to leads. */
  connected: boolean;
}

/**
 * What was extracted from WhatsApp: people, groups and communities, each read
 * from the server page by page. A community opens its groups and a group opens
 * its people — the portal's browser on the phone.
 */
export function WhatsAppBrowser({ top, connected }: Readonly<Props>) {
  const [tab, setTab] = useState<WaTab>('users');
  const [community, setCommunity] = useState<WaRef | null>(null);
  const filters = useContactFilters();
  const reloadRef = useRef<ReloadRef['current']>(() => undefined);
  const reload = useCallback(() => reloadRef.current(), []);

  const { showGroup } = filters;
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
      <BrowserHeader tab={tab} onTab={setTab} connected={connected} onChanged={reload} />
    </>
  );
  if (tab === 'groups')
    return (
      <GroupsTab
        community={community}
        onClearCommunity={() => setCommunity(null)}
        onOpenGroup={openGroup}
        connected={connected}
        top={header}
        reloadRef={reloadRef}
      />
    );
  if (tab === 'communities')
    return <CommunitiesTab onOpenCommunity={openCommunity} top={header} reloadRef={reloadRef} />;
  return <UsersTab filters={filters} top={header} reloadRef={reloadRef} />;
}
