import { Stack, Typography } from '@mui/material';

/** The pod a table row is about. */
export interface PodTitleRow {
  pod_title: string;
  club_name: string;
  city_name: string;
}

/** A row's pod in a table cell: its title, with its club and city underneath. */
export default function PodTitleCell({ row }: Readonly<{ row: PodTitleRow }>) {
  return (
    <Stack sx={{ minWidth: 0, justifyContent: 'center', height: '100%' }}>
      <Typography variant="body2" noWrap>
        {row.pod_title}
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap>
        {[row.club_name, row.city_name].filter(Boolean).join(' · ')}
      </Typography>
    </Stack>
  );
}
