import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { NotetakerNotesShape } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n';
import { makeNotetakerNotesSchema, toNotetakerNotesInput, toNotetakerNotesValues, type NotetakerNotesFormValues } from './notetaker-notes.types';

/**
 * The notes as a form, opened on the stored notes and opened again whenever
 * the server sends new ones (a save, a regenerate). Submitting hands back the
 * whole notes, so editing one tab never drops the other's changes on the server.
 */
export function useNotesForm(notes: NotetakerNotesShape, onSubmit: (notes: NotetakerNotesShape) => void | Promise<void>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNotetakerNotesSchema(t), [t]);
  const values = useMemo(() => toNotetakerNotesValues(notes), [notes]);
  const form = useForm<NotetakerNotesFormValues>({ defaultValues: values, resolver: zodResolver(schema) as unknown as Resolver<NotetakerNotesFormValues> });
  const { reset, handleSubmit } = form;
  useEffect(() => reset(values), [values, reset]);
  return { form, submit: handleSubmit((edited) => onSubmit(toNotetakerNotesInput(edited))) };
}
