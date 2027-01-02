import type { ComponentType, ReactNode } from 'react';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { AiCheckingIndicator, AiMonitoringChip } from './AiMonitoring';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  isFirst: boolean;
  isLast: boolean;
  loading: boolean;
  moderating: boolean;
  submitLabel: string;
  onBack: () => void;
  onNext: () => void;
  /** Where an app draws these controls; in place in the form when absent. It
   * must stay inside the form, or Submit would not send it. */
  Frame?: ComponentType<{ children: ReactNode }>;
}

/** Back/Next controls per wizard step; the final step swaps Next for the
 * always-visible AI-monitoring chip + submit, with the animated AI-checking
 * state while the moderation preflight runs. */
export default function StepActions({
  isFirst,
  isLast,
  loading,
  moderating,
  submitLabel,
  onBack,
  onNext,
  Frame,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const controls = (
    <Stack spacing={1.25}>
      {isLast && <AiCheckingIndicator visible={moderating} />}
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          alignItems: "center",
          flexWrap: "wrap"
        }}>
        <DuncitButton disabled={isFirst || loading} onClick={onBack}>
          {t('partners.venueAvailabilityPage.back')}
        </DuncitButton>
        {isLast ? (
          <>
            <AiMonitoringChip />
            <DuncitButton type="submit" variant="contained" loading={loading}>
              {submitLabel}
            </DuncitButton>
          </>
        ) : (
          <DuncitButton variant="contained" onClick={onNext}>
            {t('partners.venueAvailabilityPage.next')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
  return Frame ? <Frame>{controls}</Frame> : controls;
}
