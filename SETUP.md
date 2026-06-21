# Agente Matiz Wine Bar — Guía de Setup

## Servicios necesarios

| Servicio | Para qué | Costo |
|---|---|---|
| Vercel | Hosting del agente | Gratis (Hobby) |
| GitHub | Repositorio del código | Gratis |
| Anthropic | IA (Claude) | ~$5 por millón de tokens |
| Google Sheets | Registro de reservas | Gratis (ya tenés la planilla) |
| Upstash | Memoria del chat | Gratis (10K req/día) |
| ManyChat | Bot IG + WhatsApp + Facebook | Desde $15/mes (Pro) |

---

## PASO 1 — Crear repositorio en GitHub

1. Creá un repositorio nuevo en github.com (ej: `matiz-agent`)
2. Desde la carpeta del proyecto en Terminal:
```bash
git init
git add .
git commit -m "feat: agente reservas Matiz Wine Bar"
git remote add origin https://github.com/TU_USUARIO/matiz-agent.git
git push -u origin main
```

---

## PASO 2 — Configurar Google Sheets

La planilla ya existe: https://docs.google.com/spreadsheets/d/1U4qx9pJNhLAc-xF2oD5sT74k83uKZi4B8a-ldi8-74k

El agente necesita una cuenta de servicio para leer y escribir en ella.

### Crear credenciales
1. Entrá a [console.cloud.google.com](https://console.cloud.google.com)
2. Creá un proyecto nuevo (o usá uno existente)
3. Activá la **Google Sheets API**
4. Andá a **IAM → Cuentas de servicio → Crear cuenta de servicio**
5. Descargá el JSON de credenciales
6. Abrí la planilla → Compartir → pegá el email de la cuenta de servicio (`...@...gserviceaccount.com`) con permiso de **Editor**

El ID de la planilla es: `1U4qx9pJNhLAc-xF2oD5sT74k83uKZi4B8a-ldi8-74k`

---

## PASO 3 — Configurar Upstash Redis (memoria de conversación)

1. Creá cuenta en [upstash.com](https://upstash.com)
2. Creá una base de datos Redis → región us-east-1
3. Copiá el **REST URL** y el **REST Token**

Sin esto el agente funciona igual, pero no recuerda el contexto entre mensajes.

---

## PASO 4 — Deploy en Vercel

1. En [vercel.com](https://vercel.com) → New Project → importá el repo de GitHub
2. Framework: Next.js (se detecta automáticamente)
3. Antes de deployar, configurá las variables de entorno:

```
ANTHROPIC_API_KEY          → tu clave de platform.anthropic.com
GOOGLE_SERVICE_ACCOUNT_JSON → contenido completo del JSON (en una sola línea)
GOOGLE_SHEETS_ID           → 1U4qx9pJNhLAc-xF2oD5sT74k83uKZi4B8a-ldi8-74k
UPSTASH_REDIS_REST_URL     → URL de Upstash (o dejá vacío si no lo usás)
UPSTASH_REDIS_REST_TOKEN   → Token de Upstash (o dejá vacío)
WEBHOOK_SECRET             → inventá una clave, ej: matiz-2026-agente-xR7pKm
```

4. Deploy → tu webhook quedará en: `https://matiz-agent.vercel.app/api/chat`

---

## PASO 5 — Configurar ManyChat

ManyChat maneja los tres canales (WhatsApp, Instagram, Facebook) desde el mismo flujo.

### Conectar canales
- Settings → Channels → conectá WhatsApp Business, Instagram y Facebook

### Crear el flujo
1. Flows → New Flow
2. Trigger: **Default Reply** (responde a cualquier mensaje no capturado)
3. Acción: **External Request**

### Configurar External Request
```
URL: https://matiz-agent.vercel.app/api/chat
Method: POST
Headers:
  Content-Type: application/json
  x-webhook-secret: [el mismo valor que WEBHOOK_SECRET]

Body:
{
  "user_id": "{{user id}}",
  "message": "{{last input text}}",
  "user_name": "{{first name}} {{last name}}",
  "user_phone": "{{phone}}"
}
```

### Mapear respuesta
- Response Mapping → JSONPath: `$.content.messages[0].text` → Custom Field: `bot_response`
- Después de External Request: Send Message → `{{bot_response}}`

---

## PASO 6 — Probar el sistema

```bash
curl -s -X POST https://matiz-agent.vercel.app/api/chat \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: TU_WEBHOOK_SECRET" \
  -d '{"user_id": "test-1", "message": "hola, quiero reservar para el viernes"}'
```

### Mensajes de prueba
- `hola` → debe saludar
- `quiero reservar para el viernes 26` → debe preguntar detalles y mencionar la cata
- `somos 6 personas para el sábado` → debe verificar disponibilidad y avisar sobre la seña
- `qué eventos tienen?` → debe describir la cata a ciegas

---

## Actualizar eventos

Editá el array `EVENTOS_ACTIVOS` en `lib/agent.js`. Cada evento nuevo necesita:
- `nombre`, `subtitulo`, `fecha`, `hora`
- `precio` (en pesos, sin puntos)
- `incluye`, `descripcion`, `seña`

Después del cambio: `git add . && git commit -m "update: nuevo evento" && git push`
Vercel re-deploya automáticamente.

---

## Soporte técnico

El código fuente está en GitHub. El system prompt del agente está en `lib/agent.js` → constante `SYSTEM_PROMPT`.
