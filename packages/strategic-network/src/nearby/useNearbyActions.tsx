import { useState } from 'react';
import ContactsIcon from '@mui/icons-material/Contacts';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PlaceIcon from '@mui/icons-material/Place';
import RouteIcon from '@mui/icons-material/Route';
import { useMutation } from '@apollo/client/react';
import { notify, notifySuccess } from '@duncit/dialogs';
import type { RowMenuItem } from '@duncit/table';
import { answerOf, attempt } from '../attempt';
import type { ShortlistFormValues } from '../forms/shortlist';
import { useTranslation } from '../i18n';
import type { NearbyMap, NearbyMatch } from '../types';
import { MEASURE_NEARBY, REFRESH_NEARBY, SAVE_NEARBY_SHORTLIST } from './nearbyQueries';

interface Options {
  map: NearbyMap;
  onMap: (map: NearbyMap) => void;
  /** Something on the rows changed. */
  onChanged: () => void;
  onSelect: (id: string) => void;
  onContact: (id: string) => void;
}

const visit = (url: string) => globalThis.open(url, '_blank', 'noopener,noreferrer');

/** What can be done with a nearby list or a match on it. */
export function useNearbyActions({ map, onMap, onChanged, onSelect, onContact }: Options) {
  const { t } = useTranslation();
  const anchorId = map.anchor.id;
  const [busy, setBusy] = useState(false);
  const [again] = useMutation<{ refreshStrategicNearby: NearbyMap }>(REFRESH_NEARBY);
  const [routes] = useMutation<{ measureStrategicNearby: { notes: string[] } }>(MEASURE_NEARBY);
  const [keep] = useMutation(SAVE_NEARBY_SHORTLIST);

  /** Makes the list again from the CRM, with the same address and radius. */
  const refresh = async () => {
    setBusy(true);
    await attempt(async () => {
      onMap(answerOf(await again({ variables: { anchor_id: anchorId } })).refreshStrategicNearby);
      notifySuccess(t('strategic.nearby.refreshDone'));
    });
    setBusy(false);
  };

  const measure = (record_ids: string[]) =>
    attempt(async () => {
      const { notes } = answerOf(await routes({ variables: { anchor_id: anchorId, record_ids } })).measureStrategicNearby;
      if (notes.length > 0) notify(notes.join(' '), 'warning');
      else notifySuccess(t('strategic.nearby.measured'));
      onChanged();
    });

  const shortlist = (record_ids: string[], values: ShortlistFormValues) =>
    attempt(async () => {
      await keep({ variables: { input: { ...values, anchor_id: anchorId, record_ids } } });
      notifySuccess(t('strategic.shortlist.saved'));
    });

  const menu = (row: NearbyMatch): RowMenuItem[] => {
    const { record_id: id } = row;
    const links = [
      { key: 'crm', label: t('strategic.anchor.openCrm'), url: row.crm_url },
      { key: 'partner', label: t('strategic.anchor.openPartner'), url: row.partner_url },
      { key: 'directions', label: t('strategic.anchor.directions'), url: row.directions_url },
    ].flatMap(({ key, label, url }) => (url ? [{ key, label, icon: <OpenInNewIcon fontSize="small" />, onClick: () => visit(url) }] : []));
    return [
      { key: 'map', label: t('strategic.results.onMap'), icon: <PlaceIcon fontSize="small" />, onClick: () => onSelect(id) },
      ...(map.can_manage && row.has_contact ? [{ key: 'contact', label: t('strategic.results.viewContact'), icon: <ContactsIcon fontSize="small" />, onClick: () => onContact(id) }] : []),
      ...(map.can_manage ? [{ key: 'measure', label: t('strategic.nearby.measure'), icon: <RouteIcon fontSize="small" />, onClick: () => measure([id]) }] : []),
      ...links,
    ];
  };

  return { busy, refresh, measure, shortlist, menu };
}
