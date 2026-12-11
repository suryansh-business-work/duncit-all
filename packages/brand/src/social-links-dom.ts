/**
 * Refreshes the "Follow Duncit" rows SocialLinks.astro rendered at build time
 * with Marketing's current list, so a change in Marketing → Social Accounts →
 * Profile Links shows without a redeploy. A server that does not answer
 * leaves the built row exactly as it is. See ./social-links-view for how a
 * profile is drawn; this file is only the DOM.
 */
import { fetchBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';
import { socialLinkView, type SocialLinksCopy } from './social-links-view';

type FetchLinks = (graphqlUrl: string) => Promise<BrandSocialLink[] | null>;

function linkItem(link: BrandSocialLink, copy: SocialLinksCopy): HTMLLIElement {
  const view = socialLinkView(link, copy);
  const anchor = document.createElement('a');
  anchor.href = view.href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.title = view.title;
  const icon = document.createElement('i');
  icon.className = view.icon;
  icon.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'social-links-sr';
  name.textContent = view.label;
  anchor.append(icon, name);
  const item = document.createElement('li');
  item.append(anchor);
  return item;
}

/** Draw `links` into the row; a row with none is hidden, heading and all. */
export function renderSocialLinks(root: HTMLElement, links: readonly BrandSocialLink[]): void {
  const list = root.querySelector('[data-social-links-list]');
  if (!list) return;
  const copy: SocialLinksCopy = JSON.parse(root.dataset.copy ?? '{}');
  list.replaceChildren(...links.map((link) => linkItem(link, copy)));
  root.hidden = links.length === 0;
}

/**
 * Ask the server once per endpoint and redraw every row on the page that
 * names one (`data-graphql`). null — the server did not answer — keeps the
 * built rows.
 */
export async function refreshSocialLinks(scope: ParentNode = document, fetchLinks: FetchLinks = (url) => fetchBrandSocialLinks(url)): Promise<void> {
  const answers = new Map<string, Promise<BrandSocialLink[] | null>>();
  const rows = [...scope.querySelectorAll<HTMLElement>('[data-social-links]')];
  await Promise.all(
    rows.map(async (root) => {
      const graphqlUrl = root.dataset.graphql;
      if (!graphqlUrl) return;
      let answer = answers.get(graphqlUrl);
      if (!answer) {
        answer = fetchLinks(graphqlUrl);
        answers.set(graphqlUrl, answer);
      }
      const links = await answer;
      if (links) renderSocialLinks(root, links);
    }),
  );
}
