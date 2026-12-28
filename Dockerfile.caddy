FROM caddy:2-alpine
LABEL app=jyotish
COPY Caddyfile /etc/caddy/Caddyfile
RUN chown -R 1000:1000 /data /config
USER 1000:1000
