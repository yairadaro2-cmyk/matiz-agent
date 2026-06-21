export const dynamic = 'force-dynamic';

import { runAgent } from '@/lib/agent.js';
import { getHistory, saveHistory, clearHistory } from '@/lib/history.js';

// ─────────────────────────────────────────────
// WEBHOOK — recibe mensajes de ManyChat
// ─────────────────────────────────────────────
// Funciona con WhatsApp, Instagram y Facebook (ManyChat abstrae el canal)
//
// Configuración ManyChat:
// URL: https://tu-proyecto.vercel.app/api/chat
// Método: POST
// Headers: Content-Type: application/json, x-webhook-secret: [WEBHOOK_SECRET]
// Body: { "user_id": "{{user id}}", "message": "{{last input text}}", "user_name": "{{first name}} {{last name}}", "user_phone": "{{phone}}" }
// Response mapping: $.content.messages[0].text → campo custom "bot_response"

export async function POST(request) {
  try {
    const secret = request.headers.get('x-webhook-secret');
    if (process.env.WEBHOOK_SECRET && secret !== process.env.WEBHOOK_SECRET) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { user_id, message, user_name, user_phone } = body;

    if (!user_id || !message) {
      return Response.json(
        { error: 'Faltan campos: user_id y message son requeridos' },
        { status: 400 }
      );
    }

    const history = await getHistory(user_id);
    const userContext = { user_name, user_phone };
    const { text, history: updatedHistory } = await runAgent(message, history, userContext);
    await saveHistory(user_id, updatedHistory);

    return Response.json({
      version: 'v2',
      content: {
        messages: [{ type: 'text', text }]
      }
    });

  } catch (error) {
    console.error('Error en webhook Matiz:', error);
    return Response.json({
      version: 'v2',
      content: {
        messages: [{
          type: 'text',
          text: 'Disculpá, tuve un problema técnico. Escribinos al 3413032569 y te ayudamos.'
        }]
      }
    });
  }
}

// ── Limpiar historial de un usuario (útil en pruebas) ──
export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const user_id = searchParams.get('user_id');

  if (!user_id) {
    return Response.json({ error: 'user_id requerido' }, { status: 400 });
  }

  await clearHistory(user_id);
  return Response.json({ ok: true, message: `Historial de ${user_id} eliminado` });
}
