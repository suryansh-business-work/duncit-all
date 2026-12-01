import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Rule {
  names: string[];
  action: string;
  args: unknown[];
  includes: { caps?: string[] };
}

const profile = JSON.parse(readFileSync(new URL('../../../deploy/simulator-seccomp.json', import.meta.url), 'utf8')) as {
  defaultAction: string;
  syscalls: Rule[];
};

/** True when a container holding no capability may make the call, whatever its arguments. */
const allowed = (name: string) =>
  profile.syscalls.some((rule) => rule.names.includes(name) && rule.action === 'SCMP_ACT_ALLOW' && rule.args.length === 0 && !rule.includes.caps);

describe('the workers’ seccomp profile', () => {
  it('allows the calls the browser sandboxes are built from, in a container with no capabilities', () => {
    expect(['chroot', 'clone', 'setns', 'unshare'].filter((name) => !allowed(name))).toEqual([]);
  });

  it('still refuses everything else by default, and the calls that reach the host', () => {
    expect(profile.defaultAction).toBe('SCMP_ACT_ERRNO');
    expect(['mount', 'umount2', 'bpf', 'init_module', 'reboot', 'swapon', 'setdomainname'].filter(allowed)).toEqual([]);
  });
});
