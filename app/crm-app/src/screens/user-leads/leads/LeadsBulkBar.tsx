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
}

/** What can be done with the ticked leads, or with every lead the view matches. */
export function LeadsBulkBar({ picked, tagging, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { count, all, total } = picked;
  if (total === 0) return null;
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
      // All matching cannot be deleted at once; the bar says so.
      disabled: all,
      danger: true,
    },
  ];
  return (
    <BulkBar
      label={t('crmWaLeads.bulk.label')}
      status={count === 0 ? t('crmWaLeads.bulk.none') : t('crmWaLeads.bulk.selected', { count })}
      selection={picked}
      selectAllLabel={t('crmWaLeads.bulk.selectAll', { count: total })}
      clearLabel={t('crmWaLeads.bulk.clear')}
      actions={actions}
      note={all ? t('crmWaLeads.bulk.deleteTicked') : undefined}
      testID="wa-leads-bar"
    />
  );
}
