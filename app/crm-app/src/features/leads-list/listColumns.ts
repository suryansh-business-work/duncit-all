import { useMemo } from 'react';
import { formatDate } from '@duncit/datetime';
import { CRM_QUALIFICATION_KEY, CRM_VERIFICATION_KEY, crmKeyOr } from '@duncit/utils';

import { displayDateTime } from '@/features/reminders/reminderTime';
import type { ListColumn, ListSource } from '@/features/list-tools';
import type { Translate } from '@/i18n/fallback';
import { fixedFilterChoices } from './filterFields';
import type { LeadListKind, LeadListRow } from './listKinds';
import type { useLeadListState } from './useLeadListState';

/** "Android, Web", in the portal's display order; '' when none was ever used. */
export function platformNames(platforms: readonly string[], t: Translate): string {
  const used = new Set(platforms);
  return fixedFilterChoices(t)
    .platforms.filter((platform) => used.has(platform.value))
    .map((platform) => platform.label)
    .join(', ');
}

/** A stored day in the platform's date format; '' for none, or one that cannot be read. */
export function displayDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : formatDate(date);
}

/** Devices and Last activity of the matched Duncit account, as the portal's columns read them. */
function matchedColumns(t: Translate): ListColumn<LeadListRow>[] {
  const dash = t('crmApp.common.dash');
  return [
    {
      header: t('crm.matchedUser.devices'),
      value: ({ matched_user: matched }) =>
        matched ? platformNames(matched.platforms_used, t) : t('crm.matchedUser.notOnDuncit'),
    },
    {
      header: t('crm.matchedUser.lastActivity'),
      value: ({ matched_user: matched }) =>
        matched
          ? displayDateTime(matched.last_activity_at) || t('crm.matchedUser.noActivity')
          : dash,
    },
  ];
}

/** Every column of the portal's lead table, shown or hidden there, in its order: what a download holds. */
export function leadListColumns(
  kind: LeadListKind,
  nearby: boolean,
  t: Translate,
): ListColumn<LeadListRow>[] {
  const dash = t('crmApp.common.dash');
  const { extraHeader } = kind.copy;
  return [
    { header: t(kind.copy.nameHeader), value: (row) => row.name || dash },
    ...(nearby
      ? [{ header: t('crm.nearby.distance'), value: (row: LeadListRow) => row.distance_km ?? null }]
      : []),
    { header: t('crm.leadQuality.columnHeader'), value: (row) => row.quality?.score ?? null },
    {
      header: t('crm.leadQualityTab.qualificationColumn'),
      value: ({ quality }) =>
        quality
          ? t(
              crmKeyOr(
                CRM_QUALIFICATION_KEY,
                quality.qualification,
                'crm.leadQuality.pendingVerification',
              ),
            )
          : '',
    },
    {
      header: t('crm.leadQualityTab.verificationColumn'),
      value: ({ quality }) =>
        quality
          ? t(
              crmKeyOr(
                CRM_VERIFICATION_KEY,
                quality.verification,
                'crm.leadQuality.verificationPending',
              ),
            )
          : '',
    },
    ...(kind.matchedUser ? matchedColumns(t) : []),
    ...(extraHeader
      ? [{ header: t(extraHeader), value: (row: LeadListRow) => row.extra || dash }]
      : []),
    { header: t('shell.common.email'), value: (row) => row.contacts[0]?.email ?? '' },
    { header: t('crm.common.city'), value: (row) => row.city ?? dash },
    { header: t('shell.common.status'), value: (row) => row.lead_status },
    { header: t('crm.common.priority'), value: (row) => row.priority },
    { header: t('crm.common.superCategory'), value: (row) => row.super_category?.name ?? dash },
    { header: t('crm.forms.assignedTo'), value: (row) => row.assigned_to || dash },
    {
      header: t('crm.leadList.followUp'),
      value: (row) => displayDay(row.next_follow_up_date) || dash,
    },
    { header: t('shell.common.created'), value: (row) => displayDay(row.created_at) || dash },
  ];
}

/** The listing as the shared list tools see it: its columns, its rows and the server table behind it. */
export function useLeadListSource(
  state: ReturnType<typeof useLeadListState>,
  t: Translate,
): ListSource<LeadListRow> {
  const { definition, nearbyOn, list } = state;
  const { rows, total, view, readPage } = list;
  return useMemo(
    () => ({
      id: definition.tableId,
      label: t(definition.copy.title),
      columns: leadListColumns(definition, nearbyOn, t),
      rows,
      total,
      fetchPage: readPage,
      // `near` goes along only while a nearby search is on, as the portal's table sends it.
      table: {
        name: definition.table,
        variables: view.near ? { query: view.query, near: view.near } : { query: view.query },
      },
    }),
    [definition, nearbyOn, t, rows, total, readPage, view],
  );
}
