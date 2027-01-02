import { useState, type ReactNode } from 'react';
import { Card, List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EditIcon from '@mui/icons-material/EditOutlined';
import LanIcon from '@mui/icons-material/LanOutlined';
import { isVenueNetworkCameraKind } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { rowHairlinesSx } from '../common/phone';
import CameraEditDialog, { type CameraEdit } from './CameraEditDialog';
import type { CameraDetail } from './cameras.documents';

/** One way of changing a camera: what, as it stands, and a chevron. */
function ManageRow({ icon, title, subtitle, onClick, testId }: Readonly<{ icon: ReactNode; title: string; subtitle: string; onClick: () => void; testId: string }>) {
  return (
    <ListItemButton onClick={onClick} data-testid={testId}>
      <ListItemIcon sx={{ color: 'primary.main' }}>{icon}</ListItemIcon>
      <ListItemText primary={title} secondary={subtitle} />
      <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ListItemButton>
  );
}

/** At phone width: Rename and, for a network camera, Change address, as the rows of one card; each opens its form in a dialog. */
export default function CameraRows({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const [edit, setEdit] = useState<CameraEdit | null>(null);
  return (
    <Card variant="outlined" data-testid="camera-rows">
      <List disablePadding sx={rowHairlinesSx}>
        <ManageRow icon={<EditIcon />} title={t('venueSmartCameras.cameras.detail.rename')} subtitle={camera.name} onClick={() => setEdit('rename')} testId="camera-row-rename" />
        {isVenueNetworkCameraKind(camera.kind) ? (
          <ManageRow
            icon={<LanIcon />}
            title={t('venueSmartCameras.cameras.detail.changeAddress')}
            subtitle={t('venueSmartCameras.cameras.detail.changeAddressHint')}
            onClick={() => setEdit('address')}
            testId="camera-row-address"
          />
        ) : null}
      </List>
      {edit ? <CameraEditDialog camera={camera} edit={edit} onClose={() => setEdit(null)} /> : null}
    </Card>
  );
}
