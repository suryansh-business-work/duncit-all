import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTabParam } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import {
  APPROVED_EDIT_SECTIONS,
  approvedSectionFields,
  saveApprovedVenueSection,
  saveVenueSection,
  sectionAfter,
  sectionsForMode,
  submitVenueRegistration,
  venueSectionStates,
  venueToValues,
  type ApprovedSectionKey,
  type EditableSectionKey,
  type VenueRegistrationApi,
} from '@duncit/forms/schemas';
import { FINAL, STEP1, STEP2, STEP3, UPDATE_APPROVED_VENUE } from '../queries';
import { SECTION_FIELDS, registerVenueSchema } from './register-venue.schema';
import {
  blankRegisterVenueValues,
  NO_CATEGORY_LIMIT,
  NO_FOOD_LIMITS,
  type FoodLimits,
  type RegisterVenueMode,
  type RegisterVenueValues,
  type TaxDocTypes,
  type VenueSectionKey,
} from './register-venue.types';

interface Options {
  venue: any;
  locations: any[];
  account: { name: string; email: string };
  mode: RegisterVenueMode;
  /** From the registration config — the document each tax-id switch requires. */
  taxDocTypes?: TaxDocTypes;
  /** From the registration config — the caps on the food menu and its ordering. */
  foodLimits?: FoodLimits;
  /** From the registration config — the most categories one venue may have. */
  categoryLimit?: number;
  onPersisted: () => Promise<unknown>;
}

export function useRegisterVenueForm({
  venue,
  locations,
  account,
  mode,
  taxDocTypes,
  foodLimits = NO_FOOD_LIMITS,
  categoryLimit = NO_CATEGORY_LIMIT,
  onPersisted,
}: Readonly<Options>) {
  const { t } = useTranslation();
  // Rebuilt only when the reader's language or the config changes, not on every
  // render — registerVenueSchema() constructs a fresh Zod object each call.
  const gstinDocType = taxDocTypes?.has_gstin ?? '';
  const panDocType = taxDocTypes?.has_pan ?? '';
  const { food_menu_limit, food_image_limit, food_price_max, food_discount_max_pct } = foodLimits;
  const { food_video_limit, food_table_limit } = foodLimits;
  const schema = useMemo(
    () =>
      registerVenueSchema(
        t,
        { has_gstin: gstinDocType, has_pan: panDocType },
        { food_menu_limit, food_image_limit, food_price_max, food_discount_max_pct, food_video_limit, food_table_limit },
        categoryLimit
      ),
    [
      t,
      gstinDocType,
      panDocType,
      food_menu_limit,
      food_image_limit,
      food_price_max,
      food_discount_max_pct,
      food_video_limit,
      food_table_limit,
      categoryLimit,
    ]
  );
  // Scoped to the MODE's sections, so an approved venue cannot be deep-linked
  // to ?selectedtab=review — a section its rail does not offer and its form
  // would render as nothing.
  const sectionTabs = useTabParam<VenueSectionKey>({
    items: sectionsForMode(mode).map((section) => ({ value: section.key, label: t(section.labelKey) })),
    fallback: 'details',
  });
  const active = sectionTabs.value;
  const setActive = sectionTabs.onChange;
  const [venueId, setVenueId] = useState<string | null>(venue?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const hydratedFor = useRef<string | null>(null);
  // Documents the venue already had — those rows are append-only after approval.
  const originalDocCount = venue?.documents?.length ?? 0;

  const form = useForm<RegisterVenueValues, any, RegisterVenueValues>({
    resolver: zodResolver(schema) as unknown as Resolver<RegisterVenueValues, any, RegisterVenueValues>,
    defaultValues: blankRegisterVenueValues,
    mode: 'onBlur',
  });

  // Hydrate once per venue+account combo; refetches after a section save keep
  // the same venue id, so unsaved edits in other sections are not clobbered.
  // When /new gains an id from the first save, adopt the id without resetting —
  // the form itself is the source of the just-saved values.
  useEffect(() => {
    const key = `${venue?.id ?? 'new'}:${account.email}`;
    if (hydratedFor.current === key) return;
    const adoptingFreshSave =
      Boolean(hydratedFor.current?.startsWith('new:')) && Boolean(venue?.id) && form.formState.isDirty;
    hydratedFor.current = key;
    setVenueId(venue?.id ?? null);
    if (!adoptingFreshSave) form.reset(venueToValues(venue, locations, account));
  }, [venue, locations, account, form]);

  const [saveStep1, s1] = useMutation<any>(STEP1);
  const [saveStep2, s2] = useMutation<any>(STEP2);
  const [saveStep3, s3] = useMutation<any>(STEP3);
  const [submitFinal, sf] = useMutation<any>(FINAL);
  const [saveApproved, sa] = useMutation<any>(UPDATE_APPROVED_VENUE);
  const busy = s1.loading || s2.loading || s3.loading || sf.loading || sa.loading;

  // Live section completion for the rail: map zod issue paths back to sections.
  // watch() subscribes this hook to every change; compute per render (no memo —
  // RHF may hand back a mutated stable reference, which would go stale in one).
  const values = form.watch();
  const sectionState = venueSectionStates(schema, values);

  const api: VenueRegistrationApi = {
    saveDetails: async (input, venue_id) => (await saveStep1({ variables: { input, venue_id } })).data?.submitVenueStep1?.id,
    saveDocuments: (input, venue_id) => saveStep2({ variables: { input, venue_id } }),
    saveOwner: (input, venue_id) => saveStep3({ variables: { input, venue_id } }),
    submit: async (venue_id) => (await submitFinal({ variables: { venue_id } })).data?.submitVenueFinal?.id,
    updateApproved: (input, venue_id) => saveApproved({ variables: { venue_id, input } }),
  };
  const current = () => ({ values: form.getValues(), venueId, accountEmail: account.email, onVenueId: setVenueId });

  /** The details live in server step 1, and later steps are gated on
   * it server-side — steer the user to the blocking section instead of
   * surfacing a raw server error. */
  const requireDetailsFirst = async (section: EditableSectionKey) => {
    if (section === 'details') return false;
    const detailsOk = await form.trigger(SECTION_FIELDS.details);
    if (detailsOk) return false;
    setActive('details');
    setError(t('partners.registerVenuePage.detailsFirst'));
    return true;
  };

  const saveSection = async (section: EditableSectionKey) => {
    setError(null);
    setSaved(null);
    if (await requireDetailsFirst(section)) return false;
    const ok = await form.trigger(SECTION_FIELDS[section], { shouldFocus: true });
    if (!ok) return false;
    try {
      await saveVenueSection(api, section, current());
      await onPersisted();
      const next = sectionAfter(section);
      if (next) setActive(next);
      return true;
    } catch (mutationError: any) {
      setError(mutationError.message);
      return false;
    }
  };

  /** Post-approval edit: persists only the active section's editable fields
   * through updateApprovedVenue. Never advances sections — the owner is
   * spot-editing, not walking a wizard. */
  const saveApprovedSection = async (section: EditableSectionKey) => {
    setError(null);
    setSaved(null);
    if (!venueId || !APPROVED_EDIT_SECTIONS.has(section)) return false;
    const ok = await form.trigger(approvedSectionFields(section), { shouldFocus: true });
    if (!ok) return false;
    try {
      await saveApprovedVenueSection(api, section as ApprovedSectionKey, { values: form.getValues(), venueId, originalDocCount });
      await onPersisted();
      setSaved(t('partners.registerVenuePage.changesSaved'));
      return true;
    } catch (mutationError: any) {
      setError(mutationError.message);
      return false;
    }
  };

  /** Review & Submit persists every step from the current form state (so
   * unsaved edits are never silently dropped), then submits for review.
   * Returns the submitted venue id, or null when validation/saving failed. */
  const submitAll = async (): Promise<string | null> => {
    setError(null);
    const ok = await form.trigger();
    if (!ok) {
      // Opens the first section the rail marks incomplete, so the reader lands on what to fix.
      (Object.keys(SECTION_FIELDS) as EditableSectionKey[])
        .filter((key) => sectionState[key] === 'incomplete')
        .slice(0, 1)
        .forEach((key) => setActive(key));
      setError(t('partners.registerVenuePage.fixHighlighted'));
      return null;
    }
    try {
      const id = await submitVenueRegistration(api, current());
      await onPersisted();
      return id;
    } catch (mutationError: any) {
      setError(mutationError.message);
      return null;
    }
  };

  return {
    form,
    active,
    setActive,
    error,
    saved,
    busy,
    mode,
    venueId,
    sectionState,
    saveSection,
    saveApprovedSection,
    submitAll,
  };
}
