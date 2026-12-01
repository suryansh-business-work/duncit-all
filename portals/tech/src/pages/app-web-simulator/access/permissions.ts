import type { Translate } from '@duncit/table';
import type { CheckboxOption } from '../settings/forms/CheckboxGroup';
import { labelOf, type KeyMap } from '../shared/labels';

/** What each permission lets somebody do, in plain words, and the group it is read in. */

export const PERMISSION_KEY: KeyMap = {
  'simulator.view': 'simulatorAdmin.permission.view.label',
  'simulator.launch': 'simulatorAdmin.permission.launch.label',
  'simulator.interact': 'simulatorAdmin.permission.interact.label',
  'simulator.automation.execute': 'simulatorAdmin.permission.automation.label',
  'simulator.production.access': 'simulatorAdmin.permission.productionAccess.label',
  'simulator.production.mutate': 'simulatorAdmin.permission.productionMutate.label',
  'simulator.credentials.view_metadata': 'simulatorAdmin.permission.vaultView.label',
  'simulator.credentials.create': 'simulatorAdmin.permission.vaultCreate.label',
  'simulator.credentials.update': 'simulatorAdmin.permission.vaultUpdate.label',
  'simulator.credentials.use': 'simulatorAdmin.permission.vaultUse.label',
  'simulator.credentials.rotate': 'simulatorAdmin.permission.vaultRotate.label',
  'simulator.credentials.revoke': 'simulatorAdmin.permission.vaultRevoke.label',
  'simulator.credentials.manage_access': 'simulatorAdmin.permission.vaultAccess.label',
  'simulator.recordings.create': 'simulatorAdmin.permission.recordCreate.label',
  'simulator.recordings.view': 'simulatorAdmin.permission.recordView.label',
  'simulator.recordings.download': 'simulatorAdmin.permission.recordDownload.label',
  'simulator.recordings.delete': 'simulatorAdmin.permission.recordDelete.label',
  'simulator.video.edit': 'simulatorAdmin.permission.videoEdit.label',
  'simulator.video.render': 'simulatorAdmin.permission.videoRender.label',
  'simulator.video.generate': 'simulatorAdmin.permission.videoGenerate.label',
  'simulator.video.publish': 'simulatorAdmin.permission.videoPublish.label',
  'simulator.logs.view': 'simulatorAdmin.permission.logsView.label',
  'simulator.logs.security': 'simulatorAdmin.permission.logsSecurity.label',
  'simulator.settings.manage': 'simulatorAdmin.permission.settings.label',
  'simulator.mcp.execute': 'simulatorAdmin.permission.mcp.label',
};

const PERMISSION_HINT: KeyMap = {
  'simulator.view': 'simulatorAdmin.permission.view.hint',
  'simulator.launch': 'simulatorAdmin.permission.launch.hint',
  'simulator.interact': 'simulatorAdmin.permission.interact.hint',
  'simulator.automation.execute': 'simulatorAdmin.permission.automation.hint',
  'simulator.production.access': 'simulatorAdmin.permission.productionAccess.hint',
  'simulator.production.mutate': 'simulatorAdmin.permission.productionMutate.hint',
  'simulator.credentials.view_metadata': 'simulatorAdmin.permission.vaultView.hint',
  'simulator.credentials.create': 'simulatorAdmin.permission.vaultCreate.hint',
  'simulator.credentials.update': 'simulatorAdmin.permission.vaultUpdate.hint',
  'simulator.credentials.use': 'simulatorAdmin.permission.vaultUse.hint',
  'simulator.credentials.rotate': 'simulatorAdmin.permission.vaultRotate.hint',
  'simulator.credentials.revoke': 'simulatorAdmin.permission.vaultRevoke.hint',
  'simulator.credentials.manage_access': 'simulatorAdmin.permission.vaultAccess.hint',
  'simulator.recordings.create': 'simulatorAdmin.permission.recordCreate.hint',
  'simulator.recordings.view': 'simulatorAdmin.permission.recordView.hint',
  'simulator.recordings.download': 'simulatorAdmin.permission.recordDownload.hint',
  'simulator.recordings.delete': 'simulatorAdmin.permission.recordDelete.hint',
  'simulator.video.edit': 'simulatorAdmin.permission.videoEdit.hint',
  'simulator.video.render': 'simulatorAdmin.permission.videoRender.hint',
  'simulator.video.generate': 'simulatorAdmin.permission.videoGenerate.hint',
  'simulator.video.publish': 'simulatorAdmin.permission.videoPublish.hint',
  'simulator.logs.view': 'simulatorAdmin.permission.logsView.hint',
  'simulator.logs.security': 'simulatorAdmin.permission.logsSecurity.hint',
  'simulator.settings.manage': 'simulatorAdmin.permission.settings.hint',
  'simulator.mcp.execute': 'simulatorAdmin.permission.mcp.hint',
};

export const GROUP_KEY: KeyMap = {
  SESSIONS: 'simulatorAdmin.access.group.sessions',
  PRODUCTION: 'simulatorAdmin.access.group.production',
  VAULT: 'simulatorAdmin.access.group.vault',
  RECORDINGS: 'simulatorAdmin.access.group.recordings',
  VIDEO: 'simulatorAdmin.access.group.video',
  LOGS: 'simulatorAdmin.access.group.logs',
  SETTINGS: 'simulatorAdmin.access.group.settings',
  MCP: 'simulatorAdmin.access.group.mcp',
};

/** The second word of a permission names its group; the plain ones are about sessions. */
const GROUP_OF_WORD: Readonly<Record<string, string>> = {
  production: 'PRODUCTION',
  credentials: 'VAULT',
  recordings: 'RECORDINGS',
  video: 'VIDEO',
  logs: 'LOGS',
  settings: 'SETTINGS',
  mcp: 'MCP',
};

export function groupOf(permission: string): string {
  const [, word = ''] = permission.split('.');
  return GROUP_OF_WORD[word] ?? 'SESSIONS';
}

export interface PermissionGroup {
  key: string;
  label: string;
  options: CheckboxOption[];
}

/** Every permission the server knows, grouped, with the ones no AI ever has marked. */
export function permissionGroups(permissions: readonly string[], humanOnly: readonly string[], t: Translate): PermissionGroup[] {
  return Object.keys(GROUP_KEY)
    .map((key) => ({
      key,
      label: labelOf(GROUP_KEY, key, t),
      options: permissions
        .filter((permission) => groupOf(permission) === key)
        .map((permission) => ({
          value: permission,
          label: labelOf(PERMISSION_KEY, permission, t),
          hint: labelOf(PERMISSION_HINT, permission, t),
          mark: humanOnly.includes(permission) ? t('simulatorAdmin.access.peopleOnly') : undefined,
        })),
    }))
    .filter((group) => group.options.length > 0);
}

/** True when a role holds something else than it does by default, whatever was saved on the way there. */
export const differs = (held: readonly string[], standard: readonly string[]): boolean =>
  held.length !== standard.length || held.some((permission) => !standard.includes(permission));
