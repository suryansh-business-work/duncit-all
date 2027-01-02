import { Avatar } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { layout, radii } from '@duncit/auth-tokens';

const SIZE = layout.touchTargetIos;
const SIZE_SX = { width: SIZE, height: SIZE } as const;

/** A brand's logo, or its first letter on a soft disc. Native twin: brand-studio/BrandAvatar. */
export default function BrandAvatar({ name, logoUrl }: Readonly<{ name: string; logoUrl: string | null | undefined }>) {
  if (logoUrl) {
    return <Avatar variant="rounded" src={logoUrl} alt="" sx={{ ...SIZE_SX, borderRadius: `${radii.xs}px` }} />;
  }
  return (
    <Avatar aria-hidden sx={(theme) => ({ ...SIZE_SX, fontWeight: 700, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.12) })}>
      {name.charAt(0).toUpperCase()}
    </Avatar>
  );
}
