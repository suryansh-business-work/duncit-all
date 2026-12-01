import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import type { QuerySimulatorPublicationsTableArgs } from '@duncit/gql-types';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATOR_PATHS } from '../../shared/paths';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import FormDialog from '../../studio/FormDialog';
import { CREATE_PUBLICATION, PUBLISHED_LEARNINGS, PUBLISH_TOPICS, type RenderDetail } from '../queries';
import { PublishFormBody, toPublicationInput, type PublishForm } from '.';

const PUBLISHED: QuerySimulatorPublicationsTableArgs = {
  query: {
    page: 1,
    page_size: 100,
    sort_by: 'published_at',
    sort_dir: 'desc',
    filters: [
      { field: 'status', op: 'eq', value: 'PUBLISHED' },
      { field: 'target', op: 'eq', value: 'LEARNINGS' },
    ],
  },
};

interface Props {
  render: RenderDetail;
  onClose: () => void;
}

/** Prepares a finished video for Support or for Marketing. Nothing goes out: a person approves and publishes it later. */
export default function PublishDialog({ render, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { busy, run } = useSimulatorAction('SimulatorPublish');
  const topics = useQuery(PUBLISH_TOPICS);
  const published = useQuery(PUBLISHED_LEARNINGS, { variables: PUBLISHED, fetchPolicy: 'network-only' });
  const [create] = useMutation(CREATE_PUBLICATION);
  const topicRows = topics.data?.simulatorPublishTopics;
  const topicOptions = useMemo(() => (topicRows ?? []).map(({ key, label }) => ({ value: key, label })), [topicRows]);
  const publishedRows = published.data?.simulatorPublicationsTable.rows;
  const publishedOptions = useMemo(
    () =>
      (publishedRows ?? []).map(({ id, title, version }) => ({
        value: id,
        label: t('simulatorStudio.publish.replacesOption', { vars: { title, version } }),
      })),
    [publishedRows, t],
  );

  const submit = async (form: PublishForm) => {
    const result = await run('create', () => create({ variables: { input: toPublicationInput(render.id, form) } }), t('simulatorStudio.publish.prepared'));
    const publication = result?.data?.createSimulatorPublication;
    if (publication) navigate(`${SIMULATOR_PATHS.publishing}?publication=${publication.id}`);
  };

  return (
    <FormDialog title={t('simulatorStudio.publish.dialogTitle')} busy={busy} onClose={onClose}>
      <QueryGuard loading={topics.loading || published.loading} error={topics.error ?? published.error}>
        <PublishFormBody name={render.project_name} topics={topicOptions} published={publishedOptions} busy={busy} onSubmit={submit} onCancel={onClose} />
      </QueryGuard>
    </FormDialog>
  );
}
