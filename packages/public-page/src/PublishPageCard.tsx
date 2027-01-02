import {
  Alert,
  Card,
  CardContent,
  Divider,
  Skeleton,
  Snackbar,
  Stack,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import PublicRounded from '@mui/icons-material/PublicRounded';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { publicPageErrorKey, type PublicPageKind } from '@duncit/utils';
import { useHeldValue } from '@duncit/ui';
import { PublishedLinkPanel } from './PublishedLinkPanel';
import { PublishedLinkRows } from './PublishedLinkRows';
import { PublicPageStatsPanel } from './PublicPageStatsPanel';
import { PageTrackingRow } from './PageTrackingRow';
import { CardHeading } from './CardHeading';
import { usePublicPage } from './usePublicPage';
import { usePublicPageActions } from './usePublicPageActions';

export interface PublishPageCardProps {
  kind: PublicPageKind;
  /** The venue id for a venue page; a host page is always the signed-in host's own. */
  refId?: string | null;
  /** The venue's or host's name — the QR's alt text and the poster's file name. */
  title: string;
}

/**
 * Venue Studio's and Host Studio's "Publish your page" card: publish once, then
 * the tracked link, its QR, the A4 poster, a venue's table label and the
 * page's numbers live here.
 */
export function PublishPageCard(props: Readonly<PublishPageCardProps>) {
  // Remounted per owner, so figures held over from one page never show on another.
  return <PublishPageCardBody key={`${props.kind}:${props.refId ?? ''}`} {...props} />;
}

function PublishPageCardBody({ kind, refId, title }: Readonly<PublishPageCardProps>) {
  const { t } = useTranslation();
  const page = usePublicPage(kind, refId);
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const canShare = typeof globalThis.navigator?.share === 'function';
  const actions = usePublicPageActions({
    kind,
    refId,
    title,
    offersFood: page.insights?.offers_food === true,
  });
  const notice = useHeldValue(actions.notice);
  const link = page.insights?.link ?? null;
  const downloadTableLabel = kind === 'VENUE' ? actions.downloadTableLabel : undefined;

  const body = () => {
    if (page.loading)
      return <Skeleton variant="rounded" height={120} data-testid="public-page-loading" />;
    if (page.error) {
      return (
        <Alert
          severity="warning"
          data-testid="public-page-error"
          action={
            <DuncitButton
              color="inherit"
              size="small"
              onClick={() => page.retry()}
              data-testid="public-page-retry"
            >
              {t('publicPage.card.retry')}
            </DuncitButton>
          }
        >
          {t(publicPageErrorKey(page.error, 'publicPage.card.loadFailed'))}
        </Alert>
      );
    }
    if (!page.insights?.published || !link) {
      return (
        <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          {page.publishError && (
            <Alert
              severity="error"
              data-testid="public-page-publish-error"
              sx={{ alignSelf: 'stretch' }}
            >
              {t(publicPageErrorKey(page.publishError, 'publicPage.card.publishFailed'))}
            </Alert>
          )}
          <DuncitButton
            variant="contained"
            startIcon={<PublicRounded />}
            loading={page.publishing}
            onClick={page.publish}
            data-testid="public-page-publish"
          >
            {page.publishing ? t('publicPage.card.publishing') : t('publicPage.card.publish')}
          </DuncitButton>
        </Stack>
      );
    }
    return (
      <Stack spacing={2.5} divider={<Divider flexItem />}>
        <PublishedLinkPanel
          link={link}
          title={title}
          posterLoading={actions.posterLoading}
          onCopy={() => actions.copyLink(link)}
          onDownloadQr={() => actions.downloadQr(link)}
          onDownloadPoster={actions.downloadPoster}
          tableLabelLoading={actions.tableLabelLoading}
          onDownloadTableLabel={downloadTableLabel}
          onShare={canShare ? () => actions.shareLink(link) : undefined}
        />
        {!phone && (
          <PublicPageStatsPanel
            insights={page.insights}
            days={page.days}
            onDaysChange={page.setDays}
          />
        )}
      </Stack>
    );
  };

  // A phone keeps the downloads and the numbers in a card of their own.
  const rows = () => {
    if (!phone || page.loading || page.error || !page.insights?.published || !link) return null;
    return (
      <Card variant="outlined">
        <CardContent>
          <PublishedLinkRows
            posterLoading={actions.posterLoading}
            onDownloadQr={() => actions.downloadQr(link)}
            onDownloadPoster={actions.downloadPoster}
            tableLabelLoading={actions.tableLabelLoading}
            onDownloadTableLabel={downloadTableLabel}
          >
            <PageTrackingRow
              insights={page.insights}
              days={page.days}
              onDaysChange={page.setDays}
            />
          </PublishedLinkRows>
        </CardContent>
      </Card>
    );
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined" data-testid="public-page-card">
        <CardContent>
          <Stack spacing={2}>
            <CardHeading kind={kind} published={Boolean(page.insights?.published)} />
            {body()}
          </Stack>
        </CardContent>
      </Card>
      {rows()}
      <Snackbar
        open={Boolean(actions.notice)}
        autoHideDuration={4000}
        onClose={actions.clearNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={notice?.severity ?? 'success'}
          onClose={actions.clearNotice}
          variant="filled"
        >
          {notice?.message}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
