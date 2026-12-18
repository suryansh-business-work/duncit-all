import { EMAIL_SPACE as S } from './tokens';

/** The short link codes on the website that open each store and count the click (Marketing > Short Links). */
export const APP_LINK_PATH = { ios: 'ios', android: 'android' } as const;

/**
 * One store badge. The PNGs are Apple's and Google's own artwork at three times
 * their shown size, served from `/email-assets` beside the icons.
 */
const badgeColumn = (image: string, alt: string, href: string, width: string, side: 'left' | 'right') => {
  const padding = side === 'left' ? `0 0 0 ${S.badgeGap}` : `0 ${S.badgeGap} 0 0`;
  return `          <mj-column width="50%" vertical-align="middle">
            <mj-image src="{{email_assets_url}}/${image}.png" alt="{{t:${alt}}}" href="{{${href}}}" width="${width}" align="${side}" padding="${padding}" />
          </mj-column>`;
};

/**
 * The app download badges that close every MJML email, under its footer.
 *
 * Added by `renderTemplateBody`, not written into the footer fragments: a
 * fragment can be edited, switched off or left unpicked, and these links go out
 * on every email whatever its template says. The `<mj-group>` keeps the two side
 * by side on a phone.
 */
export const APP_DOWNLOAD_MJML = `    <mj-section css-class="gutter" padding="0 ${S.gutter} 32px ${S.gutter}">
        <mj-group>
${badgeColumn('app-store', 'email.appDownload.ios', 'ios_app_url', S.appStoreWidth, 'right')}
${badgeColumn('google-play', 'email.appDownload.android', 'android_app_url', S.googlePlayWidth, 'left')}
        </mj-group>
    </mj-section>`;
