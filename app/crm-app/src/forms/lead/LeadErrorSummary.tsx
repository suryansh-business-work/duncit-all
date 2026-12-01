import { ScrollView } from 'react-native';
import { Text, YStack } from 'tamagui';
import type { CrmFieldIssue } from '@duncit/utils';

import { RADII } from '@/constants/design';
import { issueLabel } from '@/features/leads/editor/issueLabel';
import type { LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';

/** The list scrolls past this, so it never covers the form. */
const MAX_HEIGHT = 132;

interface Props {
  kind: LeadKind;
  issues: readonly CrmFieldIssue[];
}

/** Everything that stops the save, each field by its name with what to fix — the portal's list above the form. */
export function LeadErrorSummary({ kind, issues }: Readonly<Props>) {
  const { t } = useTranslation();
  if (issues.length === 0) return null;
  return (
    <YStack
      role="alert"
      aria-live="assertive"
      backgroundColor="$dangerSoft"
      borderRadius={RADII.sm}
      padding="$2.5"
      gap="$1"
      testID="lead-form-invalid"
    >
      <Text color="$danger" fontWeight="700">
        {t('crm.prospectLeads.validationErrors', { count: issues.length })}
      </Text>
      <ScrollView style={{ maxHeight: MAX_HEIGHT }} nestedScrollEnabled>
        {issues.map((issue) => (
          <Text key={issue.path} fontSize="$3" testID={`lead-issue-${issue.path}`}>
            <Text fontWeight="700">{`${issueLabel(kind, issue.path, t)}: `}</Text>
            {issue.message}
          </Text>
        ))}
      </ScrollView>
    </YStack>
  );
}
