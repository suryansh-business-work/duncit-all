import { Link, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { crmSafeHref } from '@duncit/utils';

/** A link of a campaign, opened in a new tab; an address that is not a web one stays text. */
export function CampaignLink({ url }: Readonly<{ url: string }>) {
  const href = crmSafeHref(url);
  if (!href) {
    return (
      <Typography component="span" variant="body2" sx={{ wordBreak: 'break-all' }}>
        {url}
      </Typography>
    );
  }
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" variant="body2" underline="hover" sx={{ wordBreak: 'break-all' }}>
      {url}
      <OpenInNewIcon aria-hidden fontSize="inherit" sx={{ ml: 0.5, verticalAlign: 'middle' }} />
    </Link>
  );
}
