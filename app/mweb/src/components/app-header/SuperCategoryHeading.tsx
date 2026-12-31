import { Box, ButtonBase } from '@mui/material';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { AIRY } from '../ui-standard';

interface Props {
  superCats: ReadonlyArray<{ id: string; slug: string; name: string }>;
  value: string;
  onChange: (slug: string) => void;
}

/**
 * Home's super-category switch: the names side by side as the page's big
 * heading, the one you are in bright and the others quiet. Scrolls when the
 * names outgrow the screen. Native twin: SuperCategoryHeading.
 */
export default function SuperCategoryHeading({ superCats, value, onChange }: Readonly<Props>) {
  return (
    <Box
      data-testid="super-cat-tabs"
      sx={{
        width: '100%',
        maxWidth: APP_SHELL_MAX_WIDTH,
        mx: 'auto',
        px: AIRY.gutter,
        pb: 1,
        boxSizing: 'border-box',
        display: 'flex',
        gap: 3,
        overflowX: 'auto',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {superCats.map((item) => {
        const selected = item.slug === value;
        return (
          <ButtonBase
            key={item.id}
            data-testid={`super-cat-${item.slug}`}
            aria-label={item.name}
            aria-pressed={selected}
            onClick={() => onChange(item.slug)}
            sx={{
              flex: '0 0 auto',
              height: 48,
              borderRadius: 1,
              fontFamily: 'inherit',
              fontSize: 24,
              fontWeight: 700,
              lineHeight: '32px',
              letterSpacing: '-0.02em',
              color: selected ? 'text.primary' : 'text.secondary',
            }}
          >
            {item.name}
          </ButtonBase>
        );
      })}
    </Box>
  );
}
