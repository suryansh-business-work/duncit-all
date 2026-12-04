import { z } from 'zod';

/** What the API server sends to open a session. Every bound is enforced here too. */

const host = z.string().trim().min(1).max(253);

export const browserSchema = z.enum(['chromium', 'firefox', 'webkit']);
export type BrowserEngine = z.infer<typeof browserSchema>;

export const NETWORK_PROFILES = ['NONE', 'FAST_4G', 'SLOW_4G', 'SLOW_3G', 'OFFLINE'] as const;
export type NetworkProfile = (typeof NETWORK_PROFILES)[number];

export const sessionSpecSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  browser: browserSchema,
  start_url: z.url(),
  device: z.object({
    width: z.number().int().min(240).max(3840),
    height: z.number().int().min(240).max(3840),
    scale: z.number().min(1).max(4),
    user_agent: z.string().max(400).default(''),
    mobile: z.boolean(),
    touch: z.boolean(),
    locale: z.string().max(20).default('en-IN'),
    timezone: z.string().max(60).default('Asia/Kolkata'),
  }),
  network: z.enum(NETWORK_PROFILES).default('NONE'),
  policy: z.object({
    navigation_hosts: z.array(host).min(1).max(40),
    /** Pages the application links out to (its Terms, its Privacy Policy): they may be opened and read, never changed. */
    link_hosts: z.array(host).max(20).default([]),
    resource_hosts: z.array(host).max(80).default([]),
    graphql_url: z.string().max(300).default(''),
    read_only: z.boolean(),
    follow_tabs: z.boolean().default(true),
  }),
  privacy: z.object({
    mask_personal_text: z.boolean().default(true),
    selectors: z.array(z.string().trim().min(1).max(200)).max(40).default([]),
  }),
  limits: z.object({
    idle_ms: z.number().int().min(30_000).max(3_600_000),
    max_ms: z.number().int().min(60_000).max(14_400_000),
  }),
});

export type SessionSpec = z.infer<typeof sessionSpecSchema>;

/** The longest side a capture may have: 4K, the largest export there is. */
const MAX_SIDE = 3840;

/** The picture's real size: what the browser paints, within the ceiling, on even numbers (H.264 needs them). */
export function captureSize(device: { width: number; height: number; scale: number }): { width: number; height: number } {
  const ratio = Math.min(device.scale, MAX_SIDE / Math.max(device.width, device.height));
  const even = (value: number): number => Math.max(2, Math.floor((value * ratio) / 2) * 2);
  return { width: even(device.width), height: even(device.height) };
}
