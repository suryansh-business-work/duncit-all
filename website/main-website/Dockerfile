# --- builder ---
FROM node:24-alpine AS builder
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY server/package.json ./server/
COPY app/mweb/package.json ./app/mweb/
COPY portals/admin/package.json ./portals/admin/
COPY website/main-website/package.json ./website/main-website/
COPY portals/partners-app/package.json ./portals/partners-app/
COPY website/partners-website/package.json ./website/partners-website/
COPY portals/ads-portal/package.json ./portals/ads-portal/
COPY website/ads-website/package.json ./website/ads-website/
COPY portals/crm/package.json ./portals/crm/
COPY portals/finance/package.json ./portals/finance/
COPY portals/tech/package.json ./portals/tech/
COPY portals/support/package.json ./portals/support/
COPY portals/website-app/package.json ./portals/website-app/
COPY portals/legal/package.json ./portals/legal/
COPY portals/ai/package.json ./portals/ai/
COPY portals/products/package.json ./portals/products/
COPY portals/marketing/package.json ./portals/marketing/
COPY portals/onboarding/package.json ./portals/onboarding/
COPY portals/hr/package.json ./portals/hr/
COPY portals/employee/package.json ./portals/employee/
COPY portals/regional-club-admin/package.json ./portals/regional-club-admin/
COPY portals/venues/package.json ./portals/venues/
COPY portals/clubs/package.json ./portals/clubs/
COPY portals/club-admins/package.json ./portals/club-admins/
COPY portals/hosts/package.json ./portals/hosts/
COPY portals/pods/package.json ./portals/pods/
COPY portals/communications/package.json ./portals/communications/
COPY portals/logs/package.json ./portals/logs/
COPY portals/analytics/package.json ./portals/analytics/
COPY portals/localization/package.json ./portals/localization/
COPY portals/targets/package.json ./portals/targets/
COPY portals/mcp/package.json ./portals/mcp/
COPY portals/loyalty/package.json ./portals/loyalty/
COPY portals/tests/package.json ./portals/tests/
COPY portals/intel/package.json ./portals/intel/
COPY portals/uploads/package.json ./portals/uploads/
COPY portals/workflows/package.json ./portals/workflows/
COPY portals/agents/package.json ./portals/agents/
COPY portals/engagement/package.json ./portals/engagement/
COPY portals/ecomm-portal/package.json ./portals/ecomm-portal/
COPY website/ecomm-store/package.json ./website/ecomm-store/
COPY website/status-website/package.json ./website/status-website/
COPY portals/challenge-portal/package.json ./portals/challenge-portal/
COPY portals/developers/package.json ./portals/developers/
COPY website/earnwith-website/package.json ./website/earnwith-website/

COPY packages/logs/package.json ./packages/logs/
COPY packages/user-core/package.json ./packages/user-core/
COPY packages/utils/package.json ./packages/utils/
COPY packages/ai-monitoring/package.json ./packages/ai-monitoring/
COPY packages/media-picker/package.json ./packages/media-picker/
COPY packages/tabs/package.json ./packages/tabs/
COPY packages/ui/package.json ./packages/ui/
# @duncit/media-picker now localises its own copy, so its dependency closure
# (app-settings -> datetime + user-context) must exist before pnpm installs.
COPY packages/app-settings/package.json ./packages/app-settings/
COPY packages/datetime/package.json ./packages/datetime/
COPY packages/user-context/package.json ./packages/user-context/
COPY packages/table/package.json ./packages/table/
COPY packages/whatsapp-groups/package.json ./packages/whatsapp-groups/
COPY packages/i18n/package.json ./packages/i18n/
COPY packages/captcha/package.json ./packages/captcha/
COPY packages/brand/package.json ./packages/brand/
COPY packages/regex/package.json ./packages/regex/
COPY packages/communication/package.json ./packages/communication/
COPY packages/buttons-native/package.json ./packages/buttons-native/
COPY packages/buttons/package.json ./packages/buttons/
COPY packages/verification/package.json ./packages/verification/

RUN corepack enable && corepack prepare pnpm@11.24.0 --activate
RUN pnpm install --frozen-lockfile

# Cross-site/API URLs are baked into the Astro bundle at build time. Empty
# defaults keep the in-code production fallbacks; the staging pipeline passes
# staging.*.duncit.com values here.
ARG PUBLIC_GRAPHQL_URL=
ARG PUBLIC_SERVER_URL=
ARG PUBLIC_SITE_URL=
ARG PUBLIC_MWEB_URL=
ARG PUBLIC_PARTNERS_SITE_URL=
ARG PUBLIC_ADS_SITE_URL=
ARG PUBLIC_EARNWITH_URL=
ENV PUBLIC_GRAPHQL_URL=$PUBLIC_GRAPHQL_URL \
    PUBLIC_SERVER_URL=$PUBLIC_SERVER_URL \
    PUBLIC_SITE_URL=$PUBLIC_SITE_URL \
    PUBLIC_MWEB_URL=$PUBLIC_MWEB_URL \
    PUBLIC_PARTNERS_SITE_URL=$PUBLIC_PARTNERS_SITE_URL \
    PUBLIC_ADS_SITE_URL=$PUBLIC_ADS_SITE_URL \
    PUBLIC_EARNWITH_URL=$PUBLIC_EARNWITH_URL

COPY website/main-website ./website/main-website
COPY packages/logs ./packages/logs
# @duncit/utils source — the layout imports the short-link capture from it.
COPY packages/user-core ./packages/user-core
COPY packages/utils ./packages/utils
# The i18n SOURCE, not just its package.json: the site imports @duncit/i18n from
# an .astro page now, so Vite has to resolve the module during the build.
COPY packages/i18n ./packages/i18n
# @duncit/brand — the header/footer logo components. SOURCE, not just the
# manifest: Astro resolves the .astro files during the build.
COPY packages/brand ./packages/brand
# @duncit/regex — the shared form patterns @duncit/brand's widgets validate with.
COPY packages/regex ./packages/regex
# @duncit/captcha — the human check on contact / grievance / FAQ, plus the
# newsletter form inside @duncit/brand. SOURCE: Astro resolves the .astro.
COPY packages/captcha ./packages/captcha
RUN pnpm --filter duncit.com build

# --- runner ---
# Node, not nginx: duncit.com/<code> short links have to be answered with a
# real redirect BEFORE any HTML is written, which is the only way a link-preview
# crawler ever reaches the destination's card (server/main.ts). The blog post
# page also gets its per-request meta block here. dist-server/main.mjs is a
# self-contained bundle — no node_modules in the image — and static assets keep
# spa.conf's exact cache behaviour, reimplemented in server/static-files.ts.
FROM node:24-alpine AS runner
WORKDIR /app
# Re-declared so the runner resolves against the same environment the pages
# were built for; a staging image then points at staging.
ARG PUBLIC_GRAPHQL_URL=
ARG PUBLIC_SERVER_URL=
ARG PUBLIC_SITE_URL=
ENV GRAPHQL_URL=${PUBLIC_GRAPHQL_URL}
ENV SERVER_URL=${PUBLIC_SERVER_URL}
ENV SITE_URL=${PUBLIC_SITE_URL}
ENV NODE_ENV=production
# Non-root (S6471) — which also means no port 80; compose maps the host port
# onto 8080 instead.
ENV PORT=8080
COPY --from=builder /repo/website/main-website/dist ./dist
COPY --from=builder /repo/website/main-website/dist-server ./dist-server
USER node
EXPOSE 8080
CMD ["node", "dist-server/main.mjs"]
