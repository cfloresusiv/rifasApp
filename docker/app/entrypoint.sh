#!/usr/bin/env bash
set -euo pipefail

mkdir -p /etc/nginx/certs /var/www/frontend/dist

if [[ -f /certs/fullchain.pem && -f /certs/privkey.pem ]]; then
  cp -f /certs/fullchain.pem /etc/nginx/certs/fullchain.pem
  cp -f /certs/privkey.pem /etc/nginx/certs/privkey.pem
else
  if [[ ! -f /etc/nginx/certs/fullchain.pem || ! -f /etc/nginx/certs/privkey.pem ]]; then
    openssl req -x509 -nodes -days 3650 \
      -newkey rsa:2048 \
      -subj "/C=CL/ST=RM/L=Santiago/O=Rifas/CN=localhost" \
      -keyout /etc/nginx/certs/privkey.pem \
      -out /etc/nginx/certs/fullchain.pem
  fi
fi

if [[ ! -f /var/www/frontend/dist/index.html ]]; then
  cat > /var/www/frontend/dist/index.html << 'HTML'
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rifas - Inicializando</title>
    <style>
      :root { color-scheme: light; }
      body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; margin: 0; background: #0b1220; color: #e9f0ff; }
      main { max-width: 980px; margin: 0 auto; padding: 56px 20px; }
      h1 { font-size: 28px; margin: 0 0 14px; letter-spacing: -0.02em; }
      p { margin: 0 0 10px; line-height: 1.55; color: rgba(233,240,255,.82); }
      code { background: rgba(255,255,255,.08); padding: 2px 6px; border-radius: 6px; }
      .card { margin-top: 18px; padding: 16px 18px; border: 1px solid rgba(255,255,255,.12); border-radius: 14px; background: rgba(255,255,255,.04); }
    </style>
  </head>
  <body>
    <main>
      <h1>Contenedor listo (Nginx + PHP-FPM)</h1>
      <p>Falta inicializar el proyecto <code>backend/</code> (Laravel) y <code>frontend/</code> (React).</p>
      <div class="card">
        <p>Próximo paso: crear Laravel y React dentro del repositorio y levantar migraciones.</p>
      </div>
    </main>
  </body>
</html>
HTML
fi

exec "$@"
