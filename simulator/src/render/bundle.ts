import path from 'node:path';
import { bundle } from '@remotion/bundler';

/**
 * Run once, when the image is built: turns the Tech portal's composition into
 * the static site the renderer opens. The container never bundles at run time.
 */
const entryPoint = path.resolve(process.env.SIMULATOR_COMPOSITION_ENTRY ?? '../portals/tech/src/pages/app-web-simulator/composition/remotion/index.ts');
const outDir = path.resolve(process.env.SIMULATOR_COMPOSITION_DIR ?? './composition-bundle');

await bundle({ entryPoint, outDir, enableCaching: false });
process.stdout.write(`Bundled ${entryPoint} into ${outDir}\n`);
