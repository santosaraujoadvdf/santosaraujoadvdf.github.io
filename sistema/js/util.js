// Utilitários de formatação, datas, ícones, modal e avisos.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v) => (v === null || v === undefined || v === '' ? '—' : BRL.format(Number(v)));

// Datas sempre como texto 'AAAA-MM-DD' no fuso do computador (Brasília).
export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDias(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function addMeses(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const ult = new Date(y, m - 1 + n + 1, 0).getDate();
  const x = new Date(y, m - 1 + n, Math.min(d, ult));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function difDias(a, b) { // b - a, em dias
  const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
export const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
export const mesAno = (iso) => {
  const n = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [y, m] = iso.split('-'); return `${n[Number(m) - 1]}/${y}`;
};

// Situação de uma cobrança.
export function situacaoCobranca(c, ref = hoje()) {
  if (c.pago_em) return { key: 'paga', label: 'Paga', cls: 'ok' };
  const d = difDias(ref, c.vencimento);
  if (d < 0) return { key: 'vencida', label: `Vencida há ${-d} dia${d === -1 ? '' : 's'}`, cls: 'bad', dias: -d };
  if (d === 0) return { key: 'hoje', label: 'Vence hoje', cls: 'warn' };
  if (d === 1) return { key: 'amanha', label: 'Vence amanhã', cls: 'warn' };
  return { key: 'aberta', label: `Em ${d} dias`, cls: '' };
}

// Situação de um prazo.
export function prazoBadge(t, ref = hoje()) {
  if (!t.prazo_final) return '';
  const d = difDias(ref, t.prazo_final);
  const hora = t.prazo_hora ? ` ${String(t.prazo_hora).slice(0, 5)}` : '';
  let cls = 'info', txt = `${dataBR(t.prazo_final)}${hora}`;
  if (t.situacao !== 'concluida') {
    if (d < 0) { cls = 'bad'; txt = `Vencido ${dataBR(t.prazo_final)}`; }
    else if (d === 0) { cls = 'bad'; txt = `Hoje${hora}`; }
    else if (d <= 2) { cls = 'warn'; txt = `${d === 1 ? 'Amanhã' : 'Em 2 dias'} · ${dataBR(t.prazo_final)}`; }
    else if (d <= 7) { cls = 'warn'; }
  }
  const conf = t.prazo_conferido ? '' : ' <span title="Prazo ainda não conferido">· conferir</span>';
  return `<span class="badge ${cls}">${t.tipo === 'audiencia' ? 'Audiência ' : 'Prazo '}${esc(txt)}${conf}</span>`;
}

// WhatsApp: abre a conversa com a mensagem já escrita.
export function telefoneWa(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length <= 11) d = '55' + d.replace(/^0+/, '');
  return d;
}
export function linkWhatsApp(tel, texto) {
  const n = telefoneWa(tel);
  return `https://wa.me/${n}?text=${encodeURIComponent(texto || '')}`;
}

export function preencherModelo(modelo, v) {
  return String(modelo || '')
    .replaceAll('{nome}', String(v.nome || '').split(' ')[0])
    .replaceAll('{descricao}', v.descricao || '')
    .replaceAll('{valor}', v.valor !== undefined ? brl(v.valor) : '')
    .replaceAll('{vencimento}', v.vencimento ? dataBR(v.vencimento) : '')
    .replaceAll('{dias}', v.dias !== undefined ? String(v.dias) : '');
}

// ---------- Ícones (traço simples) ----------
const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  gavel: 'M14 4l6 6M11 7l6 6M4 20l7-7M9 5l10 10-3 3L6 8z',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  users: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
  money: 'M12 2v20M17 6H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6',
  receipt: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  cake: 'M4 21h16v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 16c2 1 4 1 6 0s4-1 6 0 3 1 4 0M12 11V7M12 4.5v.01',
  news: 'M4 4h13v16H6a2 2 0 0 1-2-2zM17 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h5',
  briefcase: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  panel: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h.1a2 2 0 1 1 0 4z',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
  plus: 'M12 5v14M5 12h14',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.600 1.1-2.200A6 6 0 0 0 12 3',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h2M14 14h2M8 17h2',
  menu: 'M3 6h18M3 12h18M3 18h18',
  wa: 'M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3zM9 9.5c0 3 2.5 5.5 5.5 5.5l1.3-1.3-2-1-1 .8c-1-.4-1.9-1.3-2.3-2.3l.8-1-1-2z',
  check: 'M5 12l5 5L20 7',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  x: 'M6 6l12 12M18 6L6 18',
  out: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7L20 8M20 3v5h-5',
};
export const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;

// ---------- Avisos ----------
export function toast(msg, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), bad ? 5000 : 2600);
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); toast('Mensagem copiada'); }
  catch { toast('Não foi possível copiar', true); }
}

// ---------- Modal com formulário ----------
// fields: [{ name, label, type: text|textarea|date|time|number|money|select|checkbox|email|tel, options:[[valor,rótulo]], required, full, hint }]
export function formModal({ title, fields, values = {}, submitLabel = 'Salvar', onSubmit, onDelete, deleteLabel = 'Excluir', note }) {
  return new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'ov';
    const campo = (f) => {
      const v = values[f.name];
      const id = 'f_' + f.name;
      const req = f.required ? ' required' : '';
      let input;
      if (f.type === 'textarea') input = `<textarea id="${id}" name="${f.name}"${req}>${esc(v)}</textarea>`;
      else if (f.type === 'select') input = `<select id="${id}" name="${f.name}"${req}>${(f.options || []).map(([ov2, lb]) => `<option value="${esc(ov2)}"${String(v ?? '') === String(ov2) ? ' selected' : ''}>${esc(lb)}</option>`).join('')}</select>`;
      else if (f.type === 'checkbox') return `<div class="fld ${f.full ? 'full' : ''}"><label class="chk"><input type="checkbox" id="${id}" name="${f.name}"${v ? ' checked' : ''}> ${esc(f.label)}</label></div>`;
      else {
        const type = f.type === 'money' ? 'number' : (f.type || 'text');
        const step = f.type === 'money' ? ' step="0.01" min="0" inputmode="decimal"' : (f.type === 'number' ? ' step="1"' : '');
        input = `<input id="${id}" name="${f.name}" type="${type}"${step} value="${esc(v ?? '')}"${req}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
      }
      return `<div class="fld ${f.full ? 'full' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<span class="small muted">${esc(f.hint)}</span>` : ''}</div>`;
    };
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><h2>${esc(title)}</h2><button class="btn ghost sm" data-x aria-label="Fechar">${icon('x')}</button></header>
      <form novalidate>${note ? `<div class="hint">${note}</div>` : ''}${fields.map(campo).join('')}
        <div class="err full" style="grid-column:1/-1" role="alert"></div>
        <div class="foot">${onDelete ? `<button type="button" class="btn danger" data-del>${esc(deleteLabel)}</button>` : ''}<span class="sp"></span>
          <button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn primary">${esc(submitLabel)}</button></div>
      </form></div>`;
    document.body.appendChild(ov);
    const form = ov.querySelector('form');
    const err = ov.querySelector('.err');
    const fechar = (r) => { ov.remove(); document.removeEventListener('keydown', onKey); resolve(r); };
    const onKey = (e) => { if (e.key === 'Escape') fechar(null); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) fechar(null); });
    ov.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => fechar(null)));
    (form.querySelector('input:not([type=checkbox]),textarea,select') || form).focus();
    if (onDelete) ov.querySelector('[data-del]').addEventListener('click', async () => {
      if (!confirm('Excluir este registro? Esta ação não pode ser desfeita.')) return;
      try { await onDelete(); fechar('deleted'); } catch (e) { err.textContent = msgErro(e); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const out = {};
      for (const f of fields) {
        const el = form.elements[f.name];
        if (f.type === 'checkbox') out[f.name] = el.checked;
        else {
          const raw = el.value.trim();
          if (f.required && !raw) { err.textContent = `Preencha: ${f.label}`; el.focus(); return; }
          out[f.name] = raw === '' ? null : (f.type === 'money' || f.type === 'number' ? Number(raw) : raw);
        }
      }
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try { const r = onSubmit ? await onSubmit(out) : out; fechar(r ?? out); }
      catch (e2) { err.textContent = msgErro(e2); btn.disabled = false; }
    });
  });
}

export function msgErro(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  if (/row-level security|permission denied|acesso negado/i.test(m)) return 'Sem permissão para esta ação.';
  if (/foreign key|violates/i.test(m)) return 'Este registro está ligado a outros dados e não pode ser alterado assim.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.';
  return m;
}
