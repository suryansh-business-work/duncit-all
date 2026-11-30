import type { SocialChatAttachmentKind, SocialChatAttachmentRule } from '../queries';

const BYTES_PER_MB = 1024 * 1024;
const PREFIX: readonly (readonly [string, SocialChatAttachmentKind])[] = [
  ['image/', 'IMAGE'],
  ['video/', 'VIDEO'],
  ['audio/', 'AUDIO'],
];

const extensionOf = (name: string): string => name.slice(name.lastIndexOf('.') + 1).toLowerCase();

/** What the browser's file dialog offers: every extension the network takes. */
export const acceptOf = (rules: readonly SocialChatAttachmentRule[]): string => [...new Set(rules.flatMap((rule) => rule.extensions.map((extension) => `.${extension}`)))].join(',');

/** The network's rule for this file, by what it is and its extension (an .mp4 may be a video or a sound); null when it takes no such file. */
export function ruleFor(file: File, rules: readonly SocialChatAttachmentRule[]): SocialChatAttachmentRule | null {
  const kind = PREFIX.find(([prefix]) => file.type.startsWith(prefix))?.[1] ?? 'FILE';
  return rules.find((rule) => rule.kind === kind && rule.extensions.includes(extensionOf(file.name))) ?? null;
}

export const megabytes = (bytes: number): number => Math.round(bytes / BYTES_PER_MB);
