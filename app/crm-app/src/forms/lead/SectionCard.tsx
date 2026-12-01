import { useEffect, useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useFormState, type Control } from 'react-hook-form';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { crmSectionErrorCount } from '@duncit/utils';

import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadFormValues } from '@/features/leads/editor/values';

/** Expand all / Collapse all: `n` grows with each press, and the cards follow `open`. */
export interface ExpandSignal {
  n: number;
  open: boolean;
}

interface Props {
  title: string;
  control: Control<LeadFormValues>;
  /** The form values the card covers; their errors are counted on its header. */
  paths: readonly string[];
  defaultOpen: boolean;
  signal: ExpandSignal;
  children: ReactNode;
  testID: string;
}

/**
 * One section of the lead editor, the portal's FormAccordion as a card: its
 * header opens and closes it, turns red with how many fields are wrong, and a
 * failed save opens every card that has one. What was once opened stays
 * mounted behind a closed header, so an upload or half-typed word is kept.
 */
export function SectionCard({
  title,
  control,
  paths,
  defaultOpen,
  signal,
  children,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { errors, touchedFields, submitCount } = useFormState({ control });
  const [open, setOpen] = useState(defaultOpen);
  const [opened, setOpened] = useState(defaultOpen);
  const errorCount = crmSectionErrorCount({ errors, touchedFields, submitCount }, paths);
  const wrong = errorCount > 0;

  useEffect(() => {
    if (signal.n > 0) setOpen(signal.open);
  }, [signal]);
  useEffect(() => {
    if (submitCount > 0 && wrong) setOpen(true);
  }, [submitCount, wrong]);
  useEffect(() => {
    if (open) setOpened(true);
  }, [open]);

  const label = wrong
    ? t('crmApp.editor.sectionErrors', { count: errorCount, vars: { title, count: errorCount } })
    : title;
  const ink = wrong ? theme.danger?.val : theme.muted?.val;

  return (
    <YStack
      backgroundColor="$surface"
      borderRadius={RADII.md}
      borderWidth={1}
      borderColor={wrong ? '$danger' : '$borderColor'}
      overflow="hidden"
    >
      <XStack
        role="button"
        aria-label={label}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        minHeight={MOBILE.touch}
        paddingHorizontal="$4"
        gap="$2"
        alignItems="center"
        backgroundColor={wrong ? '$dangerSoft' : 'transparent'}
        pressStyle={{ backgroundColor: '$hover' }}
        testID={testID}
      >
        {wrong ? <MaterialIcons name="error-outline" size={MOBILE.iconSm} color={ink} /> : null}
        <Text flex={1} fontWeight="700" fontSize="$5" color={wrong ? '$danger' : '$color'}>
          {title}
        </Text>
        {wrong ? (
          <Text color="$danger" fontSize="$2" fontWeight="700" testID={`${testID}-errors`}>
            {t('crm.forms.sections.errors', { count: errorCount })}
          </Text>
        ) : null}
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={MOBILE.icon} color={ink} />
      </XStack>
      {open || opened ? (
        <YStack display={open ? 'flex' : 'none'} padding="$4" paddingTop="$2" gap="$3">
          {children}
        </YStack>
      ) : null}
    </YStack>
  );
}
