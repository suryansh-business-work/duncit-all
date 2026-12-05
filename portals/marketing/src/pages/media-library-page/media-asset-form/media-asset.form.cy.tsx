import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import {
  blankMediaAssetValues,
  cleanTags,
  mediaAssetSchema,
  mediaAssetValuesOf,
  nameFromUrl,
  toAddMediaInput,
  toUpdateMediaInput,
} from './media-asset.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

const valid = { url: 'https://ik.imagekit.io/duncit/logo.png', name: 'Duncit logo', kind: 'LOGO' as const, tags: ['brand', 'white'], storage: 'AUTO' as const };

describe('media asset form', () => {
  it('starts blank on the kind of the tab it was opened from', () => {
    expect(blankMediaAssetValues()).toEqual({ url: '', name: '', kind: 'LOGO', tags: [], storage: 'AUTO' });
    expect(blankMediaAssetValues('STICKER')).toEqual({ url: '', name: '', kind: 'STICKER', tags: [], storage: 'AUTO' });
    expect(blankMediaAssetValues('VIDEO', 'VPS')).toEqual({ url: '', name: '', kind: 'VIDEO', tags: [], storage: 'VPS' });
  });

  it('takes a https picture, a name of up to 80 characters, a kind and up to 10 tags of up to 30 characters', () => {
    const schema = mediaAssetSchema(translator());
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, name: 'n'.repeat(80), tags: Array.from({ length: 10 }, (_, i) => `${'t'.repeat(29)}${i}`) }).success).toBe(true);
    expect(schema.safeParse({ ...valid, url: 'https://images.pexels.com/photos/1/a.jpeg?auto=compress' }).success).toBe(true);
    expect(schema.safeParse({ ...valid, kind: 'VIDEO', url: 'https://drive.google.com/file/d/abc/view', storage: 'VPS' }).success).toBe(true);
    expect(schema.safeParse({ ...valid, kind: 'AUDIO', storage: 'IMAGEKIT' }).success).toBe(true);
  });

  it('asks for a picture, and for it to be a full https link', () => {
    const schema = mediaAssetSchema(translator());
    expect(messages(schema.safeParse({ ...valid, url: '   ' }))).toEqual(['url: Upload a file or paste a link to one.']);
    expect(messages(schema.safeParse({ ...valid, url: 'http://example.com/a.png' }))).toEqual(['url: Paste a full link that starts with https://']);
    expect(messages(schema.safeParse({ ...valid, url: 'example.com/a.png' }))).toEqual(['url: Paste a full link that starts with https://']);
    expect(messages(schema.safeParse({ ...valid, url: 'https://exa mple.com/a.png' }))).toEqual(['url: Paste a full link that starts with https://']);
  });

  it('asks for a name, under 81 characters', () => {
    const schema = mediaAssetSchema(translator());
    expect(messages(schema.safeParse({ ...valid, name: '  ' }))).toEqual(['name: Give the image a name.']);
    expect(messages(schema.safeParse({ ...valid, name: 'n'.repeat(81) }))).toEqual(['name: Keep the name under 80 characters.']);
  });

  it('refuses an unknown kind, an eleventh tag and a tag over 30 characters', () => {
    const schema = mediaAssetSchema(translator());
    expect(messages(schema.safeParse({ ...valid, kind: 'GIF' }))).toEqual(['kind: Say what the image is for.']);
    expect(messages(schema.safeParse({ ...valid, storage: 'S3' }))).toEqual(['storage: Say where to keep the file.']);
    expect(messages(schema.safeParse({ ...valid, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }))).toEqual(['tags: Add at most 10 tags.']);
    expect(messages(schema.safeParse({ ...valid, tags: ['ok', 't'.repeat(31)] }))).toEqual(['tags: Keep each tag under 30 characters.']);
  });

  it('does not ask for the picture again when only its name, kind and tags change', () => {
    const schema = mediaAssetSchema(translator(), 'edit');
    expect(schema.safeParse({ ...valid, url: '' }).success).toBe(true);
    expect(messages(schema.safeParse({ ...valid, url: '', name: '' }))).toEqual(['name: Give the image a name.']);
  });

  it('works without a translator, on the shipped copy', () => {
    expect(messages(mediaAssetSchema().safeParse({ ...valid, name: '' }))).toEqual(['name: Give the image a name.']);
  });

  it('names a picture after its file', () => {
    expect(nameFromUrl('https://ik.imagekit.io/d/marketing/summer-logo_v2.png?tr=w-320')).toBe('summer logo v2');
    expect(nameFromUrl('https://cdn.example.com/a/b/Diwali%20Sticker.webp#top')).toBe('Diwali Sticker');
    expect(nameFromUrl('https://cdn.example.com/broken%E0%A4%A.png')).toBe('broken%E0%A4%A');
    expect(nameFromUrl('https://cdn.example.com/')).toBe('');
    expect(nameFromUrl(`https://cdn.example.com/${'a'.repeat(120)}.png`)).toHaveLength(80);
  });

  it('keeps each tag once, trimmed, without blanks', () => {
    expect(cleanTags([' brand ', 'brand', '', '  ', 'festive'])).toEqual(['brand', 'festive']);
  });

  it('builds the add and update inputs, trimmed', () => {
    const values = { url: ' https://ik.imagekit.io/d/a.png ', name: ' Logo ', kind: 'LOGO' as const, tags: ['x', ' x ', 'y'], storage: 'VPS' as const };
    expect(toAddMediaInput(values)).toEqual({ name: 'Logo', kind: 'LOGO', url: 'https://ik.imagekit.io/d/a.png', tags: ['x', 'y'], folder_id: null, storage: 'VPS' });
    expect(toAddMediaInput(values, 'f1')).toMatchObject({ folder_id: 'f1' });
    expect(toUpdateMediaInput({ ...values, kind: 'PHOTO' })).toEqual({ name: 'Logo', kind: 'PHOTO', tags: ['x', 'y'] });
  });

  it('starts an edit from the image as it is, without sharing its tag list', () => {
    const asset = { url: 'https://ik.imagekit.io/d/a.png', name: 'Logo', kind: 'BACKGROUND' as const, tags: ['brand'] };
    const values = mediaAssetValuesOf(asset);
    expect(values).toEqual({ ...asset, storage: 'AUTO' });
    values.tags.push('changed');
    expect(asset.tags).toEqual(['brand']);
  });
});
