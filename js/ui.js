// Renderizado del dashboard. Todos los datos se insertan con textContent (nunca innerHTML).
import { describir } from './state.js';

const CONTENEDORES = {
  1: { simbolo: '●', clase: 'c-esfera' },
  2: { simbolo: '■', clase: 'c-cubo' },
  3: { simbolo: '▲', clase: 'c-piramide' },
  4: { simbolo: '⬡', clase: 'c-prisma' },
};
const ESTADOS = { EN_CURSO: 'En curso', FINALIZADO: 'Finalizado', CANCELADO: 'Cancelado' };
const $ = (id) => document.getElementById(id);
const fechaFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' });
const horaFmt = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

export function duracion(ms) {
  if (ms == null || Number.isNaN(ms)) return '—';
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const mmss = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return h ? `${h}:${mmss}` : mmss;
}

export const fechaLocal = (iso) => (iso ? fechaFmt.format(new Date(iso)) : '—');
const porcentaje = (v) => `${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} %`;

function setText(id, value) { const el = $(id); if (el.textContent !== String(value)) el.textContent = value; }

export function setIndicador(nombre, estado, valor) {
  const el = $(`ind-${nombre}`);
  el.dataset.estado = estado; // ok | error | aviso | pendiente
  el.querySelector('.valor').textContent = valor;
  el.setAttribute('aria-label', `${el.querySelector('.nombre').textContent}: ${valor}`);
}

export function mostrarAlerta(texto) {
  const el = $('alerta');
  el.textContent = texto || '';
  el.classList.toggle('d-none', !texto);
}

export function renderEstado(state) {
  const r = state.resumen;
  $('vacio').classList.toggle('d-none', Boolean(r));
  $('vivo').classList.toggle('d-none', !r);
  if (!r) return;
  setText('id-intento', r.id_intento);
  const badge = $('estado');
  badge.dataset.estado = r.estado;
  setText('estado', ESTADOS[r.estado] || r.estado);
  setText('aciertos', r.aciertos);
  setText('errores', r.errores);
  setText('precision', porcentaje(r.precision_pct));
  setText('inicio', fechaLocal(r.fecha_hora_inicio));
  const barra = $('barra-total');
  barra.setAttribute('aria-valuenow', r.aciertos);
  barra.setAttribute('aria-valuetext', `${r.aciertos} de ${r.total_objetos}`);
  barra.firstElementChild.style.width = `${(100 * r.aciertos) / (r.total_objetos || 20)}%`;
  renderContenedores(state.contenedores);
  tick(state);
  setText('ultima-actualizacion', `última actualización ${horaFmt.format(new Date())}`);
}

function renderContenedores(contenedores) {
  const raiz = $('contenedores');
  const tpl = $('tpl-contenedor');
  if (raiz.children.length !== contenedores.length) {
    raiz.replaceChildren(...contenedores.map(() => tpl.content.firstElementChild.cloneNode(true)));
  }
  contenedores.forEach((c, i) => {
    const el = raiz.children[i];
    const meta = CONTENEDORES[c.id_contenedor] || { simbolo: '◆', clase: '' };
    el.querySelector('.contenedor').className = `contenedor tarjeta h-100 ${meta.clase}`;
    el.querySelector('.simbolo').textContent = meta.simbolo;
    el.querySelector('.nombre').textContent = c.nombre;
    el.querySelector('.aciertos').textContent = c.aciertos;
    el.querySelector('.total').textContent = `/ ${c.total_esperado}`;
    const barra = el.querySelector('.progress');
    barra.setAttribute('aria-valuenow', c.aciertos);
    barra.setAttribute('aria-valuemax', c.total_esperado);
    barra.setAttribute('aria-label', `${c.nombre}: ${c.aciertos} de ${c.total_esperado}`);
    barra.firstElementChild.style.width = `${(100 * c.aciertos) / (c.total_esperado || 5)}%`;
    el.querySelector('.errores').textContent = `${c.errores} ${c.errores === 1 ? 'error' : 'errores'}`;
    el.querySelector('.tiempo').textContent = c.tiempo_finalizacion_ms == null
      ? 'Tiempo: pendiente' : `Completado en ${duracion(c.tiempo_finalizacion_ms)}`;
  });
}

export function renderTabla(state) {
  const tbody = $('tabla');
  if (!state.ultimos.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7; td.className = 'text-center text-secondary py-4'; td.textContent = 'Sin intentos registrados';
    tr.append(td); tbody.replaceChildren(tr); return;
  }
  const actual = state.resumen?.id_intento;
  tbody.replaceChildren(...state.ultimos.map((f) => {
    const tr = document.createElement('tr');
    if (f.id_intento === actual) { tr.classList.add('fila-actual'); tr.setAttribute('aria-current', 'true'); }
    const celdas = [
      `#${f.id_intento}`, fechaLocal(f.fecha_hora_inicio), `${f.aciertos}/${f.total_objetos}`, f.errores,
      porcentaje(f.precision_pct), f.estado === 'EN_CURSO' ? `${duracion(f.tiempo_transcurrido_ms)}+` : duracion(f.tiempo_transcurrido_ms),
    ];
    for (const valor of celdas) { const td = document.createElement('td'); td.textContent = valor; tr.append(td); }
    const td = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge estado-badge'; badge.dataset.estado = f.estado; badge.textContent = ESTADOS[f.estado] || f.estado;
    td.append(badge); tr.append(td);
    return tr;
  }));
}

export function renderActividad(state) {
  const ol = $('actividad');
  if (!state.actividad.length) {
    const li = document.createElement('li');
    li.className = 'text-secondary'; li.textContent = 'Sin clasificaciones confirmadas en este intento';
    ol.replaceChildren(li);
  } else {
    ol.replaceChildren(...state.actividad.map((e) => {
      const li = document.createElement('li');
      li.className = e.es_correcto ? 'ok' : 'error';
      const hora = document.createElement('time');
      hora.dateTime = e.fecha_hora; hora.textContent = horaFmt.format(new Date(e.fecha_hora));
      const texto = document.createElement('span');
      texto.textContent = `${describir(e)} · ${duracion(e.tiempo_transcurrido_ms)}`;
      li.append(hora, texto);
      return li;
    }));
  }
  tickActividad(state);
}

function tickActividad(state, activoMs = 120000) {
  const a = state.ultimaActividadVR;
  if (!a) { setIndicador('vr', 'pendiente', 'sin eventos'); return; }
  const hace = Date.now() - a.fecha.getTime();
  const relativo = hace < 60000 ? `hace ${Math.max(0, Math.round(hace / 1000))} s` : `hace ${Math.round(hace / 60000)} min`;
  setIndicador('vr', hace < activoMs ? 'ok' : 'aviso', `${relativo} · ${a.texto}`);
}

/** Interpola el cronómetro solo mientras el intento está EN_CURSO. */
export function tick(state, activoMs) {
  const r = state.resumen;
  if (r) {
    const extra = r.estado === 'EN_CURSO' ? performance.now() - state.recibidoEn : 0;
    setText('cronometro', duracion(r.tiempo_transcurrido_ms + extra));
  }
  tickActividad(state, activoMs);
}
