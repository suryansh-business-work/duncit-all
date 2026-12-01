import { Chip, Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../PlatformIcon';
import { TARGET_STATUS_COLORS, TARGET_STATUS_LABEL } from '../copy';
import type { SocialPublishTarget, SocialScheduledPost } from '../publish.queries';
import TargetNotes from './TargetNotes';

/** A network the post went to — a link to it there once it is out. */
function TargetChip({ target, label }: Readonly<{ target: SocialPublishTarget; label: string }>) {
  const common = {
    size: 'small',
    variant: 'outlined',
    color: TARGET_STATUS_COLORS[target.status],
    icon: <PlatformIcon platform={target.platform} fontSize="small" />,
    label,
  } as const;
  if (!target.permalink) return <Chip {...common} />;
  // The link wraps a plain chip, so there is one interactive element and it has content.
  return (
    <Link href={target.permalink} target="_blank" rel="noopener noreferrer" underline="none">
      <Chip {...common} sx={{ cursor: 'pointer' }} />
    </Link>
  );
}

/** Where a post goes, or went, with whom, and what each network made of it. */
export default function PostTargets({ post }: Readonly<{ post: SocialScheduledPost }>) {
  const { t } = useTranslation();
  return (
    <>
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 1 }}>
        {post.targets.map((target) => (
          <TargetChip key={target.account_id} target={target} label={`${target.account_name} · ${t(TARGET_STATUS_LABEL[target.status])}`} />
        ))}
      </Stack>
      {post.collaborators.length > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.5 }} data-testid="social-post-collaborators-line">
          {t('marketing.social.withCollaborators', { vars: { handles: post.collaborators.map((handle) => `@${handle}`).join(', ') } })}
        </Typography>
      )}
      <TargetNotes targets={post.targets} />
    </>
  );
}
