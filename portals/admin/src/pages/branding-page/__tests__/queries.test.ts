import { describe, expect, it } from 'vitest';
import { argumentsAt, fieldsAt, operationOf, variablesOf } from '../../../__tests__/gql-contract';
import {
  BRANDING,
  UPDATE_BRANDING,
  emptyBrandingForm,
  type BrandingFormState,
  type PlatformAssetFields,
  type PlatformPrefix,
} from '../queries';

const PLATFORM_PREFIXES: readonly PlatformPrefix[] = ['mweb', 'mobile', 'portals'];

/** `satisfies` keeps these lists exhaustive: tsc fails on a renamed or new key. */
const PLATFORM_ASSET_SUFFIXES = Object.keys({
  favicon_url: 0,
  logo_url: 0,
  splash_url: 0,
  splash_type: 0,
} satisfies Record<keyof PlatformAssetFields, number>);

const formKeys = Object.keys(emptyBrandingForm) as (keyof BrandingFormState)[];

describe('BRANDING', () => {
  it('is the parameterless Branding query — the name UPDATE_BRANDING refetches by', () => {
    expect(operationOf(BRANDING)).toEqual({ name: 'Branding', type: 'query' });
    expect(variablesOf(BRANDING)).toEqual({});
    expect(fieldsAt(BRANDING)).toEqual(['branding']);
  });

  it('selects every key the page copies into the form state', () => {
    const selected = fieldsAt(BRANDING, 'branding');
    for (const key of formKeys) {
      expect(selected).toContain(key);
    }
  });

  it('also returns fields the form does not own, so they survive a save', () => {
    const selected = fieldsAt(BRANDING, 'branding');
    expect(selected).toContain('home_show_all_vibe_categories');
    expect(selected).toContain('updated_at');
    expect(formKeys).not.toContain('home_show_all_vibe_categories');
    expect(formKeys).not.toContain('updated_at');
  });

  it('selects the four asset fields for each of the three platforms', () => {
    const selected = fieldsAt(BRANDING, 'branding');
    for (const prefix of PLATFORM_PREFIXES) {
      for (const suffix of PLATFORM_ASSET_SUFFIXES) {
        expect(selected).toContain(`${prefix}_${suffix}`);
      }
    }
  });

  it('selects the fold splash for the two apps', () => {
    const selected = fieldsAt(BRANDING, 'branding');
    for (const prefix of ['mweb', 'mobile']) {
      expect(selected).toContain(`${prefix}_splash_fold_url`);
      expect(selected).toContain(`${prefix}_splash_fold_type`);
    }
  });

  it('expands the all-vibe icon layout instead of returning an opaque blob', () => {
    expect(fieldsAt(BRANDING, 'branding', 'home_all_vibe_icon_layout')).toEqual([
      'position',
      'width',
      'height',
    ]);
  });
});

describe('UPDATE_BRANDING', () => {
  it('takes one UpdateBrandingInput and passes it straight through', () => {
    expect(operationOf(UPDATE_BRANDING)).toEqual({ name: 'UpdateBranding', type: 'mutation' });
    expect(variablesOf(UPDATE_BRANDING)).toEqual({ input: 'UpdateBrandingInput!' });
    expect(argumentsAt(UPDATE_BRANDING, 'updateBranding')).toEqual({ input: '$input' });
  });

  it('returns exactly what the query returns, so the saved form rehydrates', () => {
    expect(fieldsAt(UPDATE_BRANDING, 'updateBranding')).toEqual(fieldsAt(BRANDING, 'branding'));
  });
});

describe('emptyBrandingForm', () => {
  it('defaults the splash type to IMAGE on every platform', () => {
    expect(emptyBrandingForm.mweb_splash_type).toBe('IMAGE');
    expect(emptyBrandingForm.mobile_splash_type).toBe('IMAGE');
    expect(emptyBrandingForm.portals_splash_type).toBe('IMAGE');
    expect(emptyBrandingForm.mweb_splash_fold_type).toBe('IMAGE');
    expect(emptyBrandingForm.mobile_splash_fold_type).toBe('IMAGE');
  });

  it('ships the MUI default primary and the home tagline as seeded copy', () => {
    expect(emptyBrandingForm.primary_color).toBe('#1976d2');
    expect(emptyBrandingForm.home_header_tagline).toBe('It All Starts Here!');
  });

  it('leaves the icon layout null so an unset icon is not positioned', () => {
    expect(emptyBrandingForm.home_all_vibe_icon_layout).toBeNull();
  });

  it('keeps the bundled (LOCAL) theme tokens with every server token blank', () => {
    expect(emptyBrandingForm.theme_token_source).toBe('LOCAL');
    expect(Object.values(emptyBrandingForm.theme_tokens_light).every((value) => value === '')).toBe(true);
    expect(Object.values(emptyBrandingForm.theme_tokens_dark).every((value) => value === '')).toBe(true);
    expect(Object.keys(emptyBrandingForm.theme_tokens_light)).toHaveLength(19);
  });

  it('blanks every other field, so a fresh form never saves stray defaults', () => {
    const seeded = new Set([
      'primary_color',
      'home_header_tagline',
      'mweb_splash_type',
      'mobile_splash_type',
      'portals_splash_type',
      'mweb_splash_fold_type',
      'mobile_splash_fold_type',
      'home_all_vibe_icon_layout',
      'theme_token_source',
      'theme_tokens_light',
      'theme_tokens_dark',
      'default_color_theme',
      'default_color_mode',
      'enabled_color_themes',
    ]);
    const stray = formKeys.filter((key) => !seeded.has(key) && emptyBrandingForm[key] !== '');
    expect(stray).toEqual([]);
  });

  it('seeds the colour-theme defaults the server answers for a fresh install', () => {
    expect(emptyBrandingForm).toMatchObject({
      default_color_theme: 'violet',
      default_color_mode: 'DARK',
      enabled_color_themes: [],
      home_host_cta_image_url: '',
      home_discover_card_image_url: '',
    });
  });
});
