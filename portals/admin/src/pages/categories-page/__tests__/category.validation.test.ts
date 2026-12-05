import { describe, expect, it } from 'vitest';
import { CATEGORY_LIMITS, categoryFieldErrors, serverFieldError } from '../category/category.validation';
import { blankForm, type FormState, type Level } from '../queries';

/** Echoes the key and its vars, so a test sees which message was picked and with what. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key;

const errorsOf = (level: Level, over: Partial<FormState>) =>
  categoryFieldErrors({ ...blankForm, name: 'Cricket', ...over }, level, t);

describe('categoryFieldErrors', () => {
  it('passes a valid form on every level', () => {
    expect(errorsOf('SUPER', {})).toEqual({});
    expect(errorsOf('CATEGORY', { icon_layout_mweb: { position: 'LEFT', width: 1, height: 200 } })).toEqual({});
    expect(errorsOf('SUB', { min_pax: 50, max_co_hosts: 5 })).toEqual({});
  });

  it('asks for a name before it asks for a longer one, and trims first', () => {
    expect(errorsOf('SUPER', { name: '' })).toEqual({ name: 'admin.categories.form.nameRequired' });
    expect(errorsOf('SUPER', { name: '   ' })).toEqual({ name: 'admin.categories.form.nameRequired' });
    expect(errorsOf('SUPER', { name: ' A ' })).toEqual({ name: 'admin.categories.form.nameMin {"min":2}' });
    expect(errorsOf('SUPER', { name: 'Ab' })).toEqual({});
  });

  it('refuses a name longer than the limit', () => {
    const max = CATEGORY_LIMITS.name.max;
    expect(errorsOf('SUPER', { name: 'x'.repeat(max) })).toEqual({});
    expect(errorsOf('SUPER', { name: 'x'.repeat(max + 1) })).toEqual({
      name: `admin.categories.form.tooLong {"max":${max}}`,
    });
  });

  it('holds the sort order to a whole number from 0 to 9999', () => {
    const range = 'admin.categories.form.wholeRange {"min":0,"max":9999}';
    expect(errorsOf('SUPER', { sort_order: -1 })).toEqual({ sort_order: range });
    expect(errorsOf('SUPER', { sort_order: 10000 })).toEqual({ sort_order: range });
    expect(errorsOf('SUPER', { sort_order: 1.5 })).toEqual({ sort_order: range });
    expect(errorsOf('SUPER', { sort_order: 9999 })).toEqual({});
  });

  it('caps the free-text fields', () => {
    expect(errorsOf('SUPER', { description: 'x'.repeat(2001) })).toHaveProperty('description');
    expect(errorsOf('SUPER', { mediaText: 'x'.repeat(4001) })).toHaveProperty('mediaText');
    expect(errorsOf('SUPER', { icon: 'x'.repeat(1001) })).toHaveProperty('icon');
    expect(errorsOf('SUPER', { icon_dark: 'x'.repeat(1001) })).toHaveProperty('icon_dark');
  });

  it('keys an icon layout error by surface and side, on CATEGORY only', () => {
    const bad = { icon_layout_mweb: { position: 'TOP' as const, width: 0, height: 201 } };
    expect(errorsOf('CATEGORY', bad)).toEqual({
      'icon_layout_mweb.width': 'admin.categories.form.wholeRange {"min":1,"max":200}',
      'icon_layout_mweb.height': 'admin.categories.form.wholeRange {"min":1,"max":200}',
    });
    expect(errorsOf('CATEGORY', { icon_layout_native: { position: 'TOP', width: 40, height: 0 } })).toEqual({
      'icon_layout_native.height': 'admin.categories.form.wholeRange {"min":1,"max":200}',
    });
    // Not sent from SUPER or SUB, so never a reason to refuse.
    expect(errorsOf('SUPER', bad)).toEqual({});
    expect(errorsOf('SUB', bad)).toEqual({});
  });

  it('accepts a layout that was never configured', () => {
    expect(errorsOf('CATEGORY', { icon_layout_mweb: null, icon_layout_native: null })).toEqual({});
  });

  it('bounds min pax and co-hosts on SUB only', () => {
    expect(errorsOf('SUB', { min_pax: 51 })).toEqual({ min_pax: 'admin.categories.form.wholeRange {"min":0,"max":50}' });
    expect(errorsOf('SUB', { max_co_hosts: 0 })).toEqual({
      max_co_hosts: 'admin.categories.form.wholeRange {"min":1,"max":5}',
    });
    expect(errorsOf('CATEGORY', { min_pax: 51, max_co_hosts: 0 })).toEqual({});
  });
});

describe('serverFieldError', () => {
  it('pins the duplicate-sibling refusal on the name', () => {
    expect(serverFieldError('A sibling with that name already exists', t)).toEqual({
      name: 'admin.categories.form.nameTaken',
    });
  });

  it('leaves every other answer to the banner', () => {
    expect(serverFieldError('Category not found', t)).toEqual({});
    expect(serverFieldError(null, t)).toEqual({});
  });
});
