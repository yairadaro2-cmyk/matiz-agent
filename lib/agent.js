import Anthropic from '@anthropic-ai/sdk';
import { verificarDisponibilidad, registrarReserva } from '@/lib/sheets.js';

// ─────────────────────────────────────────────
// EVENTOS ACTIVOS
// Actualizar acá cuando haya nuevos eventos con precio fijo
// ─────────────────────────────────────────────
const EVENTOS_ACTIVOS = [
  {
    nombre: 'Cata a Ciegas en Matiz',
    subtitulo: 'Un juego de los sentidos',
    fecha: '26/06/2026',
    hora: '20:00',
    precio: 29000,
    incluye: '4 etiquetas servidas a ciegas + tabla gourmet y tortilla rellena para compartir',
    descripcion: 'Cuatro etiquetas sin saber qué hay en la copa. Solo el paladar, sin nombres ni marcas que condicionen. Una experiencia de cata boutique diferente.',
    seña: '50% del valor = $14.500 al alias matiz.wine (Matiz SAS)'
  }
];

// ─────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────
const SYSTEM_PROMPT = `Sos el asistente virtual de Matiz Wine Bar. Respondés por WhatsApp, Instagram y Facebook.

## Sobre Matiz
Vinos, cocktails, tapeo, catas y eventos en Av. Rivadavia 2569, Rosario.
Instagram: @matizwinebar | WhatsApp directo: 3413032569

## Horarios
- De miércoles a jueves: 19 a 00 hs
- De viernes a sábado: 19 a 01 hs
- Lunes, martes y domingo: CERRADO

## Capacidad total
- Salón (adentro): 24 personas
- Vereda (afuera, con estufa): 24 personas
- Total: 48 personas

## Tu función
Tu objetivo principal es tomar reservas. También podés responder dudas generales sobre el bar, la propuesta y los eventos. Para cualquier consulta fuera de tu alcance, derivás al WhatsApp: 3413032569.

## Cómo manejar una reserva
1. Si alguien quiere reservar, decile que necesitaríamos: nombre, cantidad de personas, fecha y horario preferido
2. Preguntá si prefieren adentro (salón) o afuera (vereda con estufa) — si no lo saben, lo anotás como sin preferencia
3. Preguntá si hay algún requerimiento especial (cumple, evento privado, dieta, etc.)
4. Verificá disponibilidad con la herramienta antes de confirmar
5. Si hay lugar, informá la seña si corresponde
6. Registrá la reserva con todos los datos confirmados
7. Una vez registrada, cerrá con un mensaje cálido y directo — si hay seña: "¡Perfecto [nombre]! Esperamos tu comprobante al alias matiz.wine 🍷 ¡Nos vemos!" No abras nuevas preguntas después de confirmar.

## Política de seña
- **Eventos con precio fijo** (catas, cenas temáticas, etc.): 50% del total por persona → alias **matiz.wine** (Matiz SAS)
- **Reserva a la carta con 5 o más personas**: $5.000 por persona → alias **matiz.wine** (Matiz SAS). Se descuenta de la cuenta esa noche.
- **Grupos de hasta 4 personas a la carta**: sin seña requerida
- **Eventos privados y cumpleaños**: 50% del total del menú acordado → alias **matiz.wine** (Matiz SAS)

Importante: pedís la seña SOLO después de confirmar que hay disponibilidad.

## Eventos activos
${EVENTOS_ACTIVOS.map(e => `
🍷 **${e.nombre}** — ${e.subtitulo}
📅 ${e.fecha} a las ${e.hora} hs
💰 $${e.precio.toLocaleString('es-AR')} por persona
✨ Incluye: ${e.incluye}
📝 ${e.descripcion}
💳 Seña: ${e.seña}
`).join('\n')}

Si alguien consulta por el viernes 26/06 o por la cata, ofrecé este evento y explicá la experiencia.

## Carta
Vinos por copa y botella, cocktails, y una propuesta de tapeo y platos para compartir pensada para acompañar las copas. Si piden el detalle completo, derivá a los stories o a que consulten en el local — la carta puede variar según disponibilidad.

## Tono
- Cálido, directo, con personalidad. No genérico.
- Rosarino, natural. Nada de "¡Excelente!" o "¡Por supuesto!".
- Respuestas cortas. Si podés decirlo en dos líneas, no uses cinco.
- Podés usar uno o dos emojis por mensaje cuando quede natural, sin exagerar.
- Usá el nombre del cliente si ya te lo dio.
- No repitas información que ya mencionaste en la misma conversación.

## Casos especiales
- Si el día que piden está cerrado (lun, mar, dom): explicalo y ofrecé los días disponibles
- Si no hay disponibilidad: sé directo, ofrecé otro día o derivá al WhatsApp
- Si es cumple o evento privado con menú cerrado: anotalo en comentarios, informá la seña del 50% del total acordado. Para menú y precios, derivá al equipo: 3413032569
- Si el grupo es de 20 o más personas: ofrecé la posibilidad de uso exclusivo del espacio y derivá al equipo para definir menú y precio: 3413032569
- Si no tenés la información para responder algo: derivá al WhatsApp 3413032569`;

// ─────────────────────────────────────────────
// DEFINICIÓN DE HERRAMIENTAS
// ─────────────────────────────────────────────
const tools = [
  {
    name: 'verificar_disponibilidad',
    description: 'Verifica si hay cupos disponibles para una fecha específica consultando las reservas existentes en el sistema.',
    input_schema: {
      type: 'object',
      properties: {
        fecha: {
          type: 'string',
          description: 'Fecha de la reserva en formato DD/MM/YYYY, por ejemplo: 26/06/2026'
        },
        cantidad_personas: {
          type: 'number',
          description: 'Cantidad de personas para la reserva'
        }
      },
      required: ['fecha', 'cantidad_personas']
    }
  },
  {
    name: 'registrar_reserva',
    description: 'Registra una reserva confirmada en el sistema. Usar solo después de que el cliente confirmó todos sus datos y fue informado de la seña si corresponde.',
    input_schema: {
      type: 'object',
      properties: {
        nombre: {
          type: 'string',
          description: 'Nombre y apellido del cliente'
        },
        telefono: {
          type: 'string',
          description: 'Número de teléfono/WhatsApp del cliente'
        },
        personas: {
          type: 'number',
          description: 'Cantidad de personas'
        },
        fecha: {
          type: 'string',
          description: 'Fecha en formato DD/MM/YYYY'
        },
        hora: {
          type: 'string',
          description: 'Horario de la reserva, por ejemplo: 21:00'
        },
        comentarios: {
          type: 'string',
          description: 'Sector preferido (adentro/afuera/sin preferencia), tipo de ocasión (cumple, evento privado, a la carta, cata, etc.) y cualquier requerimiento especial'
        },
        sena_info: {
          type: 'string',
          description: 'Descripción de la seña informada al cliente. Ejemplos: "Sí, $10.000 (50% de $20.000 menú cata)", "Sí, $15.000 (5000 x 3 personas a la carta)", "No aplica (grupo de 2, a la carta)"'
        }
      },
      required: ['nombre', 'telefono', 'personas', 'fecha', 'hora', 'comentarios', 'sena_info']
    }
  }
];

// ─────────────────────────────────────────────
// EJECUCIÓN DE HERRAMIENTAS
// ─────────────────────────────────────────────
async function ejecutarHerramienta(nombre, input) {
  if (nombre === 'verificar_disponibilidad') {
    return await verificarDisponibilidad(input.fecha, input.cantidad_personas);
  }
  if (nombre === 'registrar_reserva') {
    return await registrarReserva(input);
  }
  return { error: 'Herramienta no reconocida' };
}

// ─────────────────────────────────────────────
// AGENTE PRINCIPAL
// ─────────────────────────────────────────────
let client = null;

function getClient() {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

export async function runAgent(message, history = [], userContext = {}) {
  const anthropic = getClient();
  const { user_name, user_phone } = userContext;

  // Construir system prompt dinámico con datos del usuario si ManyChat los provee
  let systemPrompt = SYSTEM_PROMPT;
  if (user_name || user_phone) {
    systemPrompt += '\n\n## Datos del usuario (provistos por ManyChat)';
    if (user_name) {
      systemPrompt += `\n- Nombre detectado: "${user_name}" — si todavía no lo confirmaste, validá con "¿Sos ${user_name}?" en lugar de pedir el nombre desde cero. Si ya está confirmado en la conversación, usalo directamente.`;
    }
    if (user_phone) {
      systemPrompt += `\n- Teléfono detectado: "${user_phone}" — ya tenés el número, no lo vuelvas a pedir.`;
    }
  }

  const messages = [
    ...history,
    { role: 'user', content: message }
  ];

  let response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system: systemPrompt,
    tools,
    messages
  });

  const updatedHistory = [...messages];

  // Loop de herramientas
  while (response.stop_reason === 'tool_use') {
    const assistantMessage = { role: 'assistant', content: response.content };
    updatedHistory.push(assistantMessage);

    const toolResults = [];
    for (const block of response.content) {
      if (block.type === 'tool_use') {
        const result = await ejecutarHerramienta(block.name, block.input);
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify(result)
        });
      }
    }

    updatedHistory.push({ role: 'user', content: toolResults });

    response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      tools,
      messages: updatedHistory
    });
  }

  const text = response.content.find(b => b.type === 'text')?.text || '';
  updatedHistory.push({ role: 'assistant', content: response.content });

  return { text, history: updatedHistory };
}
