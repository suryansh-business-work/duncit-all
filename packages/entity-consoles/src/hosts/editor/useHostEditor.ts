import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { usePricingInclusionDefaults } from '@duncit/availability-calendar';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { commissionValue, podMinAdvanceDaysOrNull } from '@duncit/utils';
import { podRequestOverrideInput } from '../../shared/podRequestLimit';
import { pricingInclusionChanges, pricingInclusionValues } from '../../shared/pricingInclusion';
import { useConsoleAccess } from '../../shared/useConsoleAccess';
import { savedRecordPath, useRecordParentPath } from '../../shared/recordPaths';
import {
  ADMIN_CREATE_HOST,
  ADMIN_UPDATE_HOST,
  HOST_DETAIL,
  SET_HOST_ACTIVE,
  SET_HOST_DEDUCTIONS,
  SET_HOST_PRICING_INCLUSION,
  SET_HOST_VENUE_REQUEST_LIMIT,
  SET_HOST_POD_MIN_ADVANCE_DAYS,
  type HostDetail,
} from '../queries';
import {
  hostToValues,
  valuesToHostCategories,
  valuesToHostStep1,
  valuesToHostStep2,
  valuesToHostStep3,
} from './mappers';
import { makeHostFormSchema } from './schema';
import { blankHostValues, type HostFormValues } from './types';

/**
 * Loading, validating and saving one host.
 *
 * Three writes, in this order: the record (which also carries the status and the
 * categories), then the commission — which lives on the host's USER account, not
 * on the host record, so it is `setHostDeductions(user_id)` and not part of
 * `adminUpdateHost` — and finally the live switch, only when it actually moved.
 */
export function useHostEditor(hostId: string) {
  const { t } = useTranslation();
  const { canGovern } = useConsoleAccess();
  const navigate = useNavigate();
  const parentPath = useRecordParentPath();
  const isEdit = !!hostId;
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const hostQuery = useQuery<{ host: HostDetail | null }>(HOST_DETAIL, {
    variables: { host_doc_id: hostId },
    skip: !isEdit,
    fetchPolicy: 'network-only',
  });
  const host = hostQuery.data?.host ?? null;

  // Finance's venue-offer pricing defaults: what a switch left to follow shows.
  const { defaults, loading: defaultsLoading } = usePricingInclusionDefaults();

  const initialValues = useMemo<HostFormValues>(
    () =>
      host
        ? hostToValues(host, defaults)
        : { ...blankHostValues, pricing_inclusion: pricingInclusionValues(null, defaults, 'HOST') },
    [host, defaults],
  );

  const schema = useMemo(() => makeHostFormSchema(t), [t]);
  const form = useForm<HostFormValues, unknown, HostFormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<HostFormValues, unknown, HostFormValues>,
    values: initialValues,
    mode: 'onBlur',
  });

  const [createHost] = useMutation(ADMIN_CREATE_HOST);
  const [updateHost] = useMutation(ADMIN_UPDATE_HOST);
  const [setActive] = useMutation(SET_HOST_ACTIVE);
  const [setDeductions] = useMutation(SET_HOST_DEDUCTIONS);
  const [setRequestLimit] = useMutation(SET_HOST_VENUE_REQUEST_LIMIT);
  const [setMinAdvanceDays] = useMutation(SET_HOST_POD_MIN_ADVANCE_DAYS);
  const [setPricingInclusion] = useMutation(SET_HOST_PRICING_INCLUSION);

  /**
   * The governance writes, in order: the commission and the venue-offer pricing
   * switches (on the host's user account; the switches only when one moved),
   * then the live switch and the overrides — each only when it actually moved
   * (setHostActive notifies; a new host record is created active).
   */
  const applyGovernance = useCallback(
    async (id: string, values: HostFormValues) => {
      const commission = commissionValue(values.host_commission_pct);
      if (commission !== (host?.host_commission_override ?? null)) {
        await setDeductions({ variables: { user_id: values.user_id, host_commission_pct: commission, exact: true } });
      }
      const pricing = pricingInclusionChanges(values.pricing_inclusion, host, 'HOST');
      if (pricing) await setPricingInclusion({ variables: { user_id: values.user_id, input: pricing } });
      if (values.is_active !== (host?.is_active ?? true)) {
        await setActive({ variables: { host_doc_id: id, active: values.is_active } });
      }
      const limit = podRequestOverrideInput(t, values.venue_requests_limit_override);
      if (limit !== (host?.venue_requests_limit_override ?? null)) {
        await setRequestLimit({ variables: { host_doc_id: id, limit } });
      }
      // The schema has already refused anything but '' or 1–30.
      const days = podMinAdvanceDaysOrNull(values.pod_min_advance_days_override);
      if (days !== (host?.pod_min_advance_days_override ?? null)) {
        await setMinAdvanceDays({ variables: { host_doc_id: id, days } });
      }
    },
    [host, setActive, setDeductions, setPricingInclusion, setRequestLimit, setMinAdvanceDays, t],
  );

  const submit = useCallback(
    async (values: HostFormValues) => {
      setBusy(true);
      setSaveError(null);
      try {
        const payload = {
          step1: valuesToHostStep1(values),
          step2: valuesToHostStep2(values),
          step3: valuesToHostStep3(values),
        };
        const categories = valuesToHostCategories(values);
        // Omitted rather than sent: the server refuses a status from a
        // caller who cannot govern, even one that did not move.
        const status = canGovern ? values.status : undefined;
        let id = values.id;
        if (isEdit) {
          await updateHost({
            variables: { host_doc_id: id, ...payload, status, categories },
          });
        } else {
          const created = await createHost({
            variables: {
              target_user_id: values.user_id,
              ...payload,
              submit: canGovern && values.status !== 'DRAFT',
            },
          });
          id =
            (created.data as { adminCreateHost?: { id: string } } | null)?.adminCreateHost?.id ?? '';
          if (id && categories.length > 0) {
            await updateHost({
              variables: { host_doc_id: id, ...payload, status, categories },
            });
          }
        }
        if (!id) throw new Error(t('directory.hostEditor.errNoId'));
        // The commission and the live switch are GOVERNANCE: a console-role
        // editor would be refused, so the request is never made.
        if (canGovern) await applyGovernance(id, values);
        notifySuccess(isEdit ? t('directory.hostEditor.saved') : t('directory.hostEditor.created'));
        navigate(savedRecordPath(parentPath, isEdit, id));
      } catch (err) {
        // Every throw site in the try block (Apollo, the id guard) is an Error.
        setSaveError((err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [
      applyGovernance,
      canGovern,
      createHost,
      isEdit,
      navigate,
      parentPath,
      t,
      updateHost,
    ],
  );

  return {
    form,
    host,
    isEdit,
    canGovern,
    busy,
    saveError,
    // The form opens once the defaults are in, so their arrival never resets an edit in progress.
    loading: (hostQuery.loading && !host) || defaultsLoading,
    error: hostQuery.error,
    submit,
  };
}
