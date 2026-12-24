/**
 * Pre-commit lint (see .husky/pre-commit).
 *
 * Vendored third-party trees are left out before ESLint runs. eslint.code.config.mjs
 * already ignores them, but lint-staged would still put every staged path on one
 * command line, and an upstream update of open-wa-server (~1,400 .ts files) is far
 * past the Windows command-line limit ("The command line is too long").
 *
 * lint-staged only splits a file list to fit its own limit, which sits just under the
 * real one once the .cmd wrapper adds its own length, so a large commit still failed
 * with a chunk of about 7,900 characters. The list is split here, well below it.
 */
const VENDORED = ['portals/crm/open-wa-server/'];

const ESLINT =
  'eslint -c eslint.code.config.mjs --suppressions-location eslint-code-suppressions.json --max-warnings 0 --no-warn-ignored --pass-on-unpruned-suppressions';

const MAX_COMMAND_LENGTH = 6000;

const isVendored = (file) => {
  const path = file.replaceAll('\\', '/');
  return VENDORED.some((dir) => path.includes(`/${dir}`) || path.startsWith(dir));
};

export default {
  '*.{ts,tsx}': (files) => {
    const own = files.filter((file) => !isVendored(file));
    const commands = [];
    let batch = [];
    let length = ESLINT.length;
    for (const file of own.map((name) => JSON.stringify(name))) {
      if (batch.length && length + 1 + file.length > MAX_COMMAND_LENGTH) {
        commands.push(`${ESLINT} ${batch.join(' ')}`);
        batch = [];
        length = ESLINT.length;
      }
      batch.push(file);
      length += 1 + file.length;
    }
    if (batch.length) commands.push(`${ESLINT} ${batch.join(' ')}`);
    return commands;
  },
};
