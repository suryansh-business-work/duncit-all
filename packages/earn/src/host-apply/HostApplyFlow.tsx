import type { ReactNode } from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import type { EarnTranslate } from '../labels';
import { CategoryStep } from './CategoryStep';
import { HostApplySuccess } from './HostApplySuccess';
import { SurveyStepper } from './SurveyStepper';
import { useHostApplyFlow } from './useHostApplyFlow';
import { useStepChange } from './useStepChange';

export interface HostApplyFlowProps {
  /** The surface's translator; the flow reads `mweb.hostApply.*` / `mweb.common.*` keys. */
  t: EarnTranslate;
  /** Back button and the success screen's "Okay" (mWeb: Host Studio; portal: Your Categories). */
  onExit: () => void;
  /** A failed survey lookup or request — the surface shows it in its own toast. */
  onError: (message: string) => void;
  /** Category → survey → success, and each survey section: open it at the top. */
  onStepChange?: () => void;
  /** Drawn at the top of the card (mWeb: its AuthLogo). */
  logo?: ReactNode;
}

/**
 * Host multi-category application: an APPROVED host picks another Super →
 * Category → Sub, answers that category's survey (skipped when none) and
 * submits a Host Request — no meeting gate. One flow for mWeb's `/host/apply`
 * and the Partners portal's `/host/apply`; native twin: HostApplyScreen.
 */
export function HostApplyFlow({ t, onExit, onError, onStepChange, logo }: Readonly<HostApplyFlowProps>) {
  const flow = useHostApplyFlow(t, onError);
  useStepChange(flow.step, onStepChange);
  const { active } = flow;

  const categoryTitle = t('mweb.hostApply.hostANewCategory');
  // While answering, the survey's own title; otherwise "Host a new category".
  const heading = flow.step === 'survey' && active ? active.survey.title || categoryTitle : categoryTitle;

  return (
    <Box
      data-testid="host-apply-screen"
      sx={{ maxWidth: 680, mx: 'auto', p: { xs: 1.5, sm: 2 }, pb: { xs: 10, sm: 8 } }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
        <DuncitRoundButton
          data-testid="host-apply-back"
          onClick={onExit}
          aria-label={t('mweb.common.back')}
          sx={{ width: 40, height: 40, minWidth: 40, minHeight: 40, bgcolor: 'background.paper', color: 'text.primary' }}
        >
          <ArrowBackRoundedIcon />
        </DuncitRoundButton>
        {flow.step !== 'success' && (
          <Typography component="h1" noWrap sx={{ flex: 1, minWidth: 0, fontSize: '1.0625rem', fontWeight: 600 }}>
            {heading}
          </Typography>
        )}
      </Stack>
      <Card>
        <CardContent>
          {logo}
          {flow.step === 'category' && (
            <CategoryStep submitting={flow.busy} onContinue={flow.chooseCategory} disabledIds={flow.takenIds} />
          )}
          {flow.step === 'survey' && active && (
            <SurveyStepper
              survey={active.survey}
              submitting={flow.submitting}
              submitLabel={t('mweb.hostApply.submit')}
              t={t}
              onStepChange={onStepChange}
              onSubmit={(answers) => flow.submitSurvey(active, answers)}
            />
          )}
          {flow.step === 'success' && <HostApplySuccess t={t} onDone={onExit} />}
        </CardContent>
      </Card>
    </Box>
  );
}
