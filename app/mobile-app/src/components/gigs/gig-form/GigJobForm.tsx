import { useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ScrollView, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { makeGigJobSchema } from '@duncit/forms/schemas';
import {
  GIG_FORM_STEPS,
  gigFormStepMoves,
  gigJobFormOptions,
  type GigCategory,
  type GigJobFormValues,
  type GigPosterRole,
} from '@duncit/utils';

import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { GigContactFields } from './GigContactFields';
import { GigFormDock } from './GigFormDock';
import { GigFormProgress } from './GigFormProgress';
import { GigWhatFields } from './GigWhatFields';
import { GigWhenWhereFields } from './GigWhenWhereFields';

const LAST = GIG_FORM_STEPS.length - 1;

interface Props {
  initialValues: GigJobFormValues;
  categories: readonly GigCategory[];
  posterRoles: readonly GigPosterRole[];
  editing: boolean;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (values: GigJobFormValues) => Promise<void>;
  onCancel: () => void;
}

/** Post or edit a gig in three steps: what is needed, when and where, and who to call. mWeb twin: gig-job.form. */
export function GigJobForm({
  initialValues,
  categories,
  posterRoles,
  editing,
  busy,
  errorMessage,
  onSubmit,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const dockRoom = useMeasuredHeight();
  const schema = useMemo(() => makeGigJobSchema(t), [t]);
  const { control, handleSubmit, getValues, setValue, trigger } = useForm<GigJobFormValues>(
    gigJobFormOptions<Resolver<GigJobFormValues>>(initialValues, zodResolver(schema)),
  );

  const { next, showRefused } = gigFormStepMoves(step, setStep, (fields) => trigger(fields));
  const forward = () => fireAndForget(step < LAST ? next() : handleSubmit(onSubmit, showRefused)());

  return (
    <>
      <ScrollView
        flex={1}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 24 + dockRoom.height,
        }}
      >
        <YStack gap={16} testID="gig-job-form">
          <GigFormProgress step={step} />
          {errorMessage ? (
            <Text role="alert" fontSize={13} color="$danger" testID="gig-form-error">
              {errorMessage}
            </Text>
          ) : null}
          {step === 0 ? (
            <GigWhatFields
              control={control}
              getValues={getValues}
              setValue={setValue}
              categories={categories}
              posterRoles={posterRoles}
            />
          ) : null}
          {step === 1 ? <GigWhenWhereFields control={control} /> : null}
          {step === LAST ? <GigContactFields control={control} /> : null}
        </YStack>
      </ScrollView>
      <GigFormDock
        step={step}
        editing={editing}
        busy={busy}
        onForward={forward}
        onCancel={onCancel}
        onPrevious={() => setStep(step - 1)}
        onLayout={dockRoom.onLayout}
      />
    </>
  );
}
