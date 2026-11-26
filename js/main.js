// Orquestación: WSS como fuente principal; REST para indicadores y recuperación al (re)conectar.
import { CONFIG } from './config.js';
import { api } from './api.js';
import { MonitorState } from './state.js';
import { MonitorSocket } from './ws.js';
import * as ui from './ui.js';

const state = new MonitorState();
const EVENTOS_ESTADO = new Set(['snapshot', 'intento_iniciado', 'clasificacion_registrada', 'intento_finalizado', 'intento_cancelado']);

state.subscribe((s, cambio) => {
  if (cambio.tipo === 'snapshot') { ui.renderEstado(s); ui.renderTabla(s); ui.renderActividad(s); }
  else if (cambio.tipo === 'tabla') ui.renderTabla(s);
  else if (cambio.tipo === 'actividad') ui.renderActividad(s);
});

async function cargarActividad(id) {
  if (!id) return;
  try {
    const eventos = await api.eventos(id);
    if (state.resumen?.id_intento === id) state.setActividad(eventos);
  } catch { /* la actividad es complementaria; el indicador REST ya refleja la falla */ }
}

/** Recuperación por REST (al cargar o al reconectar). No pisa datos WSS más recientes. */
async function recuperarPorRest() {
  const version = state.version;
  try {
    const ultimos = await api.ultimos();
    const dash = ultimos.length ? await api.dashboard(ultimos[0].id_intento) : { resumen: null, contenedores: [] };
    if (state.version !== version) return; // llegó un snapshot WSS mientras tanto
    const cambio = state.applySnapshot({ ...dash, ultimos_intentos: ultimos }, 'rest');
    if (cambio || !state.actividad.length) cargarActividad(dash.resumen?.id_intento);
    ui.mostrarAlerta('');
  } catch (error) {
    if (!state.resumen) ui.mostrarAlerta(`No se pudieron cargar los datos: ${error.message}. Reintentando…`);
  }
}

function manejarMensaje(m) {
  if (!state.acceptSeq(m.seq)) return; // mensaje antiguo o duplicado
  if (!EVENTOS_ESTADO.has(m.evento)) return; // heartbeat / pong
  const cambioIntento = state.applySnapshot(m, 'wss');
  ui.mostrarAlerta('');
  if (m.evento === 'clasificacion_registrada') state.addActividad(m.clasificacion);
  else if (m.evento !== 'snapshot') {
    const textos = { intento_iniciado: 'intento iniciado', intento_finalizado: 'intento finalizado', intento_cancelado: 'intento cancelado' };
    state.registrarActividadVR(new Date(m.servidor_utc), `#${m.id_intento_modificado} ${textos[m.evento]}`);
  }
  if (m.evento === 'snapshot' || cambioIntento) cargarActividad(state.resumen?.id_intento);
}

const socket = new MonitorSocket({
  onOpen: () => state.resetSequence(), // la secuencia es por conexión
  onMessage: manejarMensaje,
  onStatus: (estado, detalle = '') => {
    const mapa = {
      conectando: ['pendiente', 'conectando…'], abierto: ['ok', detalle === 'latido' ? `abierto · latido ${new Date().toLocaleTimeString()}` : 'abierto'],
      cerrado: ['error', detalle || 'cerrado'], reconectando: ['aviso', `reconectando ${detalle}`], error: ['error', detalle],
    };
    const [clase, texto] = mapa[estado] || ['pendiente', estado];
    ui.setIndicador('wss', clase, texto);
    if (estado === 'reconectando') recuperarPorRest(); // mantener datos frescos mientras no hay WSS
  },
});

async function comprobarServicios() {
  try { await api.health(); ui.setIndicador('rest', 'ok', 'disponible'); }
  catch (e) { ui.setIndicador('rest', 'error', e.message); ui.setIndicador('rds', 'pendiente', 'sin REST'); return; }
  try { await api.ready(); ui.setIndicador('rds', 'ok', 'conectada'); }
  catch (e) { ui.setIndicador('rds', 'error', e.status === 503 ? 'no disponible' : e.message); }
}

if (location.protocol === 'https:' && (CONFIG.API_BASE.startsWith('http:') || CONFIG.WS_URL.startsWith('ws:'))) {
  ui.mostrarAlerta('Configuración insegura: en HTTPS usa solo https:// y wss:// (Mixed Content).');
}

ui.renderTabla(state);
recuperarPorRest();
socket.connect();
comprobarServicios();
setInterval(comprobarServicios, CONFIG.HEALTH_INTERVAL_MS);
setInterval(() => ui.tick(state, CONFIG.VR_ACTIVE_MS), 1000);
window.addEventListener('online', () => { socket.reconnectNow(); comprobarServicios(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { socket.reconnectNow(); comprobarServicios(); } });
