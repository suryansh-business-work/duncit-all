import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Skeleton, Stack, Typography } from '@mui/material';
import { RICH_TEXT_BODY_SX, mergeSx } from '@duncit/ui';
import 'react-quill/dist/quill.snow.css';
import PolicyPdfButton from './PolicyPdfButton';
import { formatDate } from '../utils/dateFormat';
import { RISE_CHILDREN_SX } from './motion/riseChildren';

const POLICY_BY_SLUG = gql`
  query PolicyBySlug($slug: String!) {
    policyBySlug(slug: $slug) {
      id
      slug
      title
      content
      is_active
      updated_at
    }
  }
`;

interface PolicyRendererProps {
  /** The unique policy slug as defined in the admin panel (e.g. "privacy-policy"). */
  slug: string;
  /** Hide the policy title — useful when embedding inside another page. */
  hideTitle?: boolean;
  /** Hide the "Last updated" footer. */
  hideUpdated?: boolean;
}

/**
 * Renders a policy by slug as a styled, full-width article.
 * Content is rich-text HTML produced by the admin's Quill editor.
 *
 * NOTE: HTML comes from a trusted admin-only authoring surface.
 */
export default function PolicyRenderer({ slug, hideTitle, hideUpdated }: Readonly<PolicyRendererProps>) {
  const { data, loading, error } = useQuery<any>(POLICY_BY_SLUG, {
    variables: { slug },
    fetchPolicy: 'cache-and-network',
  });

  if (loading && !data) {
    return (
      <Stack data-testid="policy-renderer-loading" spacing={1.5} sx={{ maxWidth: 880, mx: 'auto' }}>
        <Skeleton variant="text" width="60%" height={48} />
        <Skeleton variant="rectangular" height={20} />
        <Skeleton variant="rectangular" height={20} />
        <Skeleton variant="rectangular" height={20} width="80%" />
        <Skeleton variant="rectangular" height={120} />
      </Stack>
    );
  }
  if (error)
    return <Alert data-testid="policy-renderer-error" severity="error">Could not load policy: {error.message}</Alert>;

  const policy = data?.policyBySlug;
  if (!policy) {
    return (
      <Alert data-testid="policy-renderer-not-found" severity="warning">
        No policy found for slug <code>{slug}</code>.
      </Alert>
    );
  }
  if (!policy.is_active) {
    return (
      <Alert data-testid="policy-renderer-hidden" severity="info">
        This policy is currently hidden.
      </Alert>
    );
  }

  return (
    <Box data-testid="policy-renderer" sx={{ maxWidth: 880, mx: 'auto', ...RISE_CHILDREN_SX }}>
      {!hideTitle && (
        <Typography
          data-testid="policy-renderer-title"
          variant="h5"
          component="h1"
          sx={{
            fontSize: '1.25rem',
            mb: 1.5
          }}>
          {policy.title}
        </Typography>
      )}
      {!hideTitle && <PolicyPdfButton slug={slug} />}
      <Box
        data-testid="policy-renderer-content"
        className="ql-snow"
        // Quill's own stylesheet supplies alignment and indent classes; the
        // shared block styles the elements themselves — including tables, which
        // neither Quill nor the browser gives a border.
        sx={mergeSx(RICH_TEXT_BODY_SX, { '& .ql-editor': { padding: 0 } })}
      >
        <Box className="ql-editor" dangerouslySetInnerHTML={{ __html: policy.content || '' }} />
      </Box>
      {!hideUpdated && (
        <Typography
          data-testid="policy-renderer-updated"
          variant="caption"
          sx={{
            color: "text.secondary",
            mt: 4,
            display: 'block',
            textAlign: 'right'
          }}>
          Last updated {formatDate(policy.updated_at)}
        </Typography>
      )}
      {loading && (
        <Box data-testid="policy-renderer-refreshing" sx={{ position: 'fixed', top: 80, right: 24 }}>
          <CircularProgress size={18} />
        </Box>
      )}
    </Box>
  );
}
