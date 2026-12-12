# Shared proxy settings for mail.duncit.com (installed as /etc/nginx/mailflare-proxy.inc).
proxy_pass         http://127.0.0.1:2061;
proxy_http_version 1.1;
proxy_set_header   Host              $host;
proxy_set_header   X-Real-IP         $remote_addr;
proxy_set_header   X-Forwarded-For   $remote_addr;
proxy_set_header   X-Forwarded-Proto $scheme;
proxy_set_header   Upgrade           $http_upgrade;
proxy_set_header   Connection        "upgrade";
# Private mail, API and MCP answers are never cached here.
proxy_no_cache     1;
proxy_cache_bypass 1;
