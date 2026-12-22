# /etc/nginx/sites-available/staging.duncit.com
#
# Staging twin of deploy/nginx/duncit.com — one server block per
# staging.<sub>.duncit.com vhost, proxying to the duncit-staging compose stack
# (host ports = production + 100, loopback-only). Installed by the deploy
# workflow on pushes to the `staging` branch; `certbot --nginx --cert-name
# staging.duncit.com` patches in the 443 listeners on the host. Do not add the
# Certbot-managed `listen 443 ssl` lines here — they are generated on the host.
#
# Every block carries `http2 on;` — see deploy/nginx/duncit.com for why.
#
# signoz/sonarqube have no staging replica, so they have no block here.

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2100). The Website CMS
        # renderer (cms-site, :2143) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2143.
        proxy_pass         http://127.0.0.1:2100;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- API: staging.server.duncit.com (GraphQL/Node on :2101) -------------------
# CORS: echo the Origin back (not "*") so Allow-Credentials: true stays valid.
# Map output variables are namespaced *_staging_* so they can't collide with the
# production vhost's maps (both files live in the same nginx http context).
map $http_origin $staging_cors_allow_origin {
    default  "*";
    "~.+"    $http_origin;
}
map $http_origin $staging_cors_allow_credentials {
    default  "";
    "~.+"    "true";
}
# VPS media store (/media/ below): inline, except HTML/SVG/XML/JS which download.
# Mirrors the production vhost's $vps_media_disposition.
map "$arg_download$uri" $staging_vps_media_disposition {
    default                                   "inline";
    "~*\.(html?|xhtml|svgz?|xml|m?js)$"       "attachment";
    "~^1/"                                    "attachment";
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.server.duncit.com;

    client_max_body_size 25m;

    # GraphQL answers are JSON and shrink 3-10x under gzip (a home feed is
    # hundreds of KB). Only spa.conf turned gzip on, so every API response —
    # Redis cache hits included — left raw. text/event-stream is deliberately
    # NOT listed: compressing the notifications stream would buffer its events.
    gzip            on;
    gzip_vary       on;
    gzip_proxied    any;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types      application/json application/graphql-response+json text/plain;

    add_header Access-Control-Allow-Origin      $staging_cors_allow_origin     always;
    add_header Access-Control-Allow-Credentials $staging_cors_allow_credentials always;
    add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
    add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
    add_header Access-Control-Expose-Headers    "Content-Length, Content-Range, Accept-Ranges, Content-Type, Authorization, X-DUID, X-Redis-Cache" always;
    add_header Access-Control-Max-Age           "600"                  always;
    add_header Vary                             "Origin"               always;

    # CI build artifacts, served straight off disk. ImageKit refuses anything
    # over 20 MiB, which a release APK always exceeds, so they live here.
    # octet-stream + attachment because an .ipa IS a zip and a sniffing store
    # serves it as one, which saves it to disk under the wrong extension.
    # Mirrors the production vhost.
    location /app-builds/ {
        alias /opt/duncit-staging/app-builds/;
        default_type application/octet-stream;
        types { }
        add_header Content-Disposition "attachment" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        autoindex off;
    }

    # The VPS media store (uploads over ImageKit's 20 MiB ceiling), served
    # inline with real MIME types, nosniff, 30-day cache, GET/HEAD only, no
    # listing, no dotfiles. Mirrors the production vhost.
    location ^~ /media/ {
        alias /opt/duncit-staging/vps-media/;
        limit_except GET { deny all; }
        autoindex off;
        if ($uri ~ "/\.|/$") { return 404; }
        expires 30d;
        add_header Content-Disposition         $staging_vps_media_disposition always;
        add_header X-Content-Type-Options      "nosniff"                      always;
        add_header Access-Control-Allow-Origin "*"                            always;
    }

    # Files on their way to their store — pod media from the apps to ImageKit,
    # and a 60–150 MB APK/IPA from the android-build / ios-build workflows to the
    # directory above. The 25m server-level cap is sized for a GraphQL document
    # and would 413 every build artifact, so this one route gets its own
    # ceiling. Mirrors the production vhost.
    # Duncit Intel Media Manager uploads (Intel › Settings › Media caps them at 100 MB).
    location /intel/media/upload {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin      $staging_cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $staging_cors_allow_credentials always;
            add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
            add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
            add_header Access-Control-Max-Age           "600"                  always;
            add_header Vary                             "Origin"               always;
            add_header Content-Length 0;
            add_header Content-Type "text/plain; charset=utf-8";
            return 204;
        }

        client_max_body_size    110m;
        proxy_request_buffering off;

        proxy_pass         http://127.0.0.1:2101;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;

        proxy_hide_header Access-Control-Allow-Origin;
        proxy_hide_header Access-Control-Allow-Credentials;
        proxy_hide_header Access-Control-Allow-Methods;
        proxy_hide_header Access-Control-Allow-Headers;
        proxy_hide_header Access-Control-Expose-Headers;
        proxy_hide_header Access-Control-Max-Age;

        # A 100 MB file over a slow office link takes minutes; the server stores it in GridFS.
        proxy_connect_timeout 60s;
        proxy_send_timeout    900s;
        proxy_read_timeout    900s;
        send_timeout          900s;
    }

    location /upload {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin      $staging_cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $staging_cors_allow_credentials always;
            add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
            add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
            add_header Access-Control-Max-Age           "600"                  always;
            add_header Vary                             "Origin"               always;
            add_header Content-Length 0;
            add_header Content-Type "text/plain; charset=utf-8";
            return 204;
        }

        client_max_body_size    300m;
        proxy_request_buffering off;

        proxy_pass         http://127.0.0.1:2101;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;

        proxy_hide_header Access-Control-Allow-Origin;
        proxy_hide_header Access-Control-Allow-Credentials;
        proxy_hide_header Access-Control-Allow-Methods;
        proxy_hide_header Access-Control-Allow-Headers;
        proxy_hide_header Access-Control-Expose-Headers;
        proxy_hide_header Access-Control-Max-Age;

        # One request covers both legs: the client's upload to us AND our upload
        # to ImageKit. For 150 MB over a CI runner's link that is minutes.
        proxy_connect_timeout 60s;
        proxy_send_timeout    900s;
        proxy_read_timeout    900s;
        send_timeout          900s;
    }

    location / {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin      $staging_cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $staging_cors_allow_credentials always;
            add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
            add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
            add_header Access-Control-Max-Age           "600"                  always;
            add_header Vary                             "Origin"               always;
            add_header Content-Length 0;
            add_header Content-Type "text/plain; charset=utf-8";
            return 204;
        }

        proxy_pass         http://127.0.0.1:2101;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";

        proxy_hide_header Access-Control-Allow-Origin;
        proxy_hide_header Access-Control-Allow-Credentials;
        proxy_hide_header Access-Control-Allow-Methods;
        proxy_hide_header Access-Control-Allow-Headers;
        proxy_hide_header Access-Control-Expose-Headers;
        proxy_hide_header Access-Control-Max-Age;

        # Timeouts sized for the API, not for a static site. A checkout mutation
        # can legitimately run for minutes (invoice PDF, ShipRocket, coin
        # settlement); cutting it off mid-flight leaves money captured at the
        # gateway with no booking behind it. send_timeout covers the client leg
        # that proxy_send_timeout does not. The Node process is pinned to match
        # these — see httpServer.requestTimeout in server/src/index.ts.
        proxy_connect_timeout 60s;
        proxy_send_timeout    300s;
        proxy_read_timeout    300s;
        send_timeout          300s;

        proxy_buffering         on;
        proxy_buffer_size       16k;
        proxy_buffers           16 16k;
        proxy_busy_buffers_size 64k;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.admin.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2102;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.mweb.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2103;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.partners.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2104). The Website CMS
        # renderer (cms-site, :2143) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2143.
        proxy_pass         http://127.0.0.1:2104;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.partners-app.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2105;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.ads.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2120). The Website CMS
        # renderer (cms-site, :2143) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2143.
        proxy_pass         http://127.0.0.1:2120;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.ads-portal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2106;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.crm.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2107;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.finance.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2108;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.tech.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2109;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.support.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2110;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.website.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2111;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.legal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2112;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.ai.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2113;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.products.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2114;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.marketing.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2115;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.onboarding.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2116;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.hr.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2117;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.employee.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2118;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.status.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2119;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.native.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2122;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.earnwith.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2125). The Website CMS
        # renderer (cms-site, :2143) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2143.
        proxy_pass         http://127.0.0.1:2125;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.challenge.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2126;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.developers.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2127;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.regional-club-admin.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2129;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Staging venues console: staging.venues.duncit.com (SPA on :2130) ---
# Production port + 100, as every staging service is.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.venues.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2130;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Staging clubs console: staging.clubs.duncit.com (SPA on :2131) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.clubs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2131;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Staging club-admins console: staging.club-admins.duncit.com (SPA on :2132) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.club-admins.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2132;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Staging hosts console: staging.hosts.duncit.com (SPA on :2133) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.hosts.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2133;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Pods console: staging.pods.duncit.com (SPA on :2134) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.pods.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2134;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Communications console: staging.communications.duncit.com (SPA on :2135) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.communications.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2135;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Logs console: staging.logs.duncit.com (SPA on :2136) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.logs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2136;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Analytics console: staging.analytics.duncit.com (SPA on :2137) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.analytics.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2137;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Localization console: staging.localization.duncit.com (SPA on :2142) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.localization.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2142;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Duncit Intel: staging.intel.duncit.com (SPA on :2149) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.intel.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2149;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Uploads console: staging.uploads.duncit.com (SPA on :2150) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.uploads.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2150;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Workflows console: staging.workflows.duncit.com (SPA on :2151) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.workflows.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2151;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Agents console: staging.agents.duncit.com (SPA on :2152) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.agents.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2152;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Engagement console: staging.engagement.duncit.com (SPA on :2153) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.engagement.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2153;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Learning console: staging.learning.duncit.com (SPA on :2154) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.learning.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2154;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Tests console: staging.tests.duncit.com (SPA on :2148) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.tests.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2148;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Targets console: staging.targets.duncit.com (SPA on :2144) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.targets.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2144;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Gig Jobs console: staging.gig-jobs.duncit.com (SPA on :2145) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.gig-jobs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2145;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- MCP: staging.mcp.duncit.com (console SPA on :2146, MCP + OAuth on the API :2101) ---
# Same split as mcp.duncit.com in deploy/nginx/duncit.com — the regex is
# MCP_PATH from server/src/microservices/mcp/http/mcp.router.ts.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.mcp.duncit.com;
    client_max_body_size 25m;

    location ~ ^/(?:(?:[a-z0-9-]+/)?mcp|authorize|token|register|revoke|\.well-known/oauth-authorization-server|\.well-known/oauth-protected-resource(?:/(?:[a-z0-9-]+/)?mcp)?)/?$ {
        proxy_pass         http://127.0.0.1:2101;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";

        proxy_buffering       off;
        proxy_connect_timeout 60s;
        proxy_send_timeout    300s;
        proxy_read_timeout    300s;
        send_timeout          300s;
    }

    location / {
        proxy_pass         http://127.0.0.1:2146;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Loyalty console: staging.loyalty.duncit.com (SPA on :2147) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.loyalty.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2147;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- E-commerce console: staging.ecomm-portal.duncit.com (SPA on :2138) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.ecomm-portal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2138;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Pet store: staging.ecomm.duncit.com (Node HTML server on :2139) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.ecomm.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2139;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Duncit Lite: staging.lite.duncit.com (Node API + HTML server on :2140) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.lite.duncit.com;
    client_max_body_size 12m;

    location / {
        proxy_pass         http://127.0.0.1:2140;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Duncit Lite console: staging.lite-portal.duncit.com (same process, :2140) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.lite-portal.duncit.com;
    client_max_body_size 12m;

    location / {
        proxy_pass         http://127.0.0.1:2140;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- OpenWA gateway: staging.open-wa-server.duncit.com (NestJS on :2124) ------
# Staging twin of the CRM WhatsApp gateway. Larger body for media; long read
# timeout so the QR/session stream stays open.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.open-wa-server.duncit.com;
    client_max_body_size 50m;

    location / {
        proxy_pass         http://127.0.0.1:2124;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_connect_timeout 30s;
        proxy_send_timeout    300s;
        proxy_read_timeout    300s;
    }
}

# --- Redis UI: staging.redis.duncit.com (Redis Commander on :2128) ------------
# Staging twin of redis.duncit.com. Same basic-auth file as production — one
# credential pair guards both cache windows (see README "Redis").
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.redis.duncit.com;
    client_max_body_size 5m;

    location / {
        auth_basic           "Duncit Redis (staging)";
        auth_basic_user_file /etc/nginx/.htpasswd-redis;

        proxy_pass         http://127.0.0.1:2128;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 90s;
    }
}

# --- Stray staging hostnames --------------------------------------------------
# DNS records exist for these but nothing serves them on staging: SonarQube and
# SigNoz run once, in production, and the staging site lives on the bare
# staging.duncit.com. With no block, HTTPS fell through to another site's
# default server ("Infinity MQTT broker"), so each keeps a certificate and
# redirects to the host that does serve it.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.www.duncit.com;
    return 301 https://staging.duncit.com$request_uri;
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.sonarqube.duncit.com;
    return 301 https://sonarqube.duncit.com$request_uri;
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name staging.signoz.duncit.com;
    return 301 https://signoz.duncit.com$request_uri;
}
