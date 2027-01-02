import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { parseJsonObject } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ChallengeClock } from '@/components/challenge/ChallengeClock';
import type { HostChallengeActions } from '@/hooks/useHostChallengeActions';
import type { PodChallengeView } from '@/hooks/usePodChallengeLive';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { HostChallengeItems } from './HostChallengeItems';
import { HostChallengeTools } from './HostChallengeTools';
import { ScoreSteps } from './ScoreSteps';
import { ValueEntry } from './ValueEntry';

/** The tools whose window a host opens and closes: votes, ratings and polls. */
const VOTING_KINDS = new Set(['VOTE', 'RATE', 'POLL']);

interface Props {
  challenge: PodChallengeView;
  receivedAt: number;
  actions: HostChallengeActions;
}

/**
 * Clocks, vote windows, rounds and live score entry — the Tamagui twin of
 * mWeb's HostLiveControls + HostScorePad (rule 27). How each tool is fed comes
 * from the server (`input_kind`), and the value shown beside a competitor is
 * the server's metric, never a client sum.
 */
export function HostChallengeLive({ challenge, receivedAt, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const live = challenge.status === 'LIVE';
  const metrics = new Map(
    challenge.standings.map((s) => [s.competitor_id, parseJsonObject(s.metrics_json)]),
  );
  const rounds = challenge.tools.find((tool) => tool.input_kind === 'ROUND');
  const totalRounds = rounds ? Number(parseJsonObject(rounds.config_json).rounds ?? 1) : 0;
  const scorable = challenge.tools.filter(
    (tool) =>
      tool.input_kind === 'INCREMENT' ||
      tool.input_kind === 'SET_VALUE' ||
      (tool.input_kind === 'CLOCK' &&
        parseJsonObject(tool.config_json).record_competitor_times === true),
  );
  return (
    <YStack gap={16}>
      {challenge.tools
        .filter((tool) => tool.input_kind === 'CLOCK')
        .map((tool) => (
          <YStack key={tool.instance_id} gap={spacing.sm}>
            <XStack justifyContent="center">
              <ChallengeClock tool={tool} receivedAt={receivedAt} large />
            </XStack>
            <DuncitButton
              size="lg"
              fullWidth
              disabled={!live || tool.clock_running || actions.busy}
              label={t('mweb.challenge.clockStart')}
              onPress={() => fireAndForget(actions.clock(tool.instance_id, 'START'))}
              testID={`challenge-clock-start-${tool.instance_id}`}
            />
            <XStack gap={spacing.sm}>
              <YStack flex={1}>
                <DuncitButton
                  variant="soft"
                  tone="neutral"
                  fullWidth
                  disabled={!tool.clock_running || actions.busy}
                  label={t('mweb.challenge.clockStop')}
                  onPress={() => fireAndForget(actions.clock(tool.instance_id, 'STOP'))}
                  testID={`challenge-clock-stop-${tool.instance_id}`}
                />
              </YStack>
              <YStack flex={1}>
                <DuncitButton
                  variant="soft"
                  tone="neutral"
                  fullWidth
                  disabled={tool.clock_running || actions.busy}
                  label={t('mweb.challenge.clockReset')}
                  onPress={() => fireAndForget(actions.clock(tool.instance_id, 'RESET'))}
                  testID={`challenge-clock-reset-${tool.instance_id}`}
                />
              </YStack>
            </XStack>
          </YStack>
        ))}
      {challenge.tools
        .filter((tool) => VOTING_KINDS.has(tool.input_kind))
        .map((tool) => (
          <XStack key={tool.instance_id} alignItems="center" gap={8}>
            <Text flex={1} fontSize={14} color="$color">
              {tool.label} ·{' '}
              {t(
                tool.voting_open ? 'mweb.challenge.votingOpen' : 'mweb.challenge.votingClosedShort',
              )}
            </Text>
            <DuncitButton
              size="sm"
              variant={tool.voting_open ? 'outline' : 'solid'}
              disabled={actions.busy || (!tool.voting_open && !live)}
              label={t(
                tool.voting_open ? 'mweb.challenge.closeVoting' : 'mweb.challenge.openVoting',
              )}
              onPress={() => fireAndForget(actions.voting(tool.instance_id, !tool.voting_open))}
              testID={`challenge-voting-${tool.instance_id}`}
            />
          </XStack>
        ))}
      <HostChallengeTools challenge={challenge} actions={actions} />
      {live && <HostChallengeItems challenge={challenge} actions={actions} />}
      {totalRounds > 0 && (
        <XStack alignItems="center" gap={8}>
          <DuncitButton
            size="sm"
            variant="outline"
            disabled={actions.busy || challenge.current_round <= 1}
            label={t('mweb.challenge.previousRound')}
            onPress={() => fireAndForget(actions.round(challenge.current_round - 1))}
            testID="challenge-round-prev"
          />
          <Text fontSize={14} fontWeight="700" color="$color">
            {t('mweb.challenge.roundOf', {
              vars: { round: challenge.current_round, total: totalRounds },
            })}
          </Text>
          <DuncitButton
            size="sm"
            variant="outline"
            disabled={actions.busy || challenge.current_round >= totalRounds}
            label={t('mweb.challenge.nextRound')}
            onPress={() => fireAndForget(actions.round(challenge.current_round + 1))}
            testID="challenge-round-next"
          />
        </XStack>
      )}
      {live &&
        scorable.map((tool) => (
          <YStack key={tool.instance_id} gap={8} aria-label={tool.label}>
            <Text fontSize={14} fontWeight="700" color="$color" role="heading">
              {tool.label}
            </Text>
            {challenge.competitors.map((c) => (
              <YStack key={c.competitor_id} gap={6}>
                <Text fontSize={14} fontWeight="600" color="$color">
                  {c.name} · {String(metrics.get(c.competitor_id)?.[tool.instance_id] ?? '—')}
                </Text>
                {tool.input_kind === 'INCREMENT' ? (
                  <ScoreSteps tool={tool} competitorId={c.competitor_id} actions={actions} />
                ) : (
                  <ValueEntry tool={tool} competitorId={c.competitor_id} actions={actions} />
                )}
              </YStack>
            ))}
          </YStack>
        ))}
    </YStack>
  );
}
