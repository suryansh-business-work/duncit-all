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
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import { useExtraction } from '../extraction';
import { WA_RESOLVE_HIDDEN_NUMBERS } from './browser.gql';

interface Props {
  accounts: readonly WaAccount[];
  /** The number of the account shown, which is then the one read; '' reads every connected one. */
  account: string;
  /** The contacts changed, so the open table reads them again. */
  onChanged: () => void;
}

/** Extract (with or without reading recent messages) and looking up the numbers WhatsApp hides. */
export default function ExtractButtons({ accounts, account, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const usable = accounts.filter((item) => item.status === 'CONNECTED' && (account === '' || item.phone === account));
  const connected = usable.length > 0;
  const offHint = account === '' ? t('crmWaGen.common.notConnected') : t('crmWaGen.accounts.notConnected');
  const { start, starting, job } = useExtraction();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [resolveHidden, resolving] = useMutation<{ waResolveHiddenNumbers: number }>(WA_RESOLVE_HIDDEN_NUMBERS);
  const running = job?.status === 'RUNNING' || starting;
  const off = !connected || running;

  const extract = (readMessages: boolean) => {
    setMenu(null);
    fireAndForget(start(readMessages, account === '' ? null : usable[0].id), logs.portal.crm, 'ExtractButtons', 'extract');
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
      <Tooltip title={connected ? t('crmWaGen.extract.hiddenHint') : offHint}>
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
      <Tooltip title={connected ? t('crmWaGen.extract.noLeads') : offHint}>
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
