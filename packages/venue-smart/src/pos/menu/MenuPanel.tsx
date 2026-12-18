import { useMemo, useState } from 'react';
import { fireAndForget } from '@duncit/logs';
import { Box, ButtonBase, Card, Stack, TextField, Typography } from '@mui/material';
import type { LineInput } from '../desk/lines';
import { needsPick } from '../forms/dish-pick';
import type { PosDish, PosMenu } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { useSmartHost } from '../../common/host';
import { showPaise } from '../shared/money';
import DishPhoto from './DishPhoto';
import DishPickDialog from './DishPickDialog';
import ScanToAdd from './ScanToAdd';

interface Props {
  menu: PosMenu;
  /** A change is running: the dishes wait so a tap is never sent twice. */
  disabled: boolean;
  /** The register's barcode scanner is on: scan or type a pack's barcode to add its dish. */
  scanner: boolean;
  onAdd: (line: LineInput) => Promise<unknown>;
}

/** The menu's dishes under their categories, in the order each category first appears. */
function groupDishes(dishes: readonly PosDish[]): [string, PosDish[]][] {
  const groups = new Map<string, PosDish[]>();
  for (const dish of dishes) groups.set(dish.category, [...(groups.get(dish.category) ?? []), dish]);
  return [...groups.entries()];
}

/**
 * The menu as big tap targets. A dish with sizes or choices opens a small
 * picker; any other goes straight on the bill. Sold-out dishes stay visible
 * but cannot be tapped.
 */
export default function MenuPanel({ menu, disabled, scanner, onAdd }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState<PosDish | null>(null);
  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => groupDishes(menu.dishes.filter((dish) => dish.name.toLowerCase().includes(needle))), [menu.dishes, needle]);
  const tap = (dish: PosDish) => {
    if (needsPick(dish)) setPicking(dish);
    else fireAndForget(onAdd({ dish_id: dish.id, qty: 1 }), logger, 'venue-smart', 'pos.add');
  };

  return (
    <Stack spacing={1.5} component="section" aria-label={t('venueSmartWebPos.menu.heading')} data-testid="pos-menu">
      {scanner ? <ScanToAdd dishes={menu.dishes} paused={disabled || picking !== null} onAdd={onAdd} onPick={setPicking} /> : null}
      <TextField size="small" type="search" label={t('venueSmartWebPos.menu.search')} value={query} onChange={(event) => setQuery(event.target.value)} />
      {menu.dishes.length === 0 ? <Typography color="text.secondary">{t('venueSmartWebPos.menu.empty')}</Typography> : null}
      {menu.dishes.length > 0 && groups.length === 0 ? (
        <Typography color="text.secondary">{t('venueSmartWebPos.menu.noMatch', { vars: { query } })}</Typography>
      ) : null}
      {groups.map(([category, dishes]) => (
        <Stack key={category} spacing={1}>
          {category ? (
            <Typography variant="subtitle2" component="h3">
              {category}
            </Typography>
          ) : null}
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: (theme) => `repeat(auto-fill, minmax(${theme.spacing(18)}, 1fr))` }}>
            {dishes.map((dish) => {
              const off = dish.sold_out || !dish.available;
              return (
                <Card key={dish.id} variant="outlined">
                  <ButtonBase
                    onClick={() => tap(dish)}
                    disabled={disabled || off}
                    aria-label={t('venueSmartWebPos.menu.add', { vars: { name: dish.name } })}
                    data-testid={`pos-dish-${dish.id}`}
                    sx={{ width: '100%', p: 1.5, display: 'block', textAlign: 'left', opacity: (theme) => (off ? theme.palette.action.disabledOpacity : 1) }}
                  >
                    <DishPhoto url={dish.image_url} testId={`pos-dish-${dish.id}-photo`} />
                    <Typography variant="body2" sx={{ fontWeight: 'fontWeightBold' }}>
                      {dish.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {off ? t('venueSmartWebPos.menu.soldOut') : showPaise(dish.price_paise, menu.currency_symbol)}
                    </Typography>
                  </ButtonBase>
                </Card>
              );
            })}
          </Box>
        </Stack>
      ))}
      {picking ? <DishPickDialog dish={picking} symbol={menu.currency_symbol} onAdd={onAdd} onClose={() => setPicking(null)} /> : null}
    </Stack>
  );
}
