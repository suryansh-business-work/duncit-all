import ContactsIcon from '@mui/icons-material/Contacts';
import HubIcon from '@mui/icons-material/Hub';
import InsightsIcon from '@mui/icons-material/Insights';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PlaceIcon from '@mui/icons-material/Place';
import RefreshIcon from '@mui/icons-material/Refresh';
import SyncIcon from '@mui/icons-material/Sync';
import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import type { RowMenuItem } from '@duncit/table';
import { answerOf, attempt } from '../attempt';
import { useTranslation } from '../i18n';
import { REFRESH_STRATEGIC_RESEARCH, SYNC_STRATEGIC_CRM } from '../queries';
import type { Result } from '../types';

interface Options {
  anchorId: string;
  onChanged: () => void;
  onSelect: (id: string) => void;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  onAnchor?: (id: string) => void;
}

const visit = (url: string) => globalThis.open(url, '_blank', 'noopener,noreferrer');

/** What can be done with a partner or the whole network, in one place for the table menu and the toolbar. */
export function useNetworkActions({ anchorId, onChanged, onSelect, onContact, onScores, onAnchor }: Options) {
  const { t } = useTranslation();
  const [refresh] = useMutation(REFRESH_STRATEGIC_RESEARCH);
  const [sync] = useMutation<{ syncStrategicCrm: { message: string } }>(SYNC_STRATEGIC_CRM);

  /** Reads one partner again, or the whole neighbourhood when none is named. */
  const research = (target: { id: string; name: string } | null, name: string) =>
    attempt(async () => {
      await refresh({ variables: { anchor_id: anchorId, target_id: target?.id ?? null } });
      notifySuccess(t('strategic.actions.refreshStarted', { vars: { name: target?.name ?? name } }));
      onChanged();
    });

  const toCrm = (id: string) =>
    attempt(async () => {
      const { syncStrategicCrm } = answerOf(await sync({ variables: { id } }));
      notifySuccess(t('strategic.actions.crmDone', { vars: { message: syncStrategicCrm.message } }));
      onChanged();
    });

  const links = ({ entity }: Result): RowMenuItem[] =>
    [
      { key: 'crm', label: t('strategic.anchor.openCrm'), url: entity.crm_url },
      { key: 'onboarding', label: t('strategic.anchor.openPartner'), url: entity.partner_url },
      { key: 'strategic', label: t('strategic.anchor.openHere'), url: onAnchor ? null : entity.onboarding_url },
    ].flatMap(({ key, label, url }) => (url ? [{ key, label, icon: <OpenInNewIcon fontSize="small" />, onClick: () => visit(url) }] : []));

  const menu = (row: Result): RowMenuItem[] => {
    const { id, name } = row.entity;
    return [
      { key: 'contact', label: t('strategic.results.viewContact'), icon: <ContactsIcon fontSize="small" />, onClick: () => onContact(id) },
      { key: 'map', label: t('strategic.results.onMap'), icon: <PlaceIcon fontSize="small" />, onClick: () => onSelect(id) },
      { key: 'scores', label: t('strategic.results.scores'), icon: <InsightsIcon fontSize="small" />, onClick: () => onScores(id) },
      ...links(row),
      { key: 'sync', label: t('strategic.results.syncCrm'), icon: <SyncIcon fontSize="small" />, onClick: () => toCrm(id) },
      { key: 'refresh', label: t('strategic.results.refresh'), icon: <RefreshIcon fontSize="small" />, onClick: () => research({ id, name }, name) },
      ...(onAnchor ? [{ key: 'anchor', label: t('strategic.results.makeAnchor'), icon: <HubIcon fontSize="small" />, onClick: () => onAnchor(id) }] : []),
    ];
  };

  return { menu, refreshAll: (name: string) => research(null, name) };
}
