import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import strategicNetwork from '../src/demos/strategic-network';

const demo = (id: string) => {
  const found = strategicNetwork.demos.find((one) => one.id === id);
  if (!found) throw new Error(`No demo ${id}`);
  return found;
};
const run = (id: string, change: Record<string, unknown> = {}) => demo(id).compute?.({ ...(demo(id).mock as object), ...change }) ?? {};

describe('strategic-network demos', () => {
  it('shows the chips, and an unscored pair as not scored', () => {
    const chips = demo('chips');
    const shown = (change: object = {}) => renderToStaticMarkup(createElement(Fragment, null, chips.render?.({ ...(chips.mock as object), ...change })));
    expect(shown()).toContain('72');
    expect(shown({ compatibility: null })).not.toContain('>0<');
    expect(run('chips')['Score colour']).toBe('success');
    expect(run('chips', { compatibility: null })['Score colour']).toBe('default');
  });

  it('says what is known about a partner and nothing more', () => {
    expect(run('partner-facts')['Straight line']).toBe('850 m');
    expect(run('partner-facts').Prices).toHaveLength(2);
    expect(run('partner-facts', { driving: null })['By road']).not.toContain('0');
  });

  it('joins and parts pins by the gap', () => {
    expect(run('pins').Pins).toEqual(['cafe + studio', 'hall']);
    expect(run('pins', { gap: 5 }).Pins).toEqual(['cafe', 'studio', 'hall']);
  });

  it('never makes a link out of something that is not one', () => {
    expect(run('links')).toEqual({ WhatsApp: 'https://wa.me/919000000001', Website: 'https://claycafe.example.com' });
    expect(run('links', { whatsapp: '12', website: 'javascript:alert(1)' })).toEqual({ WhatsApp: 'no link', Website: 'no link' });
  });
});
