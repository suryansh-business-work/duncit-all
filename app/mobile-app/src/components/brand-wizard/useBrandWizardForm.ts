import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { logs } from '@duncit/logs';
import {
  BRAND_STEP_FIELDS,
  makeBrandSchema,
  toBrandFormValues,
  toBrandSaveInput,
  toBrandWizardFacts,
  type BrandFormValues,
} from '@duncit/forms/schemas';
import { brandCompletionPercent, brandStepStates, type BrandWizardStepKey } from '@duncit/utils';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import {
  SaveBrandDocument,
  SubmitBrandDocument,
  WithdrawBrandDocument,
} from '@/graphql/brand-wizard';
import type { BrandWizardRecord, WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';

interface Options extends BrandWizardRecord {
  onSaved: (brand: WizardBrand) => void;
  /** The server's facts about the brand changed: read them again. */
  onChanged: () => void;
}

/**
 * The brand wizard's form, the live judgement of every step, and what it does
 * to the server: save the draft, move on, submit, withdraw. The values, rules
 * and step order are the shared ones the Partner app's useBrandWizard and
 * useBrandWizardActions run on.
 */
export function useBrandWizardForm({ brand, accountEmail, onSaved, onChanged }: Options) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBrandSchema(t), [t]);
  const form = useForm<BrandFormValues, unknown, BrandFormValues>({
    resolver: formResolver<BrandFormValues>(schema),
    defaultValues: toBrandFormValues(brand, accountEmail),
    mode: 'onBlur',
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);

  useWatch({ control: form.control });
  const facts = toBrandWizardFacts(form.getValues(), {
    shipping_mode: brand?.shipping_mode,
    integrations: brand?.integrations ?? undefined,
    consent: brand?.consent ?? undefined,
  });

  /** One write: busy while it runs, the server's own reason when it is refused. */
  const attempt = async (step: string, write: () => Promise<string | null>): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const text = await write();
      if (text) setNotice({ tone: 'success', text });
      return true;
    } catch (error) {
      logs.mobileApp.warn('brandWizard', step, { error, brand_id: brand?.id });
      setNotice({ tone: 'error', text: toErrorMessage(error, t('mweb.brandOrders.actionFailed')) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Saves whatever is typed (a draft may be partial) and answers the brand id. */
  const persist = async () => {
    const { saveEcommBrand } = await graphqlRequest(
      SaveBrandDocument,
      { id: brand?.id ?? null, input: toBrandSaveInput(form.getValues()) },
      { auth: true },
    );
    onSaved(saveEcommBrand);
    return saveEcommBrand.id;
  };

  return {
    form,
    busy,
    notice,
    say: setNotice,
    states: brandStepStates(facts),
    percent: brandCompletionPercent(facts),
    saveDraft: () =>
      attempt('saveDraft', async () => {
        await persist();
        return t('partners.brandWizard.saved');
      }),
    /** Checks the step's own fields, saves, and says whether the wizard may advance. */
    next: async (step: BrandWizardStepKey) => {
      const fields = BRAND_STEP_FIELDS[step];
      if (fields.length > 0 && !(await form.trigger(fields))) return false;
      return attempt('next', async () => {
        await persist();
        return null;
      });
    },
    /** True once the brand is in review. The whole form is checked first, so each wrong step says so itself. */
    submit: async () => {
      if (!(await form.trigger())) {
        setNotice({ tone: 'error', text: t('partners.brandWizard.fixErrors') });
        return false;
      }
      return attempt('submit', async () => {
        const id = await persist();
        await graphqlRequest(SubmitBrandDocument, { id }, { auth: true });
        onChanged();
        return t('partners.brandWizard.submitted');
      });
    },
    withdraw: (id: string) =>
      attempt('withdraw', async () => {
        await graphqlRequest(WithdrawBrandDocument, { id }, { auth: true });
        onChanged();
        return t('partners.brandWizard.withdrawn');
      }),
  };
}

export type BrandWizardFormState = ReturnType<typeof useBrandWizardForm>;
export type BrandWizardFormApi = BrandWizardFormState['form'];
