import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { logs } from '@duncit/logs';
import {
  APPROVED_EDIT_SECTIONS,
  approvedSectionFields,
  categoryLimitOf,
  foodMenuLimitsOf,
  makeVenueRegistrationSchema,
  saveApprovedVenueSection,
  saveVenueSection,
  SECTION_FIELDS,
  sectionAfter,
  submitVenueRegistration,
  taxDocTypesOf,
  venueSectionStates,
  venueToValues,
  type ApprovedSectionKey,
  type EditableSectionKey,
  type RegisterVenueMode,
  type RegisterVenueValues,
  type VenueSectionKey,
} from '@duncit/forms/schemas';

import type { RegistrationRecord } from '@/hooks/useVenueRegistration';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import { registrationApi } from './registrationApi';

/**
 * The venue form's state on the phone: the shared values, rules and save order
 * (`@duncit/forms/schemas`) the Partner app's useRegisterVenueForm runs on, sent
 * with graphql-request. Every save answers whether it went through.
 */
export function useVenueRegistrationForm(
  { venue, locations, account, config }: RegistrationRecord,
  mode: RegisterVenueMode,
) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      makeVenueRegistrationSchema(
        t,
        taxDocTypesOf(config),
        foodMenuLimitsOf(config),
        categoryLimitOf(config),
      ),
    [t, config],
  );
  const form = useForm<RegisterVenueValues, unknown, RegisterVenueValues>({
    resolver: formResolver<RegisterVenueValues>(schema),
    defaultValues: venueToValues(venue, locations, account),
    mode: 'onTouched',
  });
  const [active, setActive] = useState<VenueSectionKey>('details');
  const [venueId, setVenueId] = useState<string | null>(venue?.id ?? null);
  // An approved venue's own documents are locked: new ones are added after them.
  const [lockedDocs, setLockedDocs] = useState(venue?.documents.length ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useWatch({ control: form.control });
  const sectionState = venueSectionStates(schema, form.getValues());

  const open = (section: VenueSectionKey) => {
    setError(null);
    setSaved(false);
    setActive(section);
  };
  const current = () => ({
    values: form.getValues(),
    venueId,
    accountEmail: account.email,
    onVenueId: setVenueId,
  });

  /** One write: busy while it runs, the server's own reason when it is refused. */
  const attempt = async <T>(step: string, write: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    try {
      return await write();
    } catch (e) {
      logs.mobileApp.warn('venueRegistration', step, { error: e, venue_id: venueId });
      setError(toErrorMessage(e, t('partners.venueSetup.saveFailed')));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveSection = async (section: EditableSectionKey) => {
    open(section);
    // The server stores the details first and gates every later step on them.
    if (section !== 'details' && !(await form.trigger(SECTION_FIELDS.details))) {
      setActive('details');
      setError(t('partners.registerVenuePage.detailsFirst'));
      return;
    }
    if (!(await form.trigger(SECTION_FIELDS[section]))) return;
    const done = await attempt('save', async () => {
      await saveVenueSection(registrationApi, section, current());
      return true;
    });
    const next = sectionAfter(section);
    if (done && next) setActive(next);
  };

  const saveApproved = async (section: EditableSectionKey) => {
    open(section);
    if (!venueId || !APPROVED_EDIT_SECTIONS.has(section)) return;
    if (!(await form.trigger(approvedSectionFields(section)))) return;
    const done = await attempt('saveApproved', async () => {
      await saveApprovedVenueSection(registrationApi, section as ApprovedSectionKey, {
        values: form.getValues(),
        venueId,
        originalDocCount: lockedDocs,
      });
      return true;
    });
    if (!done) return;
    // What was just added is verified next: it can no longer be taken off here.
    if (section === 'documents') setLockedDocs(form.getValues('documents').length);
    setSaved(true);
  };

  /** Stores every step, then sends the venue for review; answers its id, or null when it was not sent. */
  const submit = async (): Promise<string | null> => {
    setError(null);
    if (!(await form.trigger())) {
      // Opens the first section marked incomplete, so the owner lands on what to fix.
      (Object.keys(SECTION_FIELDS) as EditableSectionKey[])
        .filter((key) => sectionState[key] === 'incomplete')
        .slice(0, 1)
        .forEach(setActive);
      setError(t('partners.registerVenuePage.fixHighlighted'));
      return null;
    }
    return attempt('submit', () => submitVenueRegistration(registrationApi, current()));
  };

  return {
    form,
    mode,
    active,
    open,
    venueId,
    lockedDocs,
    sectionState,
    error,
    saved,
    busy,
    saveSection,
    saveApproved,
    submit,
  };
}

export type VenueRegistrationFormState = ReturnType<typeof useVenueRegistrationForm>;
