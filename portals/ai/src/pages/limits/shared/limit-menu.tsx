import TuneIcon from '@mui/icons-material/Tune';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import type { RowMenuItem } from '@duncit/table';
import type { useTranslation } from '@duncit/shell';
import type { Allowance } from '../queries';
import type { LimitActions } from './useLimitActions';

type Translate = ReturnType<typeof useTranslation>['t'];

const small = { fontSize: 'small' } as const;

/** Nothing to go back from: no limit of its own, no extra, no block. */
const isDefault = (row: Allowance): boolean => !row.custom && row.bonus_usd === 0 && row.state !== 'BLOCKED';

/** What can be done to one allowance, in the order it is usually needed. */
export function limitMenu(row: Allowance, actions: LimitActions, t: Translate): RowMenuItem[] {
  const blocked = row.state === 'BLOCKED';
  return [
    { key: 'limit', label: t('ai.limits.change'), icon: <TuneIcon {...small} />, onClick: () => actions.openLimit(row) },
    ...(row.limit_usd === null ? [] : [{ key: 'extra', label: t('ai.limits.giveExtra'), icon: <AddIcon {...small} />, onClick: () => actions.openExtra(row) }]),
    {
      key: 'block',
      label: blocked ? t('ai.limits.unblock') : t('ai.limits.block'),
      icon: blocked ? <CheckCircleOutlineIcon {...small} /> : <BlockIcon {...small} />,
      destructive: !blocked,
      onClick: () => {
        actions.toggleBlocked(row).catch(() => undefined);
      },
    },
    {
      key: 'reset',
      label: t('ai.limits.reset'),
      icon: <RestartAltIcon {...small} />,
      disabled: isDefault(row),
      onClick: () => {
        actions.resetLimit(row).catch(() => undefined);
      },
    },
  ];
}
