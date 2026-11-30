import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Menu, MenuItem, Stack, Tooltip } from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import BoltIcon from '@mui/icons-material/Bolt';
import ManageSearchIcon from '@mui/icons-material/ManageSearch';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { notify, notifyError } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { useExtraction } from '../extraction';
import { WA_RESOLVE_HIDDEN_NUMBERS } from './browser.gql';

interface Props {
  connected: boolean;
  /** The contacts changed, so the open table reads them again. */
  onChanged: () => void;
}

/** Extract (with or without reading recent messages) and looking up the numbers WhatsApp hides. */
export default function ExtractButtons({ connected, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { start, starting, job } = useExtraction();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [resolveHidden, resolving] = useMutation<{ waResolveHiddenNumbers: number }>(WA_RESOLVE_HIDDEN_NUMBERS);
  const running = job?.status === 'RUNNING' || starting;
  const off = !connected || running;

  const extract = (readMessages: boolean) => {
    setMenu(null);
    fireAndForget(start(readMessages), logs.portal.crm, 'ExtractButtons', 'extract');
  };
  const findHidden = async () => {
    try {
      const { data } = await resolveHidden();
      const count = data?.waResolveHiddenNumbers ?? 0;
      notify(count > 0 ? t('crmWaGen.extract.hiddenFound', { count }) : t('crmWaGen.extract.hiddenNone'), count > 0 ? 'success' : 'info');
      onChanged();
    } catch (error) {
      logs.portal.crm.error('ExtractButtons', 'findHidden', { error });
      notifyError(parseApiError(error));
    }
  };

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <Tooltip title={connected ? t('crmWaGen.extract.hiddenHint') : t('crmWaGen.common.notConnected')}>
        <span>
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<ManageSearchIcon />}
            loading={resolving.loading}
            disabled={off}
            onClick={() => fireAndForget(findHidden(), logs.portal.crm, 'ExtractButtons', 'hidden')}
          >
            {t('crmWaGen.extract.hidden')}
          </DuncitButton>
        </span>
      </Tooltip>
      <Tooltip title={connected ? t('crmWaGen.extract.noLeads') : t('crmWaGen.common.notConnected')}>
        <Stack direction="row" component="span">
          <DuncitButton size="small" variant="contained" startIcon={<BoltIcon />} disabled={off} onClick={() => extract(false)}>
            {running ? t('crmWaGen.extract.running') : t('crmWaGen.extract.main')}
          </DuncitButton>
          <DuncitIconButton
            size="small"
            color="primary"
            disabled={off}
            aria-label={t('crmWaGen.extract.more')}
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            onClick={(event) => setMenu(event.currentTarget)}
          >
            <ArrowDropDownIcon />
          </DuncitIconButton>
        </Stack>
      </Tooltip>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => extract(false)}>{t('crmWaGen.extract.main')}</MenuItem>
        <MenuItem onClick={() => extract(true)}>{t('crmWaGen.extract.withMessages')}</MenuItem>
      </Menu>
    </Stack>
  );
}
