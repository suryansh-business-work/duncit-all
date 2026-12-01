import type { ComponentType } from 'react';
import { useQuery } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { campaignPath, type CampaignChannel } from '../channels';
import type { T } from '../labels';
import type { CampaignRow, CampaignState } from '../queries';

/** A stored campaign as a wizard opens it; its channel's own content comes beside it. */
export interface CampaignSource {
  campaign: Pick<CampaignRow, 'id' | 'name' | 'description' | 'state' | 'scheduled_at'>;
}

/** What a channel's form is given. */
export interface CampaignFormProps<V> {
  title: string;
  initialValues: V;
  /** The stored campaign this changes; none writes a new one. */
  campaignId?: string;
}

interface Props<S extends CampaignSource, V> {
  channel: CampaignChannel;
  /** Reads one campaign of this channel as it was written, by `$id`, as `campaignDetail`. */
  query: DocumentNode;
  /** What else it is asked by, for a document several channels share. */
  variables?: Readonly<Record<string, unknown>>;
  /** The form before anything is written. */
  blank: (t: T) => V;
  /** The form of a stored campaign. */
  from: (t: T, source: S) => V;
  /** The form of a new campaign written like another. */
  copyOf: (t: T, source: S) => V;
  Form: ComponentType<CampaignFormProps<V>>;
}

/** A campaign can be changed until it starts going out. */
const EDITABLE: ReadonlySet<CampaignState> = new Set<CampaignState>(['DRAFT', 'SCHEDULED']);

/** A channel's wizard: blank, opened on a stored campaign (`:id`), or filled from another (`?from=`). */
export default function CampaignWizardPage<S extends CampaignSource, V>({ channel, query, variables, blank, from, copyOf, Form }: Readonly<Props<S, V>>) {
  const { t } = useTranslation();
  const { id = '' } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const sourceId = id || (params.get('from') ?? '');
  // Never cached, so an edit opens on what is stored.
  const { data, loading, error } = useQuery<{ campaignDetail: S }>(query, { variables: { ...variables, id: sourceId }, skip: !sourceId, fetchPolicy: 'no-cache' });
  const source = data?.campaignDetail;

  if (!sourceId) return <Form key="new" title={t('marketing.campaigns.newCampaign')} initialValues={blank(t)} />;
  if (id && source && !EDITABLE.has(source.campaign.state)) return <Navigate to={campaignPath(channel, id)} replace />;
  return (
    <QueryGuard loading={loading} error={error} errorText={error && parseApiError(error, t('marketing.campaigns.loadFailed'))}>
      {() =>
        source &&
        (id ? (
          <Form key={id} title={t('marketing.campaigns.editTitle', { vars: { name: source.campaign.name } })} initialValues={from(t, source)} campaignId={id} />
        ) : (
          <Form key={`copy-${sourceId}`} title={t('marketing.campaigns.newCampaign')} initialValues={copyOf(t, source)} />
        ))
      }
    </QueryGuard>
  );
}
