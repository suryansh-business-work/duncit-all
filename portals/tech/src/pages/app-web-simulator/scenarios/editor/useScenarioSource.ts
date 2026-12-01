import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useParams, useSearchParams } from 'react-router';
import { DRAFT_SESSION, SCENARIO, SCENARIO_DRAFT } from '../queries';
import { BLANK_SCENARIO, fromDraft, toScenarioForm, type ScenarioForm } from './scenario';

/** What the editor starts from: a saved scenario, an empty one, or what was done in a session (`new?session=`). */
export function useScenarioSource() {
  const { id = 'new' } = useParams();
  const [params] = useSearchParams();
  const isNew = id === 'new';
  const sessionId = isNew ? (params.get('session') ?? '') : '';
  const saved = useQuery(SCENARIO, { variables: { id }, skip: isNew, fetchPolicy: 'network-only' });
  const draft = useQuery(SCENARIO_DRAFT, { variables: { session_id: sessionId }, skip: sessionId === '', fetchPolicy: 'network-only' });
  const session = useQuery(DRAFT_SESSION, { variables: { id: sessionId }, skip: sessionId === '' });
  const scenario = saved.data?.simulatorScenario;
  const drafted = draft.data?.simulatorScenarioDraft;
  const origin = session.data?.simulatorSession;

  const initial = useMemo<ScenarioForm | null>(() => {
    if (scenario) return toScenarioForm(scenario);
    if (drafted && origin) return fromDraft(drafted, origin);
    return isNew && sessionId === '' ? BLANK_SCENARIO : null;
  }, [scenario, drafted, origin, isNew, sessionId]);

  return {
    id,
    isNew,
    scenario,
    skipped: drafted?.skipped ?? 0,
    initial,
    // A refetch after a save keeps the form on screen until the new version is here.
    loading: !initial && (saved.loading || draft.loading || session.loading),
    error: saved.error ?? draft.error ?? session.error,
    reload: saved.refetch,
  };
}
