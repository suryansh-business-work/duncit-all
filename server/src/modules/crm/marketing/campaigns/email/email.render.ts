import { PodModel } from '@modules/pods/pod/pod.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { applyVars, detectVariables, renderTemplateBody } from '@modules/content/emailTemplate/emailTemplate.service';
import { emailPreviewVars } from '@services/email/email.service';
import { REF_CAMPAIGN } from '@modules/content/mailPreference/preferenceChange';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { appDateTime } from '@utils/app-time';
import { CLUB_VISIBLE_FILTER, POD_VISIBLE_FILTER } from '@utils/hidden';
import { joinUrl } from '@utils/url';

function stripText(value?: string | null, max = 220) {
  const text = String(value || '').replaceAll(/<[^<>]+>/g, ' ').replaceAll(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function mwebUrl(pathname: string) {
  const base =
    (await getRuntimeEnvValue('MWEB_BASE_URL')) ||
    (await getRuntimeEnvValue('PUBLIC_APP_URL')) ||
    (await getRuntimeEnvValue('PUBLIC_SITE_URL')) ||
    '';
  return base ? joinUrl(base, pathname) : pathname;
}

interface CardMedia {
  type: string;
  url: string;
}

interface PodRow {
  _id: unknown;
  pod_id: string;
  club_id?: unknown;
  pod_title: string;
  pod_description?: string | null;
  pod_date_time?: Date | null;
  pod_images_and_videos?: CardMedia[] | null;
}

interface ClubRow {
  _id: unknown;
  club_id: string;
  club_name: string;
  club_description?: string | null;
  club_feature_images_and_videos?: CardMedia[] | null;
}

const firstImage = (media: CardMedia[] | null | undefined): string | null => media?.find((one) => one.type === 'IMAGE')?.url ?? null;

async function podCards() {
  const pods = await PodModel.find({ is_active: true, ...POD_VISIBLE_FILTER })
    .sort({ pod_date_time: -1 })
    .limit(100)
    .lean<PodRow[]>()
    .exec();
  const clubIds = [...new Set(pods.map((pod) => String(pod.club_id)).filter(Boolean))];
  const clubs = await ClubModel.find({ _id: { $in: clubIds } }).select('club_id').lean<ClubRow[]>().exec();
  const clubSlugById = new Map<string, string>(clubs.map((club) => [String(club._id), club.club_id]));
  return Promise.all(
    pods.map(async (pod) => {
      const clubSlug = clubSlugById.get(String(pod.club_id)) || '';
      return {
        id: String(pod._id),
        type: 'POD' as const,
        title: pod.pod_title,
        description: stripText(pod.pod_description),
        image_url: firstImage(pod.pod_images_and_videos),
        cta_url: clubSlug ? await mwebUrl(`/club/${clubSlug}/pod/${pod.pod_id}`) : null,
        meta: appDateTime(pod.pod_date_time) || null,
      };
    })
  );
}

async function clubCards() {
  const clubs = await ClubModel.find({ is_active: true, ...CLUB_VISIBLE_FILTER })
    .sort({ club_name: 1 })
    .limit(100)
    .lean<ClubRow[]>()
    .exec();
  return Promise.all(
    clubs.map(async (club) => ({
      id: String(club._id),
      type: 'CLUB' as const,
      title: club.club_name,
      description: stripText(club.club_description),
      image_url: firstImage(club.club_feature_images_and_videos),
      cta_url: await mwebUrl(`/club/${club.club_id}`),
      meta: club.club_id,
    }))
  );
}

export const previewCards = (type: 'POD' | 'CLUB') => (type === 'POD' ? podCards() : clubCards());

export async function findPreviewCard(type?: 'POD' | 'CLUB' | null, refId?: string | null) {
  if (!type || !refId) return null;
  const cards = await previewCards(type);
  return cards.find((card) => card.id === refId) ?? null;
}

function cardMjml(card: Awaited<ReturnType<typeof findPreviewCard>>) {
  if (!card) return '';
  const image = card.image_url
    ? `<mj-image src="${escapeXml(card.image_url)}" alt="${escapeXml(card.title)}" border-radius="12px" />`
    : '';
  const button = card.cta_url
    ? `<mj-button href="${escapeXml(card.cta_url)}" background-color="#ff5757" border-radius="8px">View details</mj-button>`
    : '';
  return `
    <mj-section background-color="#ffffff" border-radius="14px" padding="18px">
      <mj-column>
        ${image}
        <mj-text font-size="22px" line-height="30px" font-weight="700" color="#111827">${escapeXml(card.title)}</mj-text>
        <mj-text font-size="15px" line-height="23px" color="#4b5563">${escapeXml(card.description)}</mj-text>
        ${button}
      </mj-column>
    </mj-section>
  `;
}

export async function campaignVars(card: Awaited<ReturnType<typeof findPreviewCard>>) {
  const branding = await settingsService.getBranding().catch(() => null);
  return {
    app_name: branding?.app_name || 'Duncit',
    content_card: cardMjml(card),
    content_title: card?.title || '',
    content_description: card?.description || '',
    content_url: card?.cta_url || '',
    content_image: card?.image_url || '',
  };
}

/**
 * The variables a campaign author can rely on, with what each one means.
 * `content_*` are deliberately not advertised: they only ever held dynamic
 * card content, and the card picker was removed — they now always render
 * empty, so offering them would be a lie. They are still SUBSTITUTED (see
 * campaignVars) so older campaigns re-render as they always did.
 */
export const CAMPAIGN_VARIABLES: { name: keyof Awaited<ReturnType<typeof campaignVars>>; description: string }[] = [
  { name: 'app_name', description: 'Your app name, as set in Branding.' },
];

export async function renderCampaign(input: {
  subject: string;
  mjml: string;
  card_type?: 'POD' | 'CLUB' | null;
  card_ref_id?: string | null;
  /** Set when this is the send itself, so the unsubscribe link says which campaign it was in. */
  campaign_id?: string;
}) {
  const card = await findPreviewCard(input.card_type, input.card_ref_id);
  // The fragment's own variables first — the logo, the support address, the
  // year, the unsubscribe link and the translated footer copy. `sendEmail`
  // supplies these on every templated send; a campaign does not go through it,
  // so without them the marketing footer renders its own `{{ }}` placeholders
  // as text. `emailPreviewVars` is that exact set, already assembled.
  const ref = input.campaign_id ? `${REF_CAMPAIGN}:${input.campaign_id}` : undefined;
  const vars = { ...(await emailPreviewVars({ ref })), ...(await campaignVars(card)) };
  // Wrapped in the MARKETING fragment — the one that carries the unsubscribe
  // line. Campaigns rendered bare, which is the one category where a missing
  // footer is a compliance problem rather than a cosmetic one.
  const rendered = await renderTemplateBody({ mjml: input.mjml, fragment_key: 'marketing', vars });
  return {
    subject: applyVars(input.subject, vars),
    html: rendered.html,
    errors: rendered.errors,
    detected_variables: detectVariables(input.mjml),
    card,
  };
}
