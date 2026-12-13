/**
 * The comments under the selected Learning video: the same comments as in the
 * Duncit app. Anyone can read them; writing one needs a Duncit sign-in (the
 * phone-code dialog), and a member can delete their own.
 */
import { fireAndForget, logs } from '@duncit/logs';
import { interpolate } from '@duncit/i18n';
import { TUTORIAL_COMMENT_MAX } from '@duncit/utils';
import { el, icon } from '../survey/dom';
import { askApi } from './api';
import type { CommentsCopy } from '../../lib/apps-copy';
import { ADD_COMMENT, COMMENTS, DELETE_COMMENT, type CommentPage, type VideoComment } from './queries';
import { clearSession, isSignedIn, readName } from './session';
import { toast } from './toast';

export interface CommentsDeps {
  url: string;
  copy: CommentsCopy;
  signIn: () => Promise<boolean>;
  /** The visitor signed in or out here; the page refreshes what depends on it. */
  onAuthChange: () => void;
}

export interface CommentsPanel {
  show: (videoId: string) => void;
  setAllowed: (allowed: boolean) => void;
  /** Redraws the sign-in line and reloads the comments (whose "mine" flags depend on who is signed in). */
  refresh: () => void;
}

const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-head text-sm font-extrabold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60';

/** Checks a comment like the server does (trimmed, 1..TUTORIAL_COMMENT_MAX); '' when it may be posted. */
export function commentProblem(text: string, copy: CommentsCopy): string {
  const value = text.trim();
  if (!value) return copy.required;
  return value.length > TUTORIAL_COMMENT_MAX ? interpolate(copy.tooLong, { max: TUTORIAL_COMMENT_MAX }) : '';
}

function avatar(comment: VideoComment, name: string): HTMLElement {
  const photo = comment.author?.profile_photo;
  if (photo) return el('img', { class: 'h-9 w-9 shrink-0 rounded-full object-cover', attrs: { src: photo, alt: '', width: 36, height: 36, loading: 'lazy' } });
  return el('span', { class: 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light font-head text-sm font-extrabold text-primary-ink', text: name.charAt(0).toUpperCase(), attrs: { 'aria-hidden': 'true' } });
}

const dateLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'medium' });
};

export function createComments(root: HTMLElement, deps: CommentsDeps): CommentsPanel {
  const { copy, url } = deps;
  const count = el('p', { class: 'text-sm font-semibold text-ink-soft' });
  const auth = el('div', { class: 'mt-4' });
  const status = el('p', { class: 'mt-4 text-sm text-ink-soft', attrs: { role: 'status' } });
  const list = el('ul', { class: 'mt-4 flex flex-col gap-4' });
  const more = el('button', { class: `${BUTTON} mt-4 border border-line text-ink hover:border-ink`, text: copy.more, attrs: { type: 'button', hidden: true } });
  root.replaceChildren(el('h3', { class: 'font-head text-xl font-extrabold text-ink', text: copy.heading }), count, auth, status, list, more);
  let videoId = '';
  let page = 1;
  let total = 0;
  let allowed = true;

  const drawCount = () => {
    count.textContent = interpolate(copy.count, { total });
  };
  const drawStatus = () => {
    status.textContent = list.children.length === 0 ? copy.empty : '';
  };
  const row = (comment: VideoComment): HTMLElement => {
    const name = comment.author?.full_name?.trim() || copy.you;
    const item = el('li', { class: 'flex gap-3' }, [
      avatar(comment, name),
      el('div', { class: 'min-w-0 flex-1' }, [
        el('p', { class: 'flex flex-wrap items-baseline gap-x-2' }, [
          el('span', { class: 'font-head text-sm font-extrabold text-ink', text: name }),
          el('time', { class: 'text-xs text-ink-soft', text: dateLabel(comment.created_at), attrs: { datetime: comment.created_at } }),
        ]),
        el('p', { class: 'mt-1 text-[0.95rem] break-words whitespace-pre-line text-ink', text: comment.text }),
      ]),
    ]);
    if (comment.is_mine) {
      const remove = el('button', { class: 'self-start rounded-full p-2 text-ink-soft hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-primary', attrs: { type: 'button', 'aria-label': copy.remove, title: copy.remove } }, [icon('fa-trash-can')]);
      remove.addEventListener('click', () => {
        askApi(url, DELETE_COMMENT, { comment_id: comment.id })
          .then(() => {
            item.remove();
            total = Math.max(0, total - 1);
            drawCount();
            drawStatus();
          })
          .catch((error: unknown) => {
            console.warn('comment not deleted', error);
            toast(copy.removeFailed);
          });
      });
      item.append(remove);
    }
    return item;
  };

  const load = async (first: boolean) => {
    const asked = videoId;
    try {
      const { tutorialComments } = await askApi<{ tutorialComments: CommentPage }>(url, COMMENTS, { tutorial_id: asked, page });
      if (asked !== videoId) return;
      if (first) list.replaceChildren();
      list.append(...tutorialComments.rows.map(row));
      total = tutorialComments.total;
      more.hidden = !tutorialComments.has_more;
      drawCount();
      drawStatus();
    } catch (error) {
      console.warn('comments not loaded', error);
      if (asked === videoId) status.textContent = copy.error;
    }
  };

  const form = (): HTMLElement => {
    const field = el('textarea', {
      class: 'w-full resize-y rounded-2xl border border-line bg-surface p-3 text-ink focus-visible:outline-2 focus-visible:outline-primary',
      attrs: { id: 'appCommentText', rows: 3, maxlength: TUTORIAL_COMMENT_MAX, placeholder: copy.placeholder, 'aria-describedby': 'appCommentHelp' },
    });
    const help = el('p', { class: 'text-xs text-ink-soft', attrs: { id: 'appCommentHelp' } });
    const problem = el('p', { class: 'text-sm font-semibold text-primary-ink', attrs: { role: 'alert' } });
    const post = el('button', { class: `${BUTTON} bg-primary-dark text-white hover:bg-ink`, text: copy.post, attrs: { type: 'submit' } });
    const drawHelp = () => {
      help.textContent = interpolate(copy.chars, { length: field.value.length, max: TUTORIAL_COMMENT_MAX });
    };
    drawHelp();
    field.addEventListener('input', () => {
      drawHelp();
      problem.textContent = '';
    });
    const node = el('form', { class: 'flex flex-col gap-2', attrs: { novalidate: true } }, [
      el('label', { class: 'font-head text-sm font-extrabold text-ink', text: copy.label, attrs: { for: 'appCommentText' } }),
      field,
      el('div', { class: 'flex items-center justify-between gap-3' }, [help, post]),
      problem,
    ]);
    node.addEventListener('submit', (event) => {
      event.preventDefault();
      const message = commentProblem(field.value, copy);
      problem.textContent = message;
      if (message) return;
      post.disabled = true;
      askApi<{ addTutorialComment: VideoComment }>(url, ADD_COMMENT, { tutorial_id: videoId, text: field.value.trim() })
        .then(({ addTutorialComment }) => {
          list.prepend(row(addTutorialComment));
          total += 1;
          field.value = '';
          drawHelp();
          drawCount();
          drawStatus();
        })
        .catch((error: unknown) => {
          console.warn('comment not posted', error);
          problem.textContent = copy.failed;
        })
        .finally(() => {
          post.disabled = false;
        });
    });
    return node;
  };

  const drawAuth = () => {
    if (!allowed) {
      auth.replaceChildren(el('p', { class: 'text-sm text-ink-soft', text: copy.closed }));
      return;
    }
    if (!isSignedIn()) {
      const button = el('button', { class: `${BUTTON} bg-ink text-cream hover:bg-primary-dark`, attrs: { type: 'button' } }, [icon('fa-right-to-bracket'), el('span', { text: copy.signIn })]);
      button.addEventListener('click', () => {
        deps
          .signIn()
          .then((ok) => {
            if (ok) deps.onAuthChange();
          })
          .catch((error: unknown) => console.warn('sign-in did not finish', error));
      });
      auth.replaceChildren(button);
      return;
    }
    const out = el('button', { class: 'font-head text-sm font-extrabold text-primary-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary', text: copy.signOut, attrs: { type: 'button' } });
    out.addEventListener('click', () => {
      clearSession();
      deps.onAuthChange();
    });
    auth.replaceChildren(
      el('p', { class: 'mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft' }, [el('span', { text: interpolate(copy.signedInAs, { name: readName() || copy.you }) }), out]),
      form(),
    );
  };

  more.addEventListener('click', () => {
    page += 1;
    fireAndForget(load(false), logs.website.duncit, 'apps', 'comments');
  });

  const show = (id: string) => {
    videoId = id;
    page = 1;
    list.replaceChildren();
    more.hidden = true;
    status.textContent = '';
    fireAndForget(load(true), logs.website.duncit, 'apps', 'comments');
  };

  drawAuth();
  return {
    show,
    setAllowed: (value) => {
      allowed = value;
      drawAuth();
    },
    refresh: () => {
      drawAuth();
      if (videoId) show(videoId);
    },
  };
}
