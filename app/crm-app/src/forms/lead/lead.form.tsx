import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, XStack } from 'tamagui';
import { crmFieldIssues } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { sectionPaths } from '@/features/leads/editor/fields';
import { KIND_EDITORS } from '@/features/leads/editor/kinds';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { DuplicateWarnings } from './DuplicateWarnings';
import { FieldControl } from './fields/FieldControl';
import { LeadFormFooter } from './LeadFormFooter';
import { SectionCard, type ExpandSignal } from './SectionCard';
import { makeLeadSchema, type LeadFormProps, type LeadFormValues } from './lead.types';
import { useLeadFormSubmit } from './useLeadFormSubmit';

/**
 * Create or edit a lead of any kind: every section and field of the portal's
 * form, with its rules, as cards that open and close. Save and Save and
 * continue stay pinned at the bottom, above the keyboard, with everything
 * that stops them listed right over them.
 */
export function LeadForm({
  kind,
  leadId,
  initial,
  lists,
  onSubmit,
  onSubmitAndContinue,
  notice,
  onCloseNotice,
  onOpenLead,
  intro,
}: Readonly<LeadFormProps>) {
  const { t } = useTranslation();
  const editor = KIND_EDITORS[kind];
  const [signal, setSignal] = useState<ExpandSignal>({ n: 0, open: true });
  // raw: the shared schema checks only some fields; the rest must reach the save.
  const resolver = useMemo(
    () => formResolver<LeadFormValues>(makeLeadSchema(kind, t), { raw: true }),
    [kind, t],
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<LeadFormValues, any, LeadFormValues>({
    defaultValues: initial,
    resolver,
    mode: 'onChange',
  });
  const { control, setValue } = form;
  const { errors, submitCount, isValid } = form.formState;
  const { status, saving, save, saveAndContinue } = useLeadFormSubmit(
    form,
    onSubmit,
    onSubmitAndContinue,
  );
  // Only what a tried save listed holds it back: with nothing listed, Save runs the check and lists it.
  const issues = submitCount > 0 && !isValid ? crmFieldIssues(errors) : [];
  const context = { kind, control, setValue, lists };
  const expand = (open: boolean) => setSignal(({ n }) => ({ n: n + 1, open }));

  return (
    <FormLayout
      footer={
        <LeadFormFooter
          kind={kind}
          leadId={leadId}
          issues={issues}
          status={status}
          notice={notice}
          onCloseNotice={onCloseNotice}
          saving={saving}
          onSave={save}
          onSaveAndContinue={saveAndContinue}
        />
      }
    >
      {intro ? <Text color="$muted">{intro}</Text> : null}
      {editor.expandAll ? (
        <XStack justifyContent="flex-end" gap="$2">
          <DuncitButton
            label={t('crm.forms.sections.expandAll')}
            onPress={() => expand(true)}
            variant="ghost"
            size="sm"
            testID="lead-expand-all"
          />
          <DuncitButton
            label={t('crm.forms.sections.collapseAll')}
            onPress={() => expand(false)}
            variant="ghost"
            size="sm"
            testID="lead-collapse-all"
          />
        </XStack>
      ) : null}
      {editor.sections.map((section, index) => (
        <SectionCard
          key={section.id}
          title={
            editor.numbered
              ? t('crm.forms.sections.numbered', {
                  vars: { n: index + 1, title: t(section.titleKey) },
                })
              : t(section.titleKey)
          }
          control={control}
          paths={sectionPaths(section)}
          defaultOpen={index === 0}
          signal={signal}
          testID={`lead-section-${section.id}`}
        >
          {section.fields.map((field) => (
            <FieldControl key={field.name} {...context} field={field} />
          ))}
        </SectionCard>
      ))}
      <DuplicateWarnings kind={kind} leadId={leadId} control={control} onOpenLead={onOpenLead} />
    </FormLayout>
  );
}
