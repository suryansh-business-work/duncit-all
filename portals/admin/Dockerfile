# --- builder ---
FROM node:24-alpine AS builder
WORKDIR /repo

ARG VITE_GRAPHQL_URL
ENV VITE_GRAPHQL_URL=${VITE_GRAPHQL_URL}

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
COPY portals/learning/package.json ./portals/learning/
COPY portals/ecomm-portal/package.json ./portals/ecomm-portal/
COPY website/ecomm-store/package.json ./website/ecomm-store/
COPY website/status-website/package.json ./website/status-website/
COPY portals/challenge-portal/package.json ./portals/challenge-portal/
COPY portals/developers/package.json ./portals/developers/
COPY website/earnwith-website/package.json ./website/earnwith-website/
COPY packages/user-context/package.json ./packages/user-context/
COPY packages/logs/package.json ./packages/logs/
COPY packages/shell/package.json ./packages/shell/
COPY packages/geo/package.json ./packages/geo/
COPY packages/breadcrumb/package.json ./packages/breadcrumb/
COPY packages/theme/package.json ./packages/theme/
COPY packages/auth-tokens/package.json ./packages/auth-tokens/
COPY packages/availability-calendar/package.json ./packages/availability-calendar/
COPY packages/category/package.json ./packages/category/
COPY packages/challenges/package.json ./packages/challenges/
COPY packages/location/package.json ./packages/location/
COPY packages/strategic-network/package.json ./packages/strategic-network/
COPY packages/portal-pod-form/package.json ./packages/portal-pod-form/
COPY packages/pod-form/package.json ./packages/pod-form/
COPY packages/slots/package.json ./packages/slots/
COPY packages/club-form/package.json ./packages/club-form/
COPY packages/user-core/package.json ./packages/user-core/
COPY packages/utils/package.json ./packages/utils/
COPY packages/auto-pods/package.json ./packages/auto-pods/
COPY packages/ai-monitoring/package.json ./packages/ai-monitoring/
COPY packages/media-picker/package.json ./packages/media-picker/
COPY packages/tabs/package.json ./packages/tabs/
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/ui/package.json ./packages/ui/
COPY packages/pod-product-picker/package.json ./packages/pod-product-picker/
COPY packages/pod-details/package.json ./packages/pod-details/
COPY packages/pod-change-requests/package.json ./packages/pod-change-requests/
COPY packages/table/package.json ./packages/table/
COPY packages/whatsapp-groups/package.json ./packages/whatsapp-groups/
COPY packages/app-settings/package.json ./packages/app-settings/
COPY packages/datetime/package.json ./packages/datetime/
COPY packages/i18n/package.json ./packages/i18n/
COPY packages/fallback-icons/package.json ./packages/fallback-icons/
COPY packages/dialogs/package.json ./packages/dialogs/
COPY packages/forms/package.json ./packages/forms/
COPY packages/coupons/package.json ./packages/coupons/
COPY packages/captcha/package.json ./packages/captcha/
COPY packages/brand/package.json ./packages/brand/
COPY packages/communication/package.json ./packages/communication/
COPY packages/buttons-native/package.json ./packages/buttons-native/
COPY packages/buttons/package.json ./packages/buttons/
COPY packages/campaign-history/package.json ./packages/campaign-history/
COPY packages/verification/package.json ./packages/verification/
COPY packages/regex/package.json ./packages/regex/
COPY packages/entity-consoles/package.json ./packages/entity-consoles/
COPY packages/venue-food/package.json ./packages/venue-food/

RUN corepack enable && corepack prepare pnpm@11.24.0 --activate
RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY portals/admin ./portals/admin
# User Management → Users Dashboard is the Analytics console's own Users page,
# mounted from its source. Its package.json is copied above, so its dependencies are installed.
COPY portals/analytics/src ./portals/analytics/src
# A user's Chats tab is the CRM console's own section, mounted from its source.
COPY portals/crm/src ./portals/crm/src
RUN pnpm --filter admin build

# --- runner ---
FROM nginxinc/nginx-unprivileged:alpine AS runner
COPY --from=builder /repo/portals/admin/dist /usr/share/nginx/html
COPY deploy/nginx/spa.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
