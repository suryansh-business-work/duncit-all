import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { fireAndForget, logs } from '@duncit/logs';

import type { AiTagging } from '@/features/wa/useAiTagging';
import type { Selection } from '@/features/wa/useSelection';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { BulkBar, type BulkAction } from '@/screens/wa/BulkBar';

interface Props {
  picked: Selection;
  tagging: AiTagging;
  onEdit: () => void;
  onDelete: () => void;
  onSelectRows: () => void;
}

/** What can be done with the ticked leads, a range of rows, or every lead the view matches. */
export function LeadsBulkBar({ picked, tagging, onEdit, onDelete, onSelectRows }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { count, range, total } = picked;
  if (total === 0) return null;
  const selected = () => {
    if (range)
      return t('crmWaLeads.bulk.rowsSelected', {
        count,
        vars: { from: range.from, to: range.to },
      });
    return count === 0 ? t('crmWaLeads.bulk.none') : t('crmWaLeads.bulk.selected', { count });
  };
  const tag = () =>
    fireAndForget(
      tagging.start({ mode: 'LEADS', selection: picked.input() }),
      logs.crmApp,
      'crm-app/UserLeads',
      'tag',
    );
  const actions: BulkAction[] = [
    {
      key: 'send',
      label: t('crmWaLeads.bulk.send'),
      icon: 'send',
      onPress: () => navigation.navigate('WaBulkSend', { selection: picked.input(), count }),
    },
    { key: 'edit', label: t('shell.common.edit'), icon: 'edit', onPress: onEdit },
    {
      key: 'tag',
      label: t('crmWaLeads.bulk.tag'),
      icon: 'auto-awesome',
      onPress: tag,
      loading: tagging.busy,
      disabled: tagging.running,
    },
    {
      key: 'delete',
      label: t('shell.common.delete'),
      icon: 'delete',
      onPress: onDelete,
      danger: true,
    },
  ];
  return (
    <BulkBar
      label={t('crmWaLeads.bulk.label')}
      status={selected()}
      selection={picked}
      selectAllLabel={t('crmWaLeads.bulk.selectAll', { count: total })}
      selectRows={{ label: t('crmWaLeads.bulk.selectRows'), onPress: onSelectRows }}
      clearLabel={t('crmWaLeads.bulk.clear')}
      actions={actions}
      testID="wa-leads-bar"
    />
  );
}
