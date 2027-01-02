import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';
import { trendSx } from '../../src/home/homePhone';

const theme = createTheme();
const PHONE = theme.breakpoints.down('sm');

describe('The home’s trend line on a phone', () => {
  it('reads green only on a better day than yesterday', () => {
    expect(trendSx(12)(theme)).toEqual({ [PHONE]: { color: 'success.main', fontWeight: 700 } });
    for (const change of [0, -8, null, undefined]) expect(trendSx(change)(theme)).toEqual({ [PHONE]: {} });
  });
});
