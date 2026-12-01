import { useMemo } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { useRuleMessages } from '../../forms/rules';
import type { ApplicationMessages } from './application.types';

/** The application form's validation copy. */
export function useApplicationMessages(): ApplicationMessages {
  const { t } = useTranslation();
  const rules = useRuleMessages();
  return useMemo(
    () => ({
      ...rules,
      key: t('simulatorAdmin.rules.key'),
      url: t('simulatorAdmin.applications.urlInvalid'),
      path: t('simulatorAdmin.applications.pathInvalid'),
      baseHost: t('simulatorAdmin.applications.baseHost'),
      httpsOnly: t('simulatorAdmin.applications.httpsOnly'),
      localHost: t('simulatorAdmin.applications.localHost'),
      signIn: t('simulatorAdmin.applications.signIn'),
      stagingHost: t('simulatorAdmin.applications.stagingHost'),
      productionHost: t('simulatorAdmin.applications.productionHost'),
    }),
    [rules, t],
  );
}
