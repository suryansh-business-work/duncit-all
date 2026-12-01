import type { Locator, Page } from 'playwright-core';
import { z } from 'zod';
import { WorkerError } from '../errors.ts';

/**
 * How a step names the thing it acts on: what a person would call it (its role
 * and name, its label, its text), a test id, or the reference a snapshot gave
 * it. A CSS selector is the last resort, and only plain CSS — Playwright's own
 * engines (`xpath=`, `>>`) are refused so a scenario stays reviewable.
 */

const text = z.string().trim().min(1).max(200);

export const targetSchema = z
  .object({
    ref: z.string().regex(/^(?:f\d{1,4})?e\d{1,6}$/).optional(),
    role: z.string().regex(/^[a-z]{2,30}$/).optional(),
    name: text.optional(),
    label: text.optional(),
    test_id: text.optional(),
    text: text.optional(),
    placeholder: text.optional(),
    css: text.optional(),
    exact: z.boolean().default(false),
    nth: z.number().int().min(0).max(200).optional(),
  })
  .refine((target) => [target.ref, target.role, target.label, target.test_id, target.text, target.placeholder, target.css].some(Boolean), {
    message: 'Name the element by ref, role, label, test_id, text, placeholder or css',
  });

export type Target = z.infer<typeof targetSchema>;

const ENGINE_SYNTAX = />>|^\s*[\w-]+\s*=|:has-text|internal:/;

function base(page: Page, target: Target): Locator {
  const { exact } = target;
  if (target.ref) return page.locator(`aria-ref=${target.ref}`);
  if (target.test_id) return page.getByTestId(target.test_id);
  if (target.role) return page.getByRole(target.role as Parameters<Page['getByRole']>[0], target.name ? { name: target.name, exact } : {});
  if (target.label) return page.getByLabel(target.label, { exact });
  if (target.placeholder) return page.getByPlaceholder(target.placeholder, { exact });
  if (target.text) return page.getByText(target.text, { exact });
  const css = String(target.css);
  if (ENGINE_SYNTAX.test(css)) throw new WorkerError('INVALID_TARGET', 'Only a plain CSS selector is accepted');
  return page.locator(css);
}

export function locate(page: Page, target: Target): Locator {
  const locator = base(page, target);
  return target.nth === undefined ? locator : locator.nth(target.nth);
}

/** The target in a few words, for a log line. */
export function describeTarget(target: Target): string {
  const named = target.name ?? target.label ?? target.text ?? target.placeholder ?? target.test_id ?? target.ref ?? target.css ?? '';
  return [target.role, named].filter(Boolean).join(' ').slice(0, 120);
}
