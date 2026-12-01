import type { SheetAction } from '@/components/ActionSheet';
import type { LeadListKind } from '@/features/leads-list/listKinds';
import type { ExcelFile } from '@/features/leads-list/useExcelFiles';
import type { Translate } from '@/i18n/fallback';

interface ToolHandlers {
  /** A nearby search is on, so the item reads "change" rather than start one. */
  nearbyOn: boolean;
  /** Venue, host and ecomm listings open Data › Services Offered, as the portal's do. */
  onManageServices?: () => void;
  onFillWithAi: () => void;
  onImport: () => void;
  onExcelFile: (which: ExcelFile) => void;
  onNearby: () => void;
  onRecalculate: () => void;
  onSelect: () => void;
  onCards: () => void;
}

/** Fill with AI, Template, Import and Export: venue and host listings only, as on the portal. */
const bulkActions = (on: ToolHandlers, t: Translate): SheetAction[] => [
  { key: 'ai', label: t('crm.aiFill.button'), icon: 'auto-fix-high', onPress: on.onFillWithAi },
  {
    key: 'template',
    label: t('crm.components.template'),
    icon: 'description',
    onPress: () => on.onExcelFile('template'),
  },
  { key: 'import', label: t('crm.userLeads.import'), icon: 'file-upload', onPress: on.onImport },
  {
    key: 'export',
    label: t('crm.userLeads.export'),
    icon: 'file-download',
    onPress: () => on.onExcelFile('export'),
  },
];

/**
 * A listing's own tools in the portal's order: the page header's buttons, the
 * table toolbar's, then what a phone adds (select, Show on cards). The shared
 * list tools (download, change log, GET API, bulk delete) follow them.
 */
export function leadToolActions(
  definition: LeadListKind,
  on: ToolHandlers,
  t: Translate,
): SheetAction[] {
  const services: SheetAction[] = on.onManageServices
    ? [
        {
          key: 'services',
          label: t('crm.components.manageServices'),
          icon: 'handyman',
          onPress: on.onManageServices,
        },
      ]
    : [];
  return [
    ...services,
    ...(definition.bulkCreate ? bulkActions(on, t) : []),
    {
      key: 'nearby',
      label: on.nearbyOn ? t('crm.nearby.changeSearch') : t('crm.nearby.button'),
      icon: 'near-me',
      onPress: on.onNearby,
    },
    {
      key: 'recalculate',
      label: t('crm.leadQualityTab.recalculateScores'),
      icon: 'autorenew',
      onPress: on.onRecalculate,
    },
    {
      key: 'select',
      label: t('crmApp.leadList.selectLeads'),
      icon: 'checklist',
      onPress: on.onSelect,
    },
    {
      key: 'cards',
      label: t('crmApp.leadList.showOnCards'),
      icon: 'view-agenda',
      onPress: on.onCards,
    },
  ];
}
