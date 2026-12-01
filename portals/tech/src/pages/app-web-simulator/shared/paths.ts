/** Where every App Web Simulator page lives. One list, so a link and a route cannot drift apart. */
export const SIMULATOR_ROOT = '/app-web-simulator';

export const SIMULATOR_PATHS = {
  overview: `${SIMULATOR_ROOT}/overview`,
  launch: `${SIMULATOR_ROOT}/launch`,
  devices: `${SIMULATOR_ROOT}/devices`,
  vault: `${SIMULATOR_ROOT}/vault`,
  access: `${SIMULATOR_ROOT}/access`,
  scenarios: `${SIMULATOR_ROOT}/scenarios`,
  recordings: `${SIMULATOR_ROOT}/recordings`,
  editor: `${SIMULATOR_ROOT}/editor`,
  generation: `${SIMULATOR_ROOT}/generation`,
  renders: `${SIMULATOR_ROOT}/renders`,
  publishing: `${SIMULATOR_ROOT}/publishing`,
  logs: `${SIMULATOR_ROOT}/logs`,
  settings: `${SIMULATOR_ROOT}/settings`,
} as const;

/** The workspace of one open session. */
export const sessionPath = (id: string): string => `${SIMULATOR_PATHS.launch}/${id}`;
/** The editor of one scenario; `new` starts an empty one. */
export const scenarioPath = (id: string): string => `${SIMULATOR_PATHS.scenarios}/${id}`;
/** The timeline editor of one video. */
export const videoPath = (id: string): string => `${SIMULATOR_PATHS.editor}/${id}`;
/** The script, voice and captions of one video. */
export const generationPath = (id: string): string => `${SIMULATOR_PATHS.generation}/${id}`;
