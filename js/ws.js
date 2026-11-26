// Conexión WSS con reconexión exponencial + jitter y vigilancia de heartbeat.
import { CONFIG } from './config.js';

export class MonitorSocket {
  /**
   * @param {{onMessage:(m:object)=>void, onStatus:(estado:string, detalle?:string)=>void, onOpen:()=>void}} handlers
   */
  constructor(handlers) {
    this.handlers = handlers;
    this.socket = null;
    this.intentos = 0;
    this.reconnectTimer = null;
    this.watchdog = null;
    this.ultimoMensaje = 0;
    this.detenido = false;
  }

  connect() {
    clearTimeout(this.reconnectTimer);
    if (this.detenido) return;
    this.handlers.onStatus('conectando');
    let socket;
    try {
      socket = new WebSocket(CONFIG.WS_URL);
    } catch (error) {
      this.handlers.onStatus('error', 'URL WSS inválida');
      this.programarReconexion();
      return;
    }
    this.socket = socket;
    socket.addEventListener('open', () => {
      this.intentos = 0;
      this.marcarActividad();
      this.handlers.onStatus('abierto');
      this.handlers.onOpen();
    });
    socket.addEventListener('message', (event) => {
      this.marcarActividad();
      let mensaje;
      try { mensaje = JSON.parse(event.data); } catch { return; }
      if (mensaje.evento === 'heartbeat' || mensaje.evento === 'pong') this.handlers.onStatus('abierto', 'latido');
      this.handlers.onMessage(mensaje);
    });
    socket.addEventListener('close', (event) => {
      if (this.socket !== socket) return;
      clearInterval(this.watchdog);
      const motivo = event.code === 1008 ? 'Origen no permitido' : event.code === 1013 ? 'Servidor ocupado' : '';
      this.handlers.onStatus('cerrado', motivo);
      this.programarReconexion();
    });
    socket.addEventListener('error', () => { /* el evento close gestiona la reconexión */ });
    clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN && Date.now() - this.ultimoMensaje > CONFIG.WS_SILENCE_MS) {
        socket.close(4000, 'sin latido'); // conexión zombi: forzar reconexión
      }
    }, 5000);
  }

  marcarActividad() { this.ultimoMensaje = Date.now(); }

  programarReconexion() {
    if (this.detenido) return;
    // 1 s, 2 s, 4 s … máx. 30 s, con jitter completo para no sincronizar a todos los clientes.
    const base = Math.min(30000, 1000 * 2 ** this.intentos);
    const espera = Math.round(base / 2 + Math.random() * base / 2);
    this.intentos++;
    this.handlers.onStatus('reconectando', `en ${Math.ceil(espera / 1000)} s`);
    this.reconnectTimer = setTimeout(() => this.connect(), espera);
  }

  /** Reconecta ya (p. ej. al volver la red o la pestaña). */
  reconnectNow() {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    this.intentos = 0;
    this.connect();
  }

  get abierto() { return this.socket?.readyState === WebSocket.OPEN; }
}
