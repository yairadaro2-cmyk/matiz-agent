import { Redis } from '@upstash/redis';

// ─────────────────────────────────────────────
// HISTORIAL DE CONVERSACIÓN — Upstash Redis
// ─────────────────────────────────────────────
// Guarda los últimos 20 mensajes por usuario (10 intercambios).
// Expira a las 24 horas. Sin Redis configurado, cada mensaje es independiente.

const MAX_MESSAGES = 20;
const TTL_SECONDS = 86400; // 24 horas

let redis = null;

function getRedis() {
  if (redis) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Verificamos que sean valores reales, no placeholders
  if (!url || !url.startsWith('https://') || !token || token === 'PENDIENTE') {
    return null;
  }

  redis = new Redis({ url, token });
  return redis;
}

export async function getHistory(userId) {
  const client = getRedis();
  if (!client) return [];

  try {
    const key = `matiz:chat:${userId}`;
    const data = await client.get(key);
    if (!data) return [];
    return Array.isArray(data) ? data : JSON.parse(data);
  } catch (err) {
    console.error('Error al leer historial:', err);
    return [];
  }
}

export async function saveHistory(userId, messages) {
  const client = getRedis();
  if (!client) return;

  try {
    const key = `matiz:chat:${userId}`;
    const trimmed = messages.slice(-MAX_MESSAGES);
    await client.set(key, JSON.stringify(trimmed), { ex: TTL_SECONDS });
  } catch (err) {
    console.error('Error al guardar historial:', err);
  }
}

export async function clearHistory(userId) {
  const client = getRedis();
  if (!client) return;

  try {
    await client.del(`matiz:chat:${userId}`);
  } catch (err) {
    console.error('Error al limpiar historial:', err);
  }
}
