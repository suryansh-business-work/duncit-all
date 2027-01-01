import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { autoPodQueueSections, type AutoPodCardChrome, type AutoPodRow } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { GroupLabel } from '@/components/host-manage/GroupLabel';
import { LoadingIndicator } from '@/components/LoadingIndicator';
import { AutoPodCard } from '@/components/auto-pods/AutoPodCard';

/** Draws a row's control; `dismiss` closes the card's details sheet first. */
export type AutoPodRowControl = (row: AutoPodRow, dismiss: () => void) => ReactNode;

const noAction: AutoPodRowControl = () => null;
const NO_EARNINGS: Readonly<Record<string, number>> = {};

interface SectionProps extends AutoPodCardChrome {
  heading: string;
  rows: AutoPodRow[];
  renderAction: AutoPodRowControl;
  renderEarningsAction: AutoPodRowControl;
  earnings: Readonly<Record<string, number>>;
  /** Rows this viewer is already on. */
  mine: boolean;
}

/** One titled block of cards, hoisted to module scope (S6478). */
function AutoPodSection({
  heading,
  rows,
  renderAction,
  renderEarningsAction,
  earnings,
  mine,
  ...chrome
}: Readonly<SectionProps>) {
  return (
    <YStack gap={10}>
      <GroupLabel text={heading} />
      {rows.map((row) => (
        <AutoPodCard
          key={row.id}
          row={row}
          action={(dismiss) => renderAction(row, dismiss)}
          earningsAction={(dismiss) => renderEarningsAction(row, dismiss)}
          earnings={earnings[row.id] ?? null}
          mine={mine}
          {...chrome}
        />
      ))}
    </YStack>
  );
}

interface Props extends AutoPodCardChrome {
  rows: AutoPodRow[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  /** The role's button for a row it can still act on. */
  renderAction: AutoPodRowControl;
  /** Anything to show on a row this viewer already enrolled in. */
  renderMineAction?: AutoPodRowControl;
  /** The row's "View Potential Earnings" control. */
  renderEarningsAction?: AutoPodRowControl;
  /** This viewer's own figures, by Auto Pod id — they beat the server's. */
  earnings?: Readonly<Record<string, number>>;
}

/**
 * A role's whole Auto Pod queue — the Tamagui twin of `@duncit/auto-pods`'
 * `AutoPodQueue` (rule 27): the same two sections in the same order, with the
 * same empty and error wording, because both ask `autoPodQueueSections()` in
 * `@duncit/utils` which blocks there are and what each is called.
 */
export function AutoPodQueue({
  rows,
  loading,
  error,
  onRetry,
  renderAction,
  renderMineAction,
  renderEarningsAction,
  earnings,
  ...chrome
}: Readonly<Props>) {
  if (loading) return <LoadingIndicator />;

  if (error) {
    return (
      <YStack gap={12} alignItems="flex-start">
        <Text role="alert" testID="auto-pods-error" fontSize={14} color="$danger">
          {chrome.labels.loadFailed}
        </Text>
        <DuncitButton
          testID="auto-pods-retry"
          label={chrome.labels.retry}
          onPress={onRetry}
          variant="soft"
          tone="neutral"
          size="sm"
        />
      </YStack>
    );
  }

  const sections = autoPodQueueSections(rows, chrome.role, chrome.labels);
  if (sections.length === 0) {
    return (
      <Text testID="auto-pods-empty" fontSize={14} color="$muted">
        {chrome.labels.empty(chrome.role)}
      </Text>
    );
  }

  return (
    <YStack gap={20}>
      {sections.map((section) => (
        <AutoPodSection
          key={section.key}
          heading={section.heading}
          rows={section.rows}
          renderAction={
            section.key === 'actionable' ? renderAction : (renderMineAction ?? noAction)
          }
          renderEarningsAction={renderEarningsAction ?? noAction}
          earnings={earnings ?? NO_EARNINGS}
          mine={section.key !== 'actionable'}
          {...chrome}
        />
      ))}
    </YStack>
  );
}
