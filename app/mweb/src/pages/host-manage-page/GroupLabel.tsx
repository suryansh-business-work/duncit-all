import { Typography } from '@mui/material';

/** The small uppercase line over a group of cards. Native twin: components/host-manage/GroupLabel. */
export default function GroupLabel({ text }: Readonly<{ text: string }>) {
  return (
    <Typography variant="overline" component="h2" sx={{ color: 'text.secondary', fontWeight: 600, px: 0.5 }}>
      {text}
    </Typography>
  );
}
