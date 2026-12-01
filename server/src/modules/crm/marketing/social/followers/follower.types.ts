import type { SocialPlatform } from '../social.types';

/**
 * Marketing → Direct Messages → Followers: the vocabulary the files here share.
 *
 * No network but X and YouTube hands out the list of people who follow an
 * account, so a follower is known in one of three ways, and may be known in
 * several: the network listed them, the network confirmed it about somebody
 * who wrote to us, or they are on a list the network gave a person to download.
 */
export const FOLLOWER_SOURCES = ['NETWORK', 'CHAT', 'FILE'] as const;
export type FollowerSource = (typeof FOLLOWER_SOURCES)[number];

/** NOT_FOLLOWING is somebody who wrote to us and never followed: kept so they are not asked about at every read, never listed. */
export const FOLLOWER_STATES = ['FOLLOWING', 'LEFT', 'NOT_FOLLOWING'] as const;
export type FollowerState = (typeof FOLLOWER_STATES)[number];

/** Sent from here, sent by hand in the network's own app, or not at all. */
export const FOLLOWER_REACHES = ['NOW', 'BY_HAND', 'NONE'] as const;
export type FollowerReach = (typeof FOLLOWER_REACHES)[number];

/** Why a follower can or cannot be messaged. */
export const FOLLOWER_REASONS = [
  'READY',
  'NEVER_WROTE',
  'WINDOW_CLOSED',
  'ACCOUNT_NOT_READY',
  'DMS_CLOSED',
  'NO_ID',
  'NO_API',
  'OPTED_OUT',
  'DO_NOT_MESSAGE',
  'LEFT',
] as const;
export type FollowerReason = (typeof FOLLOWER_REASONS)[number];

/** Why one message of a send to several people did not go, on top of the reasons above. */
export const FOLLOWER_SKIPS = [...FOLLOWER_REASONS, 'TOO_SOON', 'ALREADY_QUEUED', 'DAILY_LIMIT', 'INTERRUPTED', 'SWITCHED_OFF', 'REFUSED'] as const;
export type FollowerSkip = (typeof FOLLOWER_SKIPS)[number];

export const FOLLOWER_MESSAGE_STATUSES = ['QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'] as const;
export type FollowerMessageStatus = (typeof FOLLOWER_MESSAGE_STATUSES)[number];

/** Sent from here one at a time, sent from here to several people, or said to have been sent by hand. */
export const FOLLOWER_MESSAGE_WAYS = ['DIRECT', 'BULK', 'BY_HAND'] as const;
export type FollowerMessageWay = (typeof FOLLOWER_MESSAGE_WAYS)[number];

/** PARTIAL: the network stopped before the end of the list, so nobody is taken to have left. */
export const FOLLOWER_READ_STATUSES = ['RUNNING', 'DONE', 'PARTIAL', 'FAILED'] as const;
export type FollowerReadStatus = (typeof FOLLOWER_READ_STATUSES)[number];

/** Why an account's list cannot be read now. */
export const FOLLOWER_BLOCKS = ['FILE_ONLY', 'SWITCHED_OFF', 'NEEDS_PERMISSION', 'RECONNECT'] as const;
export type FollowerBlock = (typeof FOLLOWER_BLOCKS)[number];

/** A follower as a network or a file names them. */
export interface FoundFollower {
  /** The network's id for the person; '' when a file gave only their username. */
  external_id: string;
  username: string;
  name: string;
  avatar_url: string;
  /** How many follow them; null where the network does not say. */
  followers_count: number | null;
  verified: boolean;
  /** Whether X takes a DM to them from this account; null where it does not say. */
  receives_dm: boolean | null;
  /** When they followed; null where the network does not say. */
  followed_at: Date | null;
}

/** How each network's followers become known. */
export const FOLLOWER_LIST_SOURCE: Readonly<Record<SocialPlatform, FollowerSource>> = {
  INSTAGRAM: 'CHAT',
  FACEBOOK: 'FILE',
  THREADS: 'FILE',
  YOUTUBE: 'NETWORK',
  LINKEDIN: 'FILE',
  X: 'NETWORK',
};

/** A username as it is compared: without its @, in lower case. */
export const usernameKey = (username: string): string => {
  const bare = username.trim().toLowerCase();
  return bare.startsWith('@') ? bare.slice(1) : bare;
};
