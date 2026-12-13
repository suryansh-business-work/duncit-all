/**
 * A short message at the bottom of the screen ("Link copied"), read out by
 * screen readers through a polite live region. One region serves the page.
 */
export const TOAST_MS = 3200;

let timer: ReturnType<typeof setTimeout> | undefined;

function region(): HTMLElement {
  const found = document.querySelector<HTMLElement>('[data-toast]');
  if (found) return found;
  const node = document.createElement('div');
  node.dataset.toast = '';
  node.setAttribute('role', 'status');
  node.setAttribute('aria-live', 'polite');
  node.className =
    'pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-3 font-head text-sm font-bold text-cream shadow-lift transition-opacity duration-300 opacity-0';
  document.body.append(node);
  return node;
}

export function toast(text: string): void {
  const node = region();
  node.textContent = text;
  node.classList.replace('opacity-0', 'opacity-100');
  clearTimeout(timer);
  timer = setTimeout(() => {
    node.classList.replace('opacity-100', 'opacity-0');
  }, TOAST_MS);
}
