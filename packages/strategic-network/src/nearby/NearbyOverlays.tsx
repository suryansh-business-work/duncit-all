import { ShortlistForm } from '../forms/shortlist';
import NearbyContactDrawer, { type NearbyContactActions } from './NearbyContactDrawer';
import NearbyPdfDialog from './NearbyPdfDialog';
import NearbyShortlistsDrawer from './NearbyShortlistsDrawer';
import type { useNearbyActions } from './useNearbyActions';

export interface Picked {
  ids: string[];
  clear: () => void;
}

export type Panel = 'pdf' | 'shortlists' | null;

interface Props {
  anchorId: string;
  canManage: boolean;
  contactId: string | null;
  contactActions?: NearbyContactActions;
  panel: Panel;
  picked: Picked | null;
  shortlist: ReturnType<typeof useNearbyActions>['shortlist'];
  onContact: (id: string | null) => void;
  onPanel: (panel: Panel) => void;
  onPicked: (picked: Picked | null) => void;
}

const nothing = () => undefined;

/** What opens over the workspace: an open contact, the shortlists, the PDF and the form that names a shortlist. */
export default function NearbyOverlays({ anchorId, canManage, contactId, contactActions, panel, picked, shortlist, onContact, onPanel, onPicked }: Readonly<Props>) {
  return (
    <>
      {contactId ? <NearbyContactDrawer key={contactId} anchorId={anchorId} recordId={contactId} onClose={() => onContact(null)} actions={contactActions} /> : null}
      {panel === 'shortlists' ? <NearbyShortlistsDrawer anchorId={anchorId} canManage={canManage} onClose={() => onPanel(null)} /> : null}
      {panel === 'pdf' ? <NearbyPdfDialog anchorId={anchorId} onClose={() => onPanel(null)} onShortlist={(ids) => onPicked({ ids, clear: nothing })} /> : null}
      {picked ? (
        <ShortlistForm
          onClose={() => onPicked(null)}
          onSubmit={async (values) => {
            if (!(await shortlist(picked.ids, values))) return;
            onPicked(null);
            picked.clear();
          }}
        />
      ) : null}
    </>
  );
}
