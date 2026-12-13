import { useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import type { StudioApp } from '@duncit/gql-types';
import { useTutorialTranslation } from './i18n';

/** The member app's id on duncit.com/apps; the studio apps' ids are their `studio`. */
export const MEMBER_APP_ID = 'duncit';

/** The studio apps' store names, in the registry's order (public, no sign-in). */
export const TUTORIAL_STUDIO_APPS = gql`
  query TutorialStudioApps {
    studioApps {
      app
      studio
      name
    }
  }
`;

export interface TutorialStudioAppsData {
  studioApps: Pick<StudioApp, 'app' | 'studio' | 'name'>[];
}

export interface TutorialAppOption {
  value: string;
  label: string;
}

/**
 * Every app a Learning can be listed under on duncit.com/apps: the member app,
 * then the studio apps by their store names. While the names load (or if they
 * fail) a studio app reads as its id, so a tag is never lost from the select.
 */
export function useTutorialAppOptions() {
  const { t } = useTutorialTranslation();
  const { data, loading, error } = useQuery<TutorialStudioAppsData>(TUTORIAL_STUDIO_APPS, { fetchPolicy: 'cache-first' });
  const options = useMemo<TutorialAppOption[]>(
    () => [
      { value: MEMBER_APP_ID, label: t('support.tutorials.appMember') },
      ...(data?.studioApps ?? []).map((app) => ({ value: app.studio, label: app.name })),
    ],
    [data, t],
  );
  const labelOf = useMemo(() => {
    const byId = new Map(options.map((option) => [option.value, option.label]));
    return (id: string) => byId.get(id) ?? id;
  }, [options]);
  return { options, labelOf, loading, error };
}
