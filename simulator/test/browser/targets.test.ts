import type { Page } from 'playwright-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeTarget, locate, targetSchema } from '../../src/browser/targets.ts';

const found = { nth: vi.fn((index: number) => ({ index })) };
const finder = () => vi.fn((..._args: unknown[]) => found);
const by = {
  locator: finder(),
  getByTestId: finder(),
  getByRole: finder(),
  getByLabel: finder(),
  getByPlaceholder: finder(),
  getByText: finder(),
};
const page = by as unknown as Page;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('targetSchema', () => {
  it('needs one way to find the element; a name alone is not one', () => {
    expect(targetSchema.safeParse({}).success).toBe(false);
    expect(targetSchema.safeParse({ name: 'Save' }).success).toBe(false);
    expect(targetSchema.safeParse({ name: 'Save', role: 'button' }).success).toBe(true);
  });

  it.each([
    ['a reference that is not a snapshot’s', { ref: 'e1 >> x' }],
    ['a role that is not a word', { role: 'Button!' }],
    ['a blank label', { label: '   ' }],
    ['a place past 200', { text: 'x', nth: 201 }],
    ['a name that is too long', { text: 'x'.repeat(201) }],
  ])('refuses %s', (_what, target) => {
    expect(targetSchema.safeParse(target).success).toBe(false);
  });

  it('accepts the references of a frame inside the page', () => {
    expect(targetSchema.parse({ ref: 'f2e14' })).toEqual({ ref: 'f2e14', exact: false });
  });
});

describe('locate', () => {
  it.each([
    ['a snapshot reference', { ref: 'e12' }, by.locator, ['aria-ref=e12']],
    ['a test id', { test_id: 'save' }, by.getByTestId, ['save']],
    ['a role', { role: 'button' }, by.getByRole, ['button', {}]],
    ['a role and name', { role: 'button', name: 'Save', exact: true }, by.getByRole, ['button', { name: 'Save', exact: true }]],
    ['a label', { label: 'Email' }, by.getByLabel, ['Email', { exact: false }]],
    ['a placeholder', { placeholder: 'Search' }, by.getByPlaceholder, ['Search', { exact: false }]],
    ['words on the page', { text: 'Join pod', exact: true }, by.getByText, ['Join pod', { exact: true }]],
    ['plain CSS', { css: 'a[href="/home"] > span' }, by.locator, ['a[href="/home"] > span']],
  ])('finds by %s', (_what, target, used, args) => {
    expect(locate(page, targetSchema.parse(target))).toBe(found);
    expect(used).toHaveBeenCalledExactlyOnceWith(...args);
  });

  it('takes the most exact way when several are given', () => {
    locate(page, targetSchema.parse({ ref: 'e1', test_id: 'a', role: 'button', label: 'b', text: 'c', css: 'd' }));
    expect(by.locator).toHaveBeenCalledExactlyOnceWith('aria-ref=e1');
    expect(by.getByTestId).not.toHaveBeenCalled();
  });

  it('picks one of several, the first included', () => {
    expect(locate(page, targetSchema.parse({ text: 'Join', nth: 0 }))).toEqual({ index: 0 });
    expect(locate(page, targetSchema.parse({ text: 'Join', nth: 3 }))).toEqual({ index: 3 });
  });

  it.each(['xpath=//a', ' text = Save', 'div >> span', 'button:has-text("Save")', 'internal:role=button'])(
    'refuses engine syntax in CSS: %s',
    (css) => {
      expect(() => locate(page, targetSchema.parse({ css }))).toThrow(expect.objectContaining({ code: 'INVALID_TARGET', status: 400 }));
      expect(by.locator).not.toHaveBeenCalled();
    },
  );
});

describe('describeTarget', () => {
  it.each([
    [{ role: 'button', name: 'Save' }, 'button Save'],
    [{ role: 'button' }, 'button'],
    [{ label: 'Email' }, 'Email'],
    [{ text: 'Join' }, 'Join'],
    [{ placeholder: 'Search' }, 'Search'],
    [{ test_id: 'save' }, 'save'],
    [{ ref: 'e1' }, 'e1'],
    [{ css: '.card' }, '.card'],
  ])('%j reads as %j', (target, words) => {
    expect(describeTarget(targetSchema.parse(target))).toBe(words);
  });

  it('keeps at most 120 characters', () => {
    expect(describeTarget(targetSchema.parse({ text: 'x'.repeat(200) }))).toHaveLength(120);
  });
});
