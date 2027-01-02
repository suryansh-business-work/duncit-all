import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  emptyGigJobValues,
  gigJobToValues,
  parseApiError,
  toGigJobInput,
  type GigCategory,
  type GigJob,
  type GigJobFormValues,
  type GigPosterRole,
} from '@duncit/utils';

import { GigJobForm } from '@/components/gigs/gig-form/GigJobForm';
import { GigNote } from '@/components/gigs/GigNote';
import { useGigContext } from '@/components/gigs/useGigContext';
import { useGigJob } from '@/components/gigs/useGigJob';
import { StackScreen } from '@/components/StackScreen';
import { GigEventType, GigPosterRole as GqlPosterRole } from '@/generated/graphql/graphql';
import { CreateGigJobDocument, UpdateGigJobDocument } from '@/graphql/gigs';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { graphqlRequest } from '@/services/graphql.client';

/** The shared input, typed as the generated enums the request expects. */
const requestInput = (values: GigJobFormValues) => {
  const input = toGigJobInput(values);
  return {
    ...input,
    poster_role: input.poster_role as GqlPosterRole,
    event_type: input.event_type as GigEventType,
  };
};

interface EditorProps {
  initial: GigJobFormValues;
  categories: readonly GigCategory[];
  posterRoles: readonly GigPosterRole[];
  editId?: string;
}

function GigJobEditor({ initial, categories, posterRoles, editId }: Readonly<EditorProps>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const save = async (values: GigJobFormValues) => {
    setBusy(true);
    setApiError(null);
    try {
      const input = requestInput(values);
      const id = editId
        ? (await graphqlRequest(UpdateGigJobDocument, { id: editId, input }, { auth: true }))
            .updateGigJob.id
        : (await graphqlRequest(CreateGigJobDocument, { input }, { auth: true })).createGigJob.id;
      navigation.replace('GigJobDetail', { id });
    } catch (error) {
      setApiError(parseApiError(error, t('gigJobs.form.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <GigJobForm
      initialValues={initial}
      categories={categories}
      posterRoles={posterRoles}
      editing={!!editId}
      busy={busy}
      errorMessage={apiError}
      onSubmit={save}
      onCancel={() => navigation.goBack()}
    />
  );
}

/** Post a gig, or edit one of your own (mWeb /gigs/new, /gigs/:id/edit). mWeb twin: GigJobEditor. */
export function GigJobFormScreen() {
  const { t } = useTranslation();
  const id = useRoute<RouteProp<RootStackParamList, 'GigJobForm'>>().params?.id;
  const context = useGigContext();
  const gig = useGigJob(id ?? '', !!id);
  const job: GigJob | null = id ? gig.job : null;
  const posterRoles = context.viewer?.poster_roles ?? [];
  const waiting = context.loading || (!!id && !job && !gig.failed && !gig.missing);

  let state = null;
  if (waiting)
    state = <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />;
  else if (context.failed || (id && gig.failed))
    state = <GigNote text={t('gigJobs.form.loadFailed')} testID="gig-form-failed" />;
  else if (posterRoles.length === 0 || (id && !job?.is_mine)) {
    state = <GigNote text={t('gigJobs.form.notAllowed')} testID="gig-form-not-allowed" />;
  }

  return (
    <StackScreen
      title={id ? t('gigJobs.form.editTitle') : t('gigJobs.form.createTitle')}
      info={t('gigJobs.form.intro')}
      testID="gig-form-screen"
    >
      {state ? (
        <YStack padding={16} paddingHorizontal={spacing.screen}>
          {state}
        </YStack>
      ) : (
        <GigJobEditor
          initial={job ? gigJobToValues(job) : emptyGigJobValues(context.viewer)}
          categories={context.categories}
          posterRoles={posterRoles}
          editId={id}
        />
      )}
    </StackScreen>
  );
}
