import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { groupLinesByBrand, type BrandedLine } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props<T> {
  lines: readonly T[];
  /** One line, as a list item. */
  renderLine: (line: T) => ReactNode;
}

/**
 * A shipment's lines under the brand that sold them, one list per brand.
 * Native twin: components/pod-history/BrandLineGroups.
 */
export default function BrandLineGroups<T extends BrandedLine>({ lines, renderLine }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      {groupLinesByBrand(lines).map((group) => {
        const seller = group.seller ? t(group.seller.key, { vars: group.seller.vars }) : undefined;
        return (
          <Stack key={group.key} spacing={0.5}>
            {seller && (
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                {seller}
              </Typography>
            )}
            <Stack component="ul" aria-label={seller} spacing={0.75} sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {group.lines.map(renderLine)}
            </Stack>
          </Stack>
        );
      })}
    </Stack>
  );
}
