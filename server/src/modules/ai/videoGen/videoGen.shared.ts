import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { HIGH_VRAM_MB, MIN_VRAM_MB, type ComputeTier } from './videoGen.types';

/** Who may plan and generate videos: the seats that make reels. */
export const VIDEO_GEN_ROLES: readonly string[] = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'AI_MANAGER'];
/** Who may make a video public without asking, and edit the model profiles. */
export const VIDEO_GEN_MANAGERS: readonly string[] = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

export interface VideoActor {
  id: string;
  email: string;
  /** A manager decides for themself; anyone else's public share waits for one. */
  manager: boolean;
}

export function videoActor(ctx: GraphQLContext): VideoActor {
  const user = requireRole(ctx, VIDEO_GEN_ROLES);
  return { id: user.id, email: user.email ?? '', manager: user.roles.some((role) => VIDEO_GEN_MANAGERS.includes(role)) };
}

const refusal =
  (code: string) =>
  (message: string, extensions: Record<string, unknown> = {}): GraphQLError =>
    new GraphQLError(message, { extensions: { ...extensions, code } });

export const badInput = refusal('BAD_USER_INPUT');
export const notFound = refusal('NOT_FOUND');
export const conflict = refusal('CONFLICT');
export const unavailable = refusal('AI_UNAVAILABLE');
/** Generation is locked: no computer that can render is connected. `reasons` says why. */
export const locked = refusal('VIDEO_GEN_LOCKED');

export const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

/** One line of text: anything else is ''. */
export const line = (value: unknown, max: number): string => (typeof value === 'string' ? value.replaceAll(/\s+/g, ' ').trim().slice(0, max) : '');

export const isId = (value: string): boolean => mongoose.isValidObjectId(value);

export function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A finite number within bounds, or the fallback — nothing a bridge or a model sends is trusted to be one. */
export function bounded(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function tierOf(vramMb: number): ComputeTier {
  if (vramMb >= HIGH_VRAM_MB) return 'HIGH';
  return vramMb >= MIN_VRAM_MB ? 'MEDIUM' : 'LOW';
}

function versionParts(value: string): number[] | null {
  const parts = value.split('.').map(Number);
  return parts.length === 3 && parts.every((part) => Number.isInteger(part) && part >= 0) ? parts : null;
}

/** `1.10.0` is newer than `1.9.3`; a version that is not three numbers is older than everything. */
export function versionAtLeast(version: string, floor: string): boolean {
  const have = versionParts(version);
  const want = versionParts(floor);
  if (!have || !want) return false;
  const at = have.findIndex((part, index) => part !== want[index]);
  return at === -1 || have[at] > want[at];
}
