import { useCallback, useState } from 'react';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BookmarkAddIcon from '@mui/icons-material/BookmarkAdd';
import BookmarksIcon from '@mui/icons-material/Bookmarks';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import { useMutation, useQuery } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { attempt, StrategicNetwork, useStrategicTranslation } from '@duncit/strategic-network';
import ResearchDialog from './anchors/ResearchDialog';
import ShortlistsDrawer from './drawers/ShortlistsDrawer';
import { SAVE_STRATEGIC_SHORTLIST, STRATEGIC_ANCHOR_NAME } from './queries';
import { ShortlistForm, type ShortlistFormValues } from './shortlist-form';

interface Props {
  anchorId: string;
  onBack: () => void;
  onAnchor: (id: string) => void;
}

/** One centre's network, with what only onboarding does: start a research here and keep shortlists. */
export default function AnchorNetwork({ anchorId, onBack, onAnchor }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const [researching, setResearching] = useState(false);
  const [showLists, setShowLists] = useState(false);
  const [picked, setPicked] = useState<{ ids: string[]; clear: () => void } | null>(null);
  // Counted up when a research starts, so the network is read afresh and follows it.
  const [run, setRun] = useState(0);
  const { data } = useQuery<{ strategicEntity: { id: string; name: string } }>(STRATEGIC_ANCHOR_NAME, { variables: { id: anchorId } });
  const [save] = useMutation(SAVE_STRATEGIC_SHORTLIST);
  const anchor = data?.strategicEntity;

  const bulkActions = useCallback(
    (ids: string[], clear: () => void) => (
      <DuncitButton size="small" variant="contained" startIcon={<BookmarkAddIcon />} onClick={() => setPicked({ ids, clear })} data-testid="strategic-shortlist">
        {t('strategic.shortlist.save', { count: ids.length })}
      </DuncitButton>
    ),
    [t]
  );

  const keep = async ({ ids, clear }: { ids: string[]; clear: () => void }, values: ShortlistFormValues) => {
    if (!(await attempt(() => save({ variables: { input: { ...values, anchor_id: anchorId, entity_ids: ids } } })))) return;
    notifySuccess(t('strategic.shortlist.saved'));
    setPicked(null);
    clear();
  };

  const toolbar = (
    <>
      <DuncitButton size="small" startIcon={<ArrowBackIcon />} onClick={onBack} data-testid="strategic-back">
        {t('strategic.back')}
      </DuncitButton>
      {anchor ? (
        <DuncitButton size="small" variant="contained" startIcon={<TravelExploreIcon />} onClick={() => setResearching(true)} data-testid="strategic-start">
          {t('strategic.anchors.start')}
        </DuncitButton>
      ) : null}
      <DuncitButton size="small" startIcon={<BookmarksIcon />} onClick={() => setShowLists(true)} data-testid="strategic-shortlists">
        {t('strategic.shortlist.title')}
      </DuncitButton>
    </>
  );

  return (
    <>
      <StrategicNetwork key={`${anchorId}|${run}`} anchorId={anchorId} tableId="onboarding.strategic-network" onAnchor={onAnchor} toolbar={toolbar} bulkActions={bulkActions} />
      {researching && anchor ? (
        <ResearchDialog
          anchors={[anchor]}
          onClose={() => setResearching(false)}
          onStarted={() => {
            setResearching(false);
            setRun((count) => count + 1);
          }}
        />
      ) : null}
      {showLists ? <ShortlistsDrawer anchorId={anchorId} onClose={() => setShowLists(false)} /> : null}
      {picked ? <ShortlistForm onClose={() => setPicked(null)} onSubmit={(values) => keep(picked, values)} /> : null}
    </>
  );
}
