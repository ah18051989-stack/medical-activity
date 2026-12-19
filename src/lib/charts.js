// رسوم SVG مولّدة على السيرفر — بدون أي مكتبة خارجية ولا CDN.
// مساحة الرسم ثابتة العرض (600) وبتتكبر بشكل متساوي، فالنص مش بيتشوّه.
import { egpShort, pct } from './fmt.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const W = 600;

export function bars(items, { height = 210, color = '#0e7490', showValues = true } = {}) {
  if (!items || !items.length) return '<div class="empty">مفيش بيانات في الفترة دي</div>';
  const max = Math.max(...items.map((i) => Number(i.value || 0)), 1);
  const slot = W / items.length;
  const base = height - 26;
  const body = items.map((it, idx) => {
    const h = (Number(it.value || 0) / max) * (base - 24);
    const x = idx * slot;
    return `<g>
      <rect x="${(x + slot * 0.2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(slot * 0.6).toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" rx="3" fill="${color}"></rect>
      ${showValues ? `<text x="${(x + slot / 2).toFixed(1)}" y="${(base - h - 6).toFixed(1)}" text-anchor="middle" font-size="11" fill="#334155">${esc(egpShort(it.value))}</text>` : ''}
      <text x="${(x + slot / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#64748b">${esc(it.label)}</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${height}" class="chart" role="img">
    <line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="#e2e8f0" stroke-width="1"></line>
    ${body}
  </svg>`;
}

export function line(items, { height = 210, color = '#0e7490', secondary = null, secondaryColor = '#94a3b8' } = {}) {
  if (!items || !items.length) return '<div class="empty">مفيش بيانات في الفترة دي</div>';
  const values = items.map((i) => Number(i.value || 0));
  const all = secondary ? values.concat(secondary.map((i) => Number(i.value || 0))) : values;
  const max = Math.max(...all, 1);
  const top = 18;
  const base = height - 26;
  const pad = 18;
  const stepX = (W - pad * 2) / Math.max(items.length - 1, 1);
  const xOf = (i) => pad + i * stepX;
  const yOf = (v) => base - (v / max) * (base - top);
  const pts = values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
  const area = `${pad},${base} ${pts} ${W - pad},${base}`;
  const secPts = secondary
    ? secondary.map((s, i) => `${xOf(i).toFixed(1)},${yOf(Number(s.value || 0)).toFixed(1)}`).join(' ')
    : null;
  const dots = values.map((v, i) => `<circle cx="${xOf(i).toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="3" fill="#fff" stroke="${color}" stroke-width="2"></circle>`).join('');
  const labels = items.map((it, i) => `<text x="${xOf(i).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="#64748b">${esc(it.label)}</text>`).join('');
  const grid = [0.25, 0.5, 0.75, 1].map((g) => `<line x1="0" y1="${(base - g * (base - top)).toFixed(1)}" x2="${W}" y2="${(base - g * (base - top)).toFixed(1)}" stroke="#eef2f6" stroke-width="1"></line>`).join('');
  return `<svg viewBox="0 0 ${W} ${height}" class="chart" role="img">
    ${grid}
    <polygon points="${area}" fill="${color}" opacity="0.07"></polygon>
    ${secPts ? `<polyline points="${secPts}" fill="none" stroke="${secondaryColor}" stroke-width="2" stroke-dasharray="6 5"></polyline>` : ''}
    <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"></polyline>
    ${dots}${labels}
  </svg>`;
}

export function stacked(parts, { height = 26 } = {}) {
  const total = parts.reduce((s, p) => s + Number(p.value || 0), 0) || 1;
  return `<div class="stacked" style="height:${height}px">
    ${parts.map((p) => `<span style="width:${((Number(p.value || 0) / total) * 100).toFixed(2)}%;background:${p.color}" title="${esc(p.label)}: ${esc(egpShort(p.value))}"></span>`).join('')}
  </div>
  <div class="legend">${parts.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.label)} — ${esc(pct(Number(p.value || 0) / total))}</span>`).join('')}</div>`;
}

export function donut(parts, { size = 150 } = {}) {
  const total = parts.reduce((s, p) => s + Number(p.value || 0), 0) || 1;
  let acc = 0;
  const stops = parts.map((p) => {
    const start = (acc / total) * 360;
    acc += Number(p.value || 0);
    const end = (acc / total) * 360;
    return `${p.color} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`;
  }).join(', ');
  return `<div class="donut" style="width:${size}px;height:${size}px;background:conic-gradient(${stops})">
    <div class="donut-hole"><b>${esc(egpShort(total))}</b><small>الإجمالي</small></div>
  </div>`;
}

export function hbars(items, { color = '#0e7490', max = null, fmt = egpShort } = {}) {
  if (!items || !items.length) return '<div class="empty">مفيش بيانات</div>';
  const top = max || Math.max(...items.map((i) => Number(i.value || 0)), 1);
  return `<div class="hbars">${items.map((it) => `<div class="hbar">
      <div class="hbar-top"><span>${esc(it.label)}</span><b>${esc(fmt(it.value))}</b></div>
      <div class="hbar-track"><i style="width:${((Number(it.value || 0) / top) * 100).toFixed(1)}%;background:${it.color || color}"></i></div>
      ${it.sub ? `<small>${esc(it.sub)}</small>` : ''}
    </div>`).join('')}</div>`;
}
