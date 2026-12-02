import { Alert, Chip, Link, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamSimulatorScenario, ClickstreamTestCase } from '@duncit/gql-types';
import { CodeBlock, CopyButton, SectionCard } from '@duncit/ui';
import { asShare } from '../common/format';

function Gaps({ gaps }: Readonly<{ gaps: readonly string[] }>) {
  const { t } = useTranslation();
  if (gaps.length === 0) return <Typography variant="body2">{t('analytics.clickstream.simulator.noGaps')}</Typography>;
  return (
    <List dense aria-label={t('analytics.clickstream.simulator.gaps')}>
      {gaps.map((gap) => (
        <ListItem key={gap} disableGutters>
          <ListItemText primary={gap} />
        </ListItem>
      ))}
    </List>
  );
}

/** A staging scenario made from the session: how faithful it is, what could not be rebuilt, and where to open it. */
export function ScenarioCard({ scenario }: Readonly<{ scenario: ClickstreamSimulatorScenario }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('analytics.clickstream.simulator.scenario')}>
      <Stack spacing={1} data-testid="clickstream-scenario">
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
          <Chip color="primary" label={t('analytics.clickstream.simulator.accuracy', { vars: { share: asShare(scenario.accuracy) } })} />
          <Chip variant="outlined" label={t('analytics.clickstream.simulator.steps', { vars: { count: scenario.steps } })} />
          {scenario.run_id && <Chip variant="outlined" color="success" label={t('analytics.clickstream.simulator.runStarted')} />}
        </Stack>
        <Link href={scenario.link} target="_blank" rel="noopener noreferrer" data-testid="clickstream-scenario-link">
          {t('analytics.clickstream.simulator.openScenario')}
        </Link>
        <Typography variant="subtitle2">{t('analytics.clickstream.simulator.gaps')}</Typography>
        <Gaps gaps={scenario.gaps} />
      </Stack>
    </SectionCard>
  );
}

/** Reproduction steps and the Cypress draft: something to review, never a test that passes as it is. */
export function TestCaseCard({ testCase }: Readonly<{ testCase: ClickstreamTestCase }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={testCase.name}>
      <Stack spacing={1.5} data-testid="clickstream-test-case">
        <Chip sx={{ alignSelf: 'flex-start' }} color="primary" label={t('analytics.clickstream.simulator.accuracy', { vars: { share: asShare(testCase.accuracy) } })} />
        <Alert severity="warning">{t('analytics.clickstream.simulator.draftNote')}</Alert>
        <Typography variant="subtitle2">{t('analytics.clickstream.simulator.reproduction')}</Typography>
        <List dense component="ol" aria-label={t('analytics.clickstream.simulator.reproduction')}>
          {testCase.reproduction_steps.map((step, index) => (
            <ListItem key={`${index}-${step}`} disableGutters>
              <ListItemText primary={`${index + 1}. ${step}`} />
            </ListItem>
          ))}
        </List>
        <Typography variant="subtitle2">{t('analytics.clickstream.simulator.gaps')}</Typography>
        <Gaps gaps={testCase.gaps} />
        <Typography variant="subtitle2">{t('analytics.clickstream.simulator.cypress')}</Typography>
        <CodeBlock
          code={testCase.cypress}
          action={
            <CopyButton
              text={testCase.cypress}
              label={t('analytics.clickstream.simulator.copyCypress')}
              doneMessage={t('analytics.clickstream.simulator.copied')}
              failedMessage={t('analytics.clickstream.simulator.copyFailed')}
            />
          }
        />
      </Stack>
    </SectionCard>
  );
}
