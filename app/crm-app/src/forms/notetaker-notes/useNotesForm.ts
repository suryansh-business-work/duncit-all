import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { NotetakerNotesShape } from '@duncit/forms/schemas';

import { CrmAppNotetakerUpdateNotesDocument } from '@/graphql/notetaker';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import {
  makeNotetakerNotesSchema,
  toNotetakerNotesInput,
  toNotetakerNotesValues,
  type NotetakerNotesValues,
} from './notetaker-notes.types';

/**
 * One form for a meeting's notes, shared by the Summary and Action items tabs
 * (each saves the whole notes, as the portal does). New notes from the server
 * (written again, read again) replace the boxes unless something was typed.
 */
export function useNotesForm(
  id: string,
  notes: NotetakerNotesShape | null | undefined,
  onSaved: () => void,
) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<NotetakerNotesValues>(makeNotetakerNotesSchema(t)),
    [t],
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<NotetakerNotesValues, any>({
    defaultValues: toNotetakerNotesValues(notes),
    resolver,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const stored = JSON.stringify(notes ?? null);
  const { reset, formState } = form;

  useEffect(() => {
    if (!formState.isDirty) reset(toNotetakerNotesValues(JSON.parse(stored)));
    // Only a change on the server resets the boxes; typing must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, reset]);

  const save = form.handleSubmit(async (values) => {
    setError(null);
    setSaved(false);
    try {
      await gqlRequest(CrmAppNotetakerUpdateNotesDocument, {
        id,
        notes: toNotetakerNotesInput(values),
      });
      reset(values);
      setSaved(true);
      haptics.success();
      onSaved();
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    }
  });

  return { form, save, error, saved };
}

export type NotesForm = ReturnType<typeof useNotesForm>;
