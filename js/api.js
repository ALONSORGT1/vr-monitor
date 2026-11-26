// Cliente REST de solo lectura (Fetch async/await). El monitor nunca escribe.
import { CONFIG } from './config.js';

export class ApiError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}

async function getJSON(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${CONFIG.API_BASE}${path}`, {
      method: 'GET', cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(body?.detail || `HTTP ${response.status}`, response.status);
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error.name === 'AbortError' ? 'Tiempo de espera agotado' : 'Sin conexión con la API');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => getJSON('/health'),
  ready: () => getJSON('/ready'),
  ultimos: () => getJSON('/intentos/ultimos'),
  dashboard: (id) => getJSON(`/intentos/${encodeURIComponent(id)}/dashboard`),
  eventos: (id) => getJSON(`/intentos/${encodeURIComponent(id)}/eventos`),
};
