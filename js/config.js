// Configuración del monitor. Sin secretos: solo URLs públicas.
// Producción: REST por el proxy Vercel y WSS directo a Nginx/EC2 (geoplay.duckdns.org).
const PRODUCCION = {
  API_BASE: 'https://vr-proxy-jet.vercel.app/api',      // REST vía proxy Vercel (HTTPS)
  WS_URL: 'wss://geoplay.duckdns.org/ws/monitor', // WSS directo a Nginx/EC2 (no pasa por Vercel)
};

// Live Server (http://127.0.0.1:5500) o cualquier host local → backend local.
const LOCAL = {
  API_BASE: 'http://127.0.0.1:8000/api',
  WS_URL: 'ws://127.0.0.1:8000/ws/monitor',
};

const esLocal = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const params = new URLSearchParams(location.search);

export const CONFIG = Object.freeze({
  ...(esLocal ? LOCAL : PRODUCCION),
  // ?api=prod en local permite probar contra producción desde Live Server.
  ...(esLocal && params.get('api') === 'prod' ? PRODUCCION : {}),
  HEALTH_INTERVAL_MS: 15000,   // indicadores REST/RDS (no sustituye al WSS)
  WS_SILENCE_MS: 50000,        // sin mensajes (heartbeat cada 20 s) → reconectar
  REQUEST_TIMEOUT_MS: 8000,
  VR_ACTIVE_MS: 120000,        // actividad VR "reciente" si el último evento tiene < 2 min
});
