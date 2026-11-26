// Estado del monitor: solo datos confirmados por el servidor (snapshots WSS o REST).
const MAX_FILAS = 10;
const MAX_ACTIVIDAD = 6;

function ordenar(a, b) {
  // Descendente por fecha de inicio y luego por ID (igual que sp_obtener_ultimos_intentos).
  if (a.fecha_hora_inicio !== b.fecha_hora_inicio) return a.fecha_hora_inicio < b.fecha_hora_inicio ? 1 : -1;
  return b.id_intento - a.id_intento;
}

export class MonitorState {
  constructor() {
    this.resumen = null;
    this.contenedores = [];
    this.ultimos = [];
    this.actividad = [];         // eventos de clasificación del intento enfocado (desc.)
    this.ultimaActividadVR = null; // {fecha: Date, texto}
    this.version = 0;            // cambia en cada aplicación de datos del servidor
    this.recibidoEn = 0;         // performance.now() del último resumen (interpolación del reloj)
    this.lastSeq = 0;            // por conexión WSS
    this.listeners = new Set();
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(cambio) { for (const fn of this.listeners) fn(this, cambio); }

  resetSequence() { this.lastSeq = 0; }

  /** Devuelve false si el mensaje es antiguo o repetido (secuencia ≤ última aplicada). */
  acceptSeq(seq) {
    if (typeof seq !== 'number') return true;
    if (seq <= this.lastSeq) return false;
    this.lastSeq = seq;
    return true;
  }

  /** Snapshot completo (WSS) o equivalente REST. */
  applySnapshot({ resumen, contenedores, ultimos_intentos }, origen = 'wss') {
    const anterior = this.resumen?.id_intento ?? null;
    this.resumen = resumen ?? null;
    this.contenedores = Array.isArray(contenedores) ? contenedores : [];
    if (Array.isArray(ultimos_intentos)) this.ultimos = [...ultimos_intentos].sort(ordenar).slice(0, MAX_FILAS);
    else if (resumen) this.upsertIntento(resumen, false);
    this.recibidoEn = performance.now();
    this.version++;
    const cambioIntento = (this.resumen?.id_intento ?? null) !== anterior;
    if (cambioIntento) this.actividad = [];
    this.emit({ tipo: 'snapshot', origen, cambioIntento });
    return cambioIntento;
  }

  /** Inserta o reemplaza por ID y conserva solo diez filas (el histórico completo queda en RDS). */
  upsertIntento(resumen, notify = true) {
    const filas = this.ultimos.filter((f) => f.id_intento !== resumen.id_intento);
    filas.push(resumen);
    this.ultimos = filas.sort(ordenar).slice(0, MAX_FILAS);
    if (notify) this.emit({ tipo: 'tabla' });
  }

  setActividad(eventos) {
    this.actividad = eventos.slice(0, MAX_ACTIVIDAD);
    const ultimo = eventos[0];
    if (ultimo && (!this.ultimaActividadVR || new Date(ultimo.fecha_hora) > this.ultimaActividadVR.fecha)) {
      this.ultimaActividadVR = { fecha: new Date(ultimo.fecha_hora), texto: describir(ultimo) };
    }
    this.emit({ tipo: 'actividad' });
  }

  addActividad(evento) {
    if (!evento || this.actividad.some((e) => e.id_evento === evento.id_evento)) return;
    if (evento.id_intento === this.resumen?.id_intento) {
      this.actividad = [evento, ...this.actividad].slice(0, MAX_ACTIVIDAD);
    }
    this.registrarActividadVR(new Date(evento.fecha_hora), describir(evento));
  }

  registrarActividadVR(fecha, texto) {
    this.ultimaActividadVR = { fecha, texto };
    this.emit({ tipo: 'actividad' });
  }
}

export function describir(evento) {
  const marca = evento.es_correcto ? '✓' : '✗';
  return `${evento.codigo} → ${evento.contenedor} ${marca}`;
}
