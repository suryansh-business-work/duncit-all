import { useState } from 'react';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../../app-builds/queries';
import type { MobileApp } from '../queries';
import StoreChecklistDialog from './StoreChecklistDialog';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
}

/** Opens the pre-flight check of one application on one store. Mounted per opening, so it always reads fresh. */
export default function PreflightButton({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <DuncitButton startIcon={<FactCheckIcon />} onClick={() => setOpen(true)} data-testid="preflight-button">
        {t('techMobile.preflightButton')}
      </DuncitButton>
      {open && <StoreChecklistDialog app={app.app} appName={app.name} platform={platform} onClose={() => setOpen(false)} />}
    </>
  );
}
