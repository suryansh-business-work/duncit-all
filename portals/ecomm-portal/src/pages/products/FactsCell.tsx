import { Chip, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { factsSummary, missingFactNames } from './product-facts';
import type { StoreProductRow } from './queries';

/** Whether a product's page states everything it must; what is missing shows on hover and to screen readers. */
export default function FactsCell({ row }: Readonly<{ row: StoreProductRow }>) {
  const { t } = useTranslation();
  const summary = factsSummary(row, t);
  if (row.facts_missing.length === 0) {
    return (
      <Typography variant="body2" component="span">
        {summary}
      </Typography>
    );
  }
  return (
    <Tooltip title={missingFactNames(row, t)} describeChild>
      <Chip size="small" color="warning" variant="outlined" label={summary} data-testid="product-facts-missing" />
    </Tooltip>
  );
}
