/** Narrows the listing as the visitor types or picks; every card is already on the page. */

const KEYS = ['department', 'location', 'mode', 'type'] as const;

export function wireFilters(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('[data-careers-filters]');
  if (!form) return;
  const apply = () => {
    const data = new FormData(form);
    const search = String(data.get('q') ?? '')
      .trim()
      .toLowerCase();
    let shown = 0;
    for (const card of root.querySelectorAll<HTMLElement>('[data-job]')) {
      const picked = KEYS.every((key) => !data.get(key) || card.dataset[key] === data.get(key));
      const match = picked && (card.dataset.search ?? '').includes(search);
      card.hidden = !match;
      if (match) shown += 1;
    }
    const none = root.querySelector<HTMLElement>('[data-careers-nomatch]');
    if (none) none.hidden = shown > 0;
  };
  form.addEventListener('input', apply);
  form.addEventListener('change', apply);
  form.addEventListener('submit', (event) => event.preventDefault());
}
