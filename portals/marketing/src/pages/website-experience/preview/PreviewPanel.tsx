import { useCallback, useId, useMemo, useState } from 'react';
import { Alert, Box, Dialog, DialogContent, Skeleton, Stack, Typography } from '@mui/material';
import type { WebsiteExperienceDraftInput } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { Kind, SiteDef } from '../types';
import type { FrameState } from './bridge';
import PreviewCombine from './PreviewCombine';
import PreviewFrame from './PreviewFrame';
import PreviewReport from './PreviewReport';
import PreviewSimulate from './PreviewSimulate';
import PreviewToolbar from './PreviewToolbar';
import { screenOf } from './sizes';
import { usePreviewControls, type PreviewControls, type PreviewPage } from './usePreviewControls';
import { usePreviewDraft, type PreviewDraft } from './usePreviewDraft';
import { usePreviewLink } from './usePreviewLink';

/** The unsaved work of one record. */
export type DraftPart = Pick<WebsiteExperienceDraftInput, 'campaign' | 'campaign_id' | 'occasion' | 'occasion_id'>;

interface Props {
  kind: Kind;
  /** The websites it can be looked at on. */
  sites: readonly SiteDef[];
  /** The saved record; none while it was never saved. */
  recordId?: string;
  /** What is being written; null shows the record as it is saved. */
  draft: DraftPart | null;
  /** The page of its own that the record makes. */
  ownPage: PreviewPage | null;
  /** What each of its components is called, by its id. */
  names: Readonly<Record<string, string>>;
}

const NOTHING: FrameState = { rendered: [], hidden: [], errors: [] };
const idsOf = (records: readonly { id: string }[]): string[] => records.map(({ id }) => id);

interface FramesProps {
  controls: PreviewControls;
  link: { url: string; origin: string };
  draft: PreviewDraft;
  onState: (state: FrameState) => void;
}

/** The website once, or as it is beside what it becomes. */
function Frames({ controls, link, draft, onState }: Readonly<FramesProps>) {
  const { t } = useTranslation();
  const { view, theme, size, custom, command } = controls;
  const compare = view === 'COMPARE';
  const shared = { url: link.url, origin: link.origin, config: draft.config, theme, screen: screenOf(size, custom) };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: compare ? { xs: '1fr', lg: '1fr 1fr' } : '1fr' }}>
      {compare && <PreviewFrame {...shared} mode="ORIGINAL" title={t('marketing.websiteExperience.preview.original')} showTitle />}
      <PreviewFrame
        {...shared}
        mode={compare ? 'ENABLED' : view}
        title={t(compare ? 'marketing.websiteExperience.preview.enabled' : 'marketing.websiteExperience.preview.frame')}
        showTitle={compare}
        command={command}
        onState={onState}
      />
    </Box>
  );
}

/** The real website with the work on it, as visitors would see it: nothing here reaches a visitor. */
export default function PreviewPanel({ kind, sites, recordId, draft, ownPage, names }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const controls = usePreviewControls(sites, ownPage);
  const [state, setState] = useState<FrameState>(NOTHING);
  const { site, page, withActive, campaigns, occasions, full, setFull } = controls;

  const shared = useMemo(
    () => ({ site: site?.site ?? 'MAIN', path: page.path, campaign_ids: idsOf(campaigns), occasion_ids: idsOf(occasions), include_active: withActive }),
    [campaigns, occasions, page.path, site, withActive],
  );
  const linkInput = useMemo(() => {
    const mine = recordId ? [recordId] : [];
    return kind === 'CAMPAIGN' ? { ...shared, campaign_ids: [...mine, ...shared.campaign_ids] } : { ...shared, occasion_ids: [...mine, ...shared.occasion_ids] };
  }, [kind, recordId, shared]);
  const { link, error, renew } = usePreviewLink(linkInput, !site);
  const drawn = usePreviewDraft(draft && { ...shared, ...draft });
  const reload = useCallback(() => {
    setState(NOTHING);
    fireAndForget(renew(), logs.portal.marketing, 'website-experience', 'preview');
  }, [renew]);

  const body = (
    <Stack spacing={1.5}>
      <Typography id={titleId} variant="h6" component="h2">
        {t('marketing.websiteExperience.preview.title')}
      </Typography>
      <PreviewToolbar controls={controls} sites={sites} url={link?.url} onReload={reload} />
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      {drawn.error && <Alert severity="warning">{t('marketing.websiteExperience.preview.draftFailed', { vars: { reason: drawn.error } })}</Alert>}
      {link && <Frames controls={controls} link={link} draft={drawn} onState={setState} />}
      {!link && !error && <Skeleton variant="rectangular" height={360} sx={{ borderRadius: 1 }} data-testid="preview-loading" />}
      <PreviewCombine controls={controls} recordId={recordId} />
      <PreviewSimulate names={names} disabled={!link} send={controls.send} />
      <PreviewReport state={state} names={names} send={controls.send} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.websiteExperience.preview.note')}
      </Typography>
    </Stack>
  );

  if (!full) {
    return (
      <Box component="section" aria-labelledby={titleId} data-testid="preview-panel">
        {body}
      </Box>
    );
  }
  return (
    <Dialog open fullScreen onClose={() => setFull(false)} aria-labelledby={titleId} data-testid="preview-full">
      <DialogContent>{body}</DialogContent>
    </Dialog>
  );
}
