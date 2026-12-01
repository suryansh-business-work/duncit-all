/**
 * The graphics card this BROWSER draws with, by `WEBGL_debug_renderer_info`.
 *
 * Only ever a hint on the page: a laptop's browser often draws with the
 * integrated chip while ComfyUI uses the dedicated one, some browsers hide the
 * name, and the browser may not even be on the paired computer. What unlocks
 * generating is what the bridge measured, checked by the server.
 */
export function browserGpu(doc: Document = document): string {
  const context = doc.createElement('canvas').getContext('webgl');
  const info = context?.getExtension('WEBGL_debug_renderer_info');
  if (!context || !info) return '';
  const name: unknown = context.getParameter(info.UNMASKED_RENDERER_WEBGL);
  return typeof name === 'string' ? readableGpu(name) : '';
}

/** `NVIDIA GeForce RTX 5060 Ti` out of `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x2D04) Direct3D11 …, D3D11)`. */
export function readableGpu(renderer: string): string {
  const angle = renderer.startsWith('ANGLE (') ? (renderer.slice('ANGLE ('.length).split(',')[1] ?? '') : renderer;
  const cut = angle.search(/ \(0x| Direct3D| OpenGL| Vulkan/);
  return (cut === -1 ? angle : angle.slice(0, cut)).trim();
}
