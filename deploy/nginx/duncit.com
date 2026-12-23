# /etc/nginx/sites-available/duncit.com
#
# SINGLE source of truth for every Duncit vhost. The deploy workflow installs
# ONLY this file into sites-available/enabled (no per-subdomain files) and then
# runs `certbot --nginx --cert-name duncit.com` which patches each server block
# below with its 443 listener + HTTP->HTTPS redirect in place. Do not add the
# Certbot-managed `listen 443 ssl` lines here — they are generated on the host.
#
# `http2 on;` sits in every block. Since nginx 1.25.1 it is a directive of
# its own rather than a `listen` flag, so the 443 listener certbot adds to
# the block speaks HTTP/2 and the apps' parallel GraphQL calls share one
# connection instead of queueing behind the browser's six-per-host HTTP/1.1
# limit. A plain port-80 block with it still answers HTTP/1.x (checked on the
# host's nginx 1.26.3), so certbot's HTTP-01 challenge and the redirect keep
# working. It is per server, so the other sites on this box are untouched.


server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name duncit.com www.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2000). The Website CMS
        # renderer (cms-site, :2043) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2043.
        proxy_pass         http://127.0.0.1:2000;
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

# --- API: server.duncit.com (GraphQL/Node on :2001) --------------------------
# CORS: echo the Origin back (not "*") so Allow-Credentials: true stays valid.
map $http_origin $cors_allow_origin {
    default  "*";
    "~.+"    $http_origin;
}
map $http_origin $cors_allow_credentials {
    default  "";
    "~.+"    "true";
}
# VPS media store (/media/ below): files open inline, except types a browser
# would run as a page on this origin (HTML, SVG, XML, JS) — those download.
# An <img src="….svg"> still renders: Content-Disposition only affects navigation.
# ?download=1 (the Uploads console's Download button) saves any of them.
map "$arg_download$uri" $vps_media_disposition {
    default                                   "inline";
    "~*\.(html?|xhtml|svgz?|xml|m?js)$"       "attachment";
    "~^1/"                                    "attachment";
}

server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name server.duncit.com;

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

    add_header Access-Control-Allow-Origin      $cors_allow_origin     always;
    add_header Access-Control-Allow-Credentials $cors_allow_credentials always;
    add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
    add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
    add_header Access-Control-Expose-Headers    "Content-Length, Content-Range, Accept-Ranges, Content-Type, Authorization, X-DUID, X-Redis-Cache" always;
    add_header Access-Control-Max-Age           "600"                  always;
    add_header Vary                             "Origin"               always;

    # CI build artifacts, served straight off disk — nginx does this far better
    # than Node, and the file is already on this host.
    #
    # ImageKit is not an option for these: it refuses any upload over 20 MiB
    # ("The file size exceeds 20971520 bytes limit"), which a release APK always
    # exceeds. The server writes them to /opt/duncit/app-builds instead.
    #
    # The headers are the point. An .ipa IS a zip, and a store that content-sniffs
    # serves it as application/zip — so the browser saves "…ipa" as a .zip and the
    # file is useless. Forcing octet-stream plus an attachment disposition makes
    # every artifact download under its own name and extension.
    location /app-builds/ {
        alias /opt/duncit/app-builds/;
        default_type application/octet-stream;
        types { }
        add_header Content-Disposition "attachment" always;
        add_header X-Content-Type-Options "nosniff" always;
        # Immutable: the stored name carries a random prefix, so a given URL is
        # always the same bytes.
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        autoindex off;
    }

    # The VPS media store: uploads over ImageKit's 20 MiB ceiling, which the
    # server writes to /opt/duncit/vps-media (bind-mounted at /app/vps-media).
    # Unlike /app-builds/ these open INLINE with their real MIME type (from
    # mime.types) so a video plays and a PDF opens where an ImageKit URL would;
    # nosniff stops a browser guessing a different type. ^~ keeps any regex
    # location from taking these paths. Stored names are random UUIDs, so a URL
    # is always the same bytes: cache it for 30 days. GET/HEAD only, no
    # directory listing, no dotfiles. ACAO "*" (public files, no credentials)
    # matches what ImageKit answers, so a canvas or fetch() reading one works.
    location ^~ /media/ {
        alias /opt/duncit/vps-media/;
        limit_except GET { deny all; }
        autoindex off;
        if ($uri ~ "/\.|/$") { return 404; }
        expires 30d;
        add_header Content-Disposition         $vps_media_disposition always;
        add_header X-Content-Type-Options      "nosniff"              always;
        add_header Access-Control-Allow-Origin "*"                    always;
    }

    # Files on their way to their store — pod media from the apps to ImageKit,
    # and a 60–150 MB APK/IPA from the android-build / ios-build workflows to the
    # directory above. The 25m server-level cap is sized for a GraphQL document
    # and would 413 every build artifact, so this one route gets its own ceiling.
    #
    # proxy_request_buffering is off so nginx streams the body straight through to
    # Node rather than spooling the whole file to its own disk first. The server
    # already spools it once (see upload.router.ts); doing it twice doubles the
    # latency and the disk churn and buys nothing.
    # Duncit Intel Media Manager uploads (Intel › Settings › Media caps them at 100 MB).
    location /intel/media/upload {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin      $cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $cors_allow_credentials always;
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

        proxy_pass         http://127.0.0.1:2001;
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
            add_header Access-Control-Allow-Origin      $cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $cors_allow_credentials always;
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

        proxy_pass         http://127.0.0.1:2001;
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
            add_header Access-Control-Allow-Origin      $cors_allow_origin     always;
            add_header Access-Control-Allow-Credentials $cors_allow_credentials always;
            add_header Access-Control-Allow-Methods     "GET, POST, OPTIONS, PUT, DELETE, PATCH, HEAD" always;
            add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With, Apollo-Require-Preflight, X-Apollo-Operation-Name, X-Apollo-Operation-Id, Apollographql-Client-Name, Apollographql-Client-Version, X-DUID, X-Consent, X-No-Redis, X-Duncit-Surface, X-Duncit-App, X-Auth, X-CSRF-Token, Accept, Accept-Language, Cache-Control, Pragma, Origin, User-Agent, Range" always;
            add_header Access-Control-Max-Age           "600"                  always;
            add_header Vary                             "Origin"               always;
            add_header Content-Length 0;
            add_header Content-Type "text/plain; charset=utf-8";
            return 204;
        }

        proxy_pass         http://127.0.0.1:2001;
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
    server_name admin.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2002;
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
    server_name mweb.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2003;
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
    server_name partners.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2004). The Website CMS
        # renderer (cms-site, :2043) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2043.
        proxy_pass         http://127.0.0.1:2004;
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
    server_name partners-app.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2005;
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
    server_name ads.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2020). The Website CMS
        # renderer (cms-site, :2043) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2043.
        proxy_pass         http://127.0.0.1:2020;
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
    server_name ads-portal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2006;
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
    server_name crm.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2007;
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
    server_name finance.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2008;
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
    server_name tech.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2009;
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
    server_name support.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2010;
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
    server_name website.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2011;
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
    server_name legal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2012;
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
    server_name ai.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2013;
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
    server_name products.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2014;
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
    server_name marketing.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2015;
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
    server_name onboarding.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2016;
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
    server_name hr.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2017;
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
    server_name employee.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2018;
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
    server_name status.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2019;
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

# --- SignOz (self-hosted observability UI on :2021) --------------------------
# Runs from its own compose stack at /opt/signoz on the host (NOT part of the
# duncit docker-compose). Larger body + longer timeouts for the query API and
# websocket headers for live tail / streaming views.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name signoz.duncit.com;
    client_max_body_size 50m;

    # OTLP HTTP ingestion (logs/traces/metrics) → collector. Lets external
    # senders ship to https://signoz.duncit.com over the existing TLS, with no
    # extra public port. The UI is served by `location /` below.
    location ~ ^/v1/(logs|traces|metrics)$ {
        # Optional ingestion-key guard. The key lives in a server-only snippet
        # (/etc/nginx/signoz-otlp-auth.conf, NOT in the repo); the wildcard means
        # nginx -t still passes if the snippet is absent (guard simply off).
        # Senders pass header `signoz-ingestion-key`. The in-cluster server uses
        # the internal collector and bypasses this path entirely.
        include /etc/nginx/signoz-otlp-auth*.conf;
        proxy_pass         http://127.0.0.1:4318;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        client_max_body_size 50m;
        proxy_read_timeout 30s;
    }

    location / {
        proxy_pass         http://127.0.0.1:2021;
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

# --- Native Web: native.duncit.com (Expo web export on :2022) -----------------
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name native.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2022;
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

# --- SonarQube (self-hosted code quality on :2023) ---------------------------
# Runs from its own compose stack at /opt/sonarqube on the host (NOT part of the
# duncit docker-compose). Large body for analysis report uploads + long timeouts.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name sonarqube.duncit.com;
    # The monorepo's analysis report is ~109 MB zipped and growing; at 100m every scan got HTTP 413
    # before publishing, so no quality gate was ever evaluated.
    client_max_body_size 300m;

    location / {
        proxy_pass         http://127.0.0.1:2023;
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

# --- Earn with Duncit: earnwith.duncit.com (Astro marketing site on :2025) ----
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name earnwith.duncit.com;
    client_max_body_size 25m;

    location / {
        # The redesigned site itself (its own container on :2025). The Website CMS
        # renderer (cms-site, :2043) is parked: its pages are copies of the old design.
        # To serve the CMS again, point this back at :2043.
        proxy_pass         http://127.0.0.1:2025;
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

# --- Challenges console: challenge.duncit.com (SPA on :2026) ------------------
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name challenge.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2026;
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

# --- Developers console: developers.duncit.com (SPA on :2027) -----------------
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name developers.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2027;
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
    server_name regional-club-admin.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2029;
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

# --- Venues console: venues.duncit.com (SPA on :2030) ---
# Every venue on Duncit. 25m body: the detail page uploads venue photos.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name venues.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2030;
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

# --- Clubs console: clubs.duncit.com (SPA on :2031) ---
# Every club on Duncit. 25m body: the detail page uploads club media.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name clubs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2031;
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

# --- Club Admins console: club-admins.duncit.com (SPA on :2032) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name club-admins.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2032;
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

# --- Hosts console: hosts.duncit.com (SPA on :2033) ---
# 25m body: the detail page uploads a host's identity documents.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name hosts.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2033;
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

# --- Pods console: pods.duncit.com (SPA on :2034) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name pods.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2034;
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

# --- Communications console: communications.duncit.com (SPA on :2035) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name communications.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2035;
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

# --- Logs console: logs.duncit.com (SPA on :2036) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name logs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2036;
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

# --- Analytics console: analytics.duncit.com (SPA on :2037) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name analytics.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2037;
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

# --- Localization console: localization.duncit.com (SPA on :2042) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name localization.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2042;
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

# --- Duncit Intel: intel.duncit.com (SPA on :2049) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name intel.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2049;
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

# --- Uploads console: uploads.duncit.com (SPA on :2050) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name uploads.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2050;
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

# --- Workflows console: workflows.duncit.com (SPA on :2051) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name workflows.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2051;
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

# --- Agents console: agents.duncit.com (SPA on :2052) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name agents.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2052;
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

# --- Engagement console: engagement.duncit.com (SPA on :2053) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name engagement.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2053;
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

# --- Learning console: learning.duncit.com (SPA on :2054) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name learning.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2054;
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

# --- Tests console: tests.duncit.com (SPA on :2048) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name tests.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2048;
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

# --- Targets console: targets.duncit.com (SPA on :2044) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name targets.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2044;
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

# --- Gig Jobs console: gig-jobs.duncit.com (SPA on :2045) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name gig-jobs.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2045;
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

# --- MCP: mcp.duncit.com (console SPA on :2046, MCP + OAuth on the API :2001) ---
# One host, two upstreams. The connectors and their OAuth server live in the API
# server (server/src/microservices/mcp/http/mcp.router.ts); the regex below is
# that file's MCP_PATH, so change the two together. The router sends its own
# CORS headers, so none are added or hidden here. Everything else — the console
# and its /connect consent page — is the SPA.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name mcp.duncit.com;
    client_max_body_size 25m;

    location ~ ^/(?:(?:[a-z0-9-]+/)?mcp|authorize|token|register|revoke|\.well-known/oauth-authorization-server|\.well-known/oauth-protected-resource(?:/(?:[a-z0-9-]+/)?mcp)?)/?$ {
        proxy_pass         http://127.0.0.1:2001;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";

        # A tool call is a GraphQL operation that may answer as an SSE stream:
        # pass it through as it is written, and allow a long tool the same 300s
        # as the API block (the Node process is pinned to it, see index.ts).
        proxy_buffering       off;
        proxy_connect_timeout 60s;
        proxy_send_timeout    300s;
        proxy_read_timeout    300s;
        send_timeout          300s;
    }

    location / {
        proxy_pass         http://127.0.0.1:2046;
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

# --- Loyalty console: loyalty.duncit.com (SPA on :2047) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name loyalty.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2047;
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

# --- E-commerce console: ecomm-portal.duncit.com (SPA on :2038) ---
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name ecomm-portal.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2038;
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

# --- Pet store: ecomm.duncit.com (Node HTML server on :2039) ---
# Node rather than nginx inside the image: every product, category and
# collection page gets its own title, social card and JSON-LD written into the
# head before the HTML leaves, which is what search engines and link previews read.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name ecomm.duncit.com;
    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:2039;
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

# --- Duncit Lite: lite.duncit.com (Node API + HTML server on :2040) ---
# One process serves the web app, its same-origin /graphql, /upload and the
# calendar feeds. Node rather than nginx inside the image: every event, calendar
# and city page gets its own title, social card and JSON-LD written into the
# head before the HTML leaves — what a shared link's preview reads.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name lite.duncit.com;
    client_max_body_size 12m;

    location / {
        proxy_pass         http://127.0.0.1:2040;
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

# --- Duncit Lite console: lite-portal.duncit.com (same process, :2040) ---
# The Host header is what picks the console shell over the web app.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name lite-portal.duncit.com;
    client_max_body_size 12m;

    location / {
        proxy_pass         http://127.0.0.1:2040;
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

# --- OpenWA gateway: open-wa-server.duncit.com (NestJS + WhatsApp on :2024) ---
# The CRM "WhatsApp Lead Generator" gateway (portals/crm/open-wa-server). Serves
# the bundled dashboard + REST API + live QR/session WebSocket. Larger body for
# media; long read timeout so the QR/session stream stays open.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name open-wa-server.duncit.com;
    client_max_body_size 50m;

    location / {
        proxy_pass         http://127.0.0.1:2024;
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

# --- Redis UI: redis.duncit.com (Redis Commander on :2028) --------------------
# Window into the server's GraphQL response cache (duncit-redis / duncit-redis-ui
# in the duncit compose stack). ALWAYS behind basic auth: the cache holds real
# API responses, so this must never be publicly readable. The htpasswd file is
# created once on the VPS (see README "Redis") and survives deploys.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name redis.duncit.com;
    client_max_body_size 5m;

    location / {
        auth_basic           "Duncit Redis";
        auth_basic_user_file /etc/nginx/.htpasswd-redis;

        proxy_pass         http://127.0.0.1:2028;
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

# --- Retired hostname: track.duncit.com ---------------------------------------
# Its service is gone (deploy.yml deletes the old per-host file), but the DNS
# record still points here. With no block, HTTPS fell through to another site's
# default server ("Infinity MQTT broker"), so it keeps a certificate and
# redirects to the main site.
server {
    listen 80;
    listen [::]:80;
    http2 on;
    server_name track.duncit.com;
    return 301 https://duncit.com$request_uri;
}
