# Canjea USIV y despliegue en Cloudflare

## Qué es

Un módulo dentro de rifasApp para entregar **N cosas por persona sin que se repitan**: un helado por niño en la
fiesta del curso, una colación por alumno, un regalo por invitado. Vive en `/vales` y no depende del login ni del
backend Laravel de las rifas: corre entero en Cloudflare Pages (pantallas + funciones) con una base D1.

| Pantalla | Ruta | Quién |
|---|---|---|
| Inicio y mis eventos | `/vales` | organizador |
| **Canje con el QR del evento** | `/c/:codigo` | familia (escanea el afiche) |
| Afiche con QR para el mesón | `/vales/e/:id/afiche` | organizador |
| Crear evento (4 pasos) | `/vales/nuevo` | organizador |
| Panel en vivo | `/vales/e/:id#k=LLAVE_ADMIN` | organizador |
| Imprimir vales (8 por hoja) | `/vales/e/:id/imprimir` | organizador |
| Mesón: escanear / código / nombre | `/vales/e/:id/meson#k=LLAVE_MESON` | quien entrega |
| Vale del niño | `/v/:token` | familia |

## Administración (usuario y contraseña)

- Solo quien tiene cuenta crea eventos. Entra en `/vales/ingresar`.
- Roles: **administrador** (invita organizadores, los desactiva, maneja el catálogo de alimentos y tipos de evento,
  ve todos los eventos) y **organizador** (crea y maneja sus propios eventos).
- Las cuentas se crean solo con una invitación de un solo uso que vence en 7 días (`/vales/activar#c=…`). El
  administrador la genera en Ajustes y la manda por WhatsApp; la persona elige su usuario y contraseña.
- Contraseñas con PBKDF2-SHA256 (100.000 vueltas, sal propia). Sesión en cookie HttpOnly, Secure, SameSite=Strict,
  solo para `/api/vales`, 30 días. Tras 8 intentos fallidos el usuario queda bloqueado 15 minutos.
- **Primer administrador**: se crea con una invitación de rol `owner` insertada directo en D1 (en la tabla
  `vale_invites` va el SHA-256 del código, nunca el código).
- Cada evento tiene su tope de **niños por teléfono** (1 a 10, por defecto 4), configurable al crearlo y en el panel.
- **Compartir por WhatsApp**: el panel y el afiche abren WhatsApp con el mensaje y el link del evento listos para el
  grupo del curso o cada papá. El envío automático necesitaría la API de WhatsApp Business (pagada).

## Cómo se usa en la fiesta

1. El organizador crea el evento (qué se entrega, cuántos por niño, lista del curso) e imprime el afiche.
2. Cada papá escanea el QR del afiche con la cámara, toca el nombre de su hijo y confirma (2 toques).
3. Aparece una pantalla verde animada con el nombre, el producto y un reloj con segundos: se la muestra a quien
   entrega. Si el nombre ya se usó, sale roja.
4. El panel muestra en vivo cuántos quedan. Quien no tenga celular se atiende en el mesón por nombre.

Los vales individuales por niño (link y vale impreso) siguen disponibles como opción secundaria.

## Controles para que nadie se pase de listo

- **QR del evento**: cada nombre se canjea las veces configuradas y nada más; un teléfono puede canjear por varios hijos (hasta el tope del evento, 4 por defecto, para que nadie retire lo de todo el curso);
  la pantalla verde tiene fondo en movimiento y reloj con segundos, y a los 3 minutos deja de ser verde, así que una
  captura no sirve.

- **Un solo uso por producto**: el canje es una sola sentencia atómica en D1; dos mesones escaneando a la vez no
  pueden entregar dos veces (hay prueba para eso).
- **Vale nominativo**: el mesón ve el nombre del niño en grande y confirma que es él.
- **QR que cambia cada 15 s**, firmado con una llave propia del vale: una captura de pantalla deja de servir en
  menos de un minuto y el mesón muestra «QR vencido».
- **El vale queda amarrado al primer teléfono que lo abre**. Si un papá reenvía el link, en el otro teléfono sale
  bloqueado. El organizador puede «liberar teléfono» si la familia cambia de celular.
- **Vale impreso** para quien no tiene celular: QR y código `XXXX-XXXX` únicos, también de un solo uso.
- **Reemitir** anula link y código anteriores (vale perdido o filtrado). **Anular** deja el vale sin efecto.
- **Llaves separadas**: el organizador tiene la llave del panel; el mesón tiene otra que solo canjea, no ve la
  lista ni los links. Se puede rotar la del mesón en cualquier momento. Las llaves viajan en el `#` del link, nunca
  llegan a logs del servidor, y en la base se guardan solo como hash.
- **Deshacer**: el mesón puede corregir un error durante 2 minutos; después, solo el organizador.
- **Entrega manual por nombre** (niño presente sin vale) queda marcada como manual en el panel.
- **Cerrar evento** bloquea todos los canjes.

## Desarrollo local

```bash
cd frontend
npm ci
npm test           # pruebas de la API de vales (Node 22, sin dependencias extra)
npm run pages:dev  # compila, migra la D1 local y sirve todo en http://localhost:8788
```

## Despliegue automático (GitHub Actions → Cloudflare Pages)

El flujo `.github/workflows/deploy-cloudflare.yml` corre al subir a `master` o a mano (Actions → «Desplegar en
Cloudflare» → Run workflow). Revisa tipos, lint y pruebas, compila, crea la base D1 y el proyecto de Pages si no
existen, aplica migraciones y publica.

Solo necesita dos secretos en GitHub (Settings → Secrets and variables → Actions → New repository secret):

1. `CLOUDFLARE_ACCOUNT_ID`: en el panel de Cloudflare, Workers & Pages → el id aparece a la derecha
   («Account ID»).
2. `CLOUDFLARE_API_TOKEN`: Mi perfil → API Tokens → Create Token → «Create Custom Token» con estos permisos de
   **cuenta**:
   - Cloudflare Pages: Edit
   - D1: Edit
   - Account Settings: Read

La primera vez queda en `https://canjea-usiv.pages.dev` (o con un sufijo si el nombre está tomado). Para un dominio
propio, en Pages → canjea-usiv → Custom domains (ej. `canjea.usiv.cl`).

> Las rifas (backend Laravel) no corren en Cloudflare. El sitio publicado sirve las pantallas de rifas, pero esas
> necesitan `VITE_API_BASE_URL` apuntando a donde corra el Laravel. El módulo de vales funciona solo.
