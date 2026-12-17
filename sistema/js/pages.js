// Telas do sistema.
import * as db from './db.js';
import { CONFIG } from './config.js';
import {
  esc, brl, hoje, addDias, addMeses, difDias, dataBR, mesAno, situacaoCobranca, prazoBadge,
  linkWhatsApp, telefoneWa, preencherModelo, icon, toast, copiar, formModal, msgErro,
} from './util.js';
import { calcCaixa, kpiCaixa, ajustarCaixa, comoFechar } from './insights.js';

const SIT = [['a_fazer', 'A fazer'], ['em_andamento', 'Em andamento'], ['aguardando', 'Aguardando'], ['concluida', 'Concluída']];
const TIPO = [['providencia', 'Providência'], ['prazo', 'Prazo processual'], ['audiencia', 'Audiência'], ['aguardando', 'Aguardando terceiros']];
const PRIO = [['normal', 'Normal'], ['alta', 'Alta'], ['urgente', 'Urgente']];
const SETOR = [['operacional', 'Operacional'], ['administrativo', 'Administrativo'], ['comercial', 'Comercial'], ['financeiro', 'Financeiro']];
const ETAPA = [['novo', 'Novo contato'], ['contato', 'Em conversa'], ['reuniao', 'Reunião marcada'], ['proposta', 'Proposta enviada'], ['fechado', 'Fechado'], ['perdido', 'Perdido']];
const CAT_EMAIL = [['intimacao', 'Intimação / tribunal'], ['cliente', 'Cliente'], ['financeiro', 'Financeiro'], ['comercial', 'Comercial / novo contato'], ['administrativo', 'Administrativo'], ['outros', 'Outros']];
const rot = (lista, v) => (lista.find((x) => x[0] === v) || [, v || '—'])[1];
const optsMembros = (ctx) => [['', '— ninguém —'], ...ctx.membros.filter((m) => m.ativo).map((m) => [m.user_id, m.nome])];
const optsClientes = (cli, vazio = '— nenhum —') => [['', vazio], ...cli.filter((c) => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => [c.id, c.nome])];

function card(titulo, corpo, extra = '') {
  return `<section class="card"><header><h2>${titulo}</h2><span class="sp"></span>${extra}</header>${corpo}</section>`;
}
const vazio = (t) => `<div class="empty">${t}</div>`;
async function tentar(fn, ok) { try { await fn(); if (ok) toast(ok); return true; } catch (e) { toast(msgErro(e), true); return false; } }

// =====================================================================
// INÍCIO
// =====================================================================
export async function inicio(el, ctx) {
  const lanCx = await db.listar('lancamentos');
  const [tar, cob, cli, msgs, ems] = await Promise.all([
    db.listar('tarefas'), db.listar('cobrancas'), db.listar('clientes'),
    db.listar('mensagens_cobranca', { ordem: 'gerada_em', asc: false }), db.listar('emails'),
  ]);
  const h = hoje(); const mes = h.slice(0, 7);
  const cliMap = Object.fromEntries(cli.map((c) => [c.id, c]));
  const cobMap = Object.fromEntries(cob.map((c) => [c.id, c]));
  const abertas = tar.filter((t) => t.situacao !== 'concluida');
  const vencidos = abertas.filter((t) => t.prazo_final && t.prazo_final < h);
  const prox7 = abertas.filter((t) => t.prazo_final && t.prazo_final >= h && t.prazo_final <= addDias(h, 7));
  const semPrazoUrg = abertas.filter((t) => !t.prazo_final && t.prioridade === 'urgente');
  const cobAb = cob.filter((c) => !c.pago_em);
  const cobVenc = cobAb.filter((c) => c.vencimento < h);
  const aReceberMes = cobAb.filter((c) => c.vencimento.slice(0, 7) === mes);
  const recebidoMes = cob.filter((c) => c.pago_em && c.pago_em.slice(0, 7) === mes);
  const pend = msgs.filter((m) => !m.enviada_em && !m.descartada && cobMap[m.cobranca_id] && !cobMap[m.cobranca_id].pago_em);
  const soma = (a, f = 'valor') => a.reduce((s, x) => s + Number(x[f] || 0), 0);
  const anivs = cli.filter((c) => c.ativo && c.data_nascimento).map((c) => ({ c, d: diasAteAniv(c.data_nascimento, h) })).filter((x) => x.d <= 7).sort((a, b) => a.d - b.d);
  const emNovos = ems.filter((e) => e.situacao === 'novo');

  const prazos = [...vencidos, ...prox7].sort((a, b) => (a.prazo_final < b.prazo_final ? -1 : 1));
  el.innerHTML = `
  <div class="kpis">
    ${kpiCaixa(calcCaixa(ctx.cfg, cob, lanCx))}
    <a class="kpi ${vencidos.length ? 'bad' : ''}" href="#/operacional"><div class="lbl">Prazos vencidos</div><div class="val">${vencidos.length}</div><div class="sub">${prox7.length} vencem nos próximos 7 dias</div></a>
    <a class="kpi ${pend.length ? 'warn' : ''}" href="#/inicio" data-act="ir-msgs"><div class="lbl">Cobranças para enviar</div><div class="val">${pend.length}</div><div class="sub">mensagens prontas no WhatsApp</div></a>
    <a class="kpi ${cobVenc.length ? 'bad' : ''}" href="#/cobrancas?f=vencidas"><div class="lbl">Em atraso</div><div class="val">${brl(soma(cobVenc))}</div><div class="sub">${cobVenc.length} parcela(s) vencida(s)</div></a>
    <a class="kpi" href="#/cobrancas?f=mes"><div class="lbl">A receber em ${mesAno(h)}</div><div class="val">${brl(soma(aReceberMes))}</div><div class="sub">recebido no mês: ${brl(soma(recebidoMes, 'valor_pago'))}</div></a>
    <a class="kpi ${emNovos.length ? 'warn' : ''}" href="#/emails"><div class="lbl">E-mails para tratar</div><div class="val">${emNovos.length}</div><div class="sub">Gmail do escritório</div></a>
  </div>
  <div id="msgs">${card(`${icon('wa')} Mensagens de cobrança para enviar`, pend.length ? `<div class="list">${pend.map((m) => {
    const c = cobMap[m.cobranca_id]; const cl = cliMap[c.cliente_id] || {}; const s = situacaoCobranca(c, h);
    const tel = m.telefone || cl.telefone;
    return `<div class="li"><div class="grow">
      <div class="ttl">${esc(cl.nome)} <span class="badge ${s.cls}">${esc(s.label)}</span> <span class="badge">${m.tipo === 'vespera' ? 'Véspera' : m.tipo === 'dia' ? 'Dia do vencimento' : 'Atraso'}</span></div>
      <div class="small muted">${esc(c.descricao)}${c.parcela_num ? ` (${c.parcela_num}/${c.parcela_total})` : ''} · ${brl(c.valor)} · venc. ${dataBR(c.vencimento)}${tel ? '' : ' · <b>cliente sem telefone cadastrado</b>'}</div>
      <div class="msg">${esc(m.texto)}</div>
      <div class="acts">
        <a class="btn wa sm" href="${esc(linkWhatsApp(tel, m.texto))}" target="_blank" rel="noopener">${icon('wa')} Abrir no WhatsApp</a>
        <button class="btn sm" data-act="copiar" data-id="${m.id}">${icon('copy')} Copiar</button>
        <button class="btn sm" data-act="editar-msg" data-id="${m.id}">Editar texto</button>
        <button class="btn sm" data-act="enviada" data-id="${m.id}">${icon('check')} Marcar como enviada</button>
        <button class="btn ghost sm" data-act="descartar" data-id="${m.id}">Descartar</button>
        <button class="btn ghost sm" data-act="pagar" data-id="${c.id}">Cliente já pagou</button>
      </div></div></div>`;
  }).join('')}</div>` : vazio('Nenhuma mensagem pendente. As mensagens são preparadas todo dia às 7h: na véspera, no dia do vencimento e após o vencimento.'),
  `<button class="btn sm" data-act="gerar">${icon('refresh')} Gerar lembretes agora</button>`)}</div>
  <div class="grid2">
    ${card('Prazos vencidos e dos próximos 7 dias', prazos.length || semPrazoUrg.length ? `<div class="list">${[...prazos, ...semPrazoUrg].map((t) => `
      <div class="li click" data-act="tarefa" data-id="${t.id}" style="cursor:pointer"><div class="grow">
        <div class="ttl">${esc(t.titulo)}</div><div class="small muted">${esc(t.descricao || '')}</div>
        <div class="acts">${prazoBadge(t, h) || '<span class="badge bad">Urgente · sem prazo cadastrado</span>'} <span class="badge">${esc(rot(SETOR, t.setor))}</span>${t.responsavel ? ` <span class="badge">${esc(ctx.nomeMembro(t.responsavel))}</span>` : ''}</div>
      </div></div>`).join('')}</div>` : vazio('Nenhum prazo vencido ou para os próximos 7 dias.'), '<a class="btn sm" href="#/operacional">Ver quadro</a>')}
    ${card('Aniversários desta semana', anivs.length ? `<div class="list">${anivs.map(({ c, d }) => `
      <div class="li"><div class="grow"><div class="ttl">${esc(c.nome)}</div><div class="small muted">${d === 0 ? '<b>Hoje</b>' : d === 1 ? 'Amanhã' : `Em ${d} dias`} · ${dataBR(c.data_nascimento).slice(0, 5)}</div></div>
      ${d === 0 ? `<a class="btn wa sm" href="${esc(linkWhatsApp(c.telefone, preencherModelo(ctx.cfg.msg_aniversario, { nome: c.nome })))}" target="_blank" rel="noopener">${icon('wa')} Parabenizar</a>` : ''}</div>`).join('')}</div>` : vazio('Nenhum aniversário de cliente nos próximos 7 dias.'), '<a class="btn sm" href="#/aniversarios">Ver todos</a>')}
  </div>`;

  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act; const id = b.dataset.id;
    if (a === 'ir-msgs') { e.preventDefault(); document.getElementById('msgs').scrollIntoView({ behavior: 'smooth' }); }
    if (a === 'copiar') copiar(msgs.find((m) => m.id === id).texto);
    if (a === 'editar-msg') {
      const m = msgs.find((x) => x.id === id);
      const r = await formModal({ title: 'Editar mensagem', fields: [{ name: 'texto', label: 'Texto da mensagem', type: 'textarea', full: true, required: true }, { name: 'telefone', label: 'WhatsApp do cliente', type: 'tel', full: true }], values: { texto: m.texto, telefone: m.telefone || (cliMap[cobMap[m.cobranca_id].cliente_id] || {}).telefone },
        onSubmit: (v) => db.atualizar('mensagens_cobranca', id, v) });
      if (r) ctx.recarregar();
    }
    if (a === 'enviada' && await tentar(() => db.atualizar('mensagens_cobranca', id, { enviada_em: new Date().toISOString(), enviada_por: ctx.me.user_id }), 'Marcada como enviada')) ctx.recarregar();
    if (a === 'descartar' && await tentar(() => db.atualizar('mensagens_cobranca', id, { descartada: true }), 'Mensagem descartada')) ctx.recarregar();
    if (a === 'pagar') { if (await registrarPagamento(cob.find((c) => c.id === id), msgs)) ctx.recarregar(); }
    if (a === 'gerar') { b.disabled = true; await tentar(() => db.gerarLembretes(), 'Lembretes atualizados'); ctx.recarregar(); }
    if (a === 'tarefa') { if (await editarTarefa(ctx, tar.find((t) => t.id === id), cli)) ctx.recarregar(); }
  };
}

function diasAteAniv(nasc, h) {
  const ano = Number(h.slice(0, 4));
  let alvo = `${ano}-${nasc.slice(5, 10)}`;
  if (nasc.slice(5, 10) === '02-29' && !(ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0))) alvo = `${ano}-02-28`;
  let d = difDias(h, alvo);
  if (d < 0) d = difDias(h, `${ano + 1}-${nasc.slice(5, 10) === '02-29' ? '02-28' : nasc.slice(5, 10)}`);
  return d;
}

// =====================================================================
// QUADRO DE TAREFAS (Operacional, Administrativo, Comercial, Financeiro)
// =====================================================================
const filtrosQuadro = {};
export async function quadro(el, ctx, setor, { titulo = '', embutido = false } = {}) {
  const [todas, cli] = await Promise.all([db.listar('tarefas'), db.listar('clientes')]);
  const h = hoje();
  const f = filtrosQuadro[setor] ||= { q: '', resp: '', so: '' };
  let lista = todas.filter((t) => t.setor === setor);
  if (f.q) { const q = f.q.toLowerCase(); lista = lista.filter((t) => `${t.titulo} ${t.descricao || ''} ${t.processo_numero || ''}`.toLowerCase().includes(q)); }
  if (f.resp) lista = lista.filter((t) => (f.resp === '-' ? !t.responsavel : t.responsavel === f.resp));
  if (f.so === 'minhas') lista = lista.filter((t) => t.responsavel === ctx.me.user_id);
  if (f.so === 'prazo') lista = lista.filter((t) => t.prazo_final);
  if (f.so === 'urg') lista = lista.filter((t) => t.prioridade !== 'normal');
  const ordem = (a, b) => {
    const pa = a.prazo_final || '9999', pb = b.prazo_final || '9999';
    const pr = { urgente: 0, alta: 1, normal: 2 };
    return pa !== pb ? (pa < pb ? -1 : 1) : pr[a.prioridade] - pr[b.prioridade];
  };
  const cols = SIT.map(([k, lb]) => {
    let itens = lista.filter((t) => t.situacao === k).sort(ordem);
    let extra = '';
    if (k === 'concluida') {
      itens = itens.sort((a, b) => String(b.concluida_em || '').localeCompare(String(a.concluida_em || '')));
      if (itens.length > 15) { extra = `<div class="small muted" style="padding:0 4px">+${itens.length - 15} mais antigas</div>`; itens = itens.slice(0, 15); }
    }
    return `<div class="col" data-sit="${k}"><h3>${lb} <span class="n">${lista.filter((t) => t.situacao === k).length}</span></h3><div class="cards">
      ${itens.map((t) => `<div class="tcard ${t.situacao !== 'concluida' && t.prioridade === 'urgente' ? 'urg' : t.situacao !== 'concluida' && t.prioridade === 'alta' ? 'alta' : ''}" draggable="true" data-id="${t.id}" tabindex="0">
        <div class="tt">${esc(t.titulo)}</div>${t.descricao ? `<div class="ds">${esc(t.descricao)}</div>` : ''}
        <div class="ft">${prazoBadge(t, h)}${t.prioridade !== 'normal' && t.situacao !== 'concluida' ? `<span class="badge ${t.prioridade === 'urgente' ? 'bad' : 'warn'}">${rot(PRIO, t.prioridade)}</span>` : ''}${t.data_publicacao ? `<span class="badge">Pub. ${dataBR(t.data_publicacao)}</span>` : ''}${t.origem !== 'manual' ? `<span class="badge info">${t.origem === 'djen' ? 'DJEN' : 'Astrea'}</span>` : ''}${t.responsavel ? `<span class="badge acc">${esc(ctx.nomeMembro(t.responsavel))}</span>` : ''}</div>
      </div>`).join('')}${extra}</div></div>`;
  }).join('');
  el.innerHTML = `${embutido ? `<h2 style="font-size:15px;margin-top:6px">${esc(titulo)}</h2>` : ''}
    <div class="toolbar">
      <input class="search" type="search" placeholder="Buscar por cliente, assunto ou nº do processo" value="${esc(f.q)}" data-f="q" aria-label="Buscar">
      <select class="f" data-f="resp" aria-label="Responsável"><option value="">Todos os responsáveis</option><option value="-"${f.resp === '-' ? ' selected' : ''}>Sem responsável</option>${ctx.membros.map((m) => `<option value="${m.user_id}"${f.resp === m.user_id ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select>
      <div class="seg" role="group">${[['', 'Todas'], ['minhas', 'Minhas'], ['prazo', 'Com prazo'], ['urg', 'Alta/urgente']].map(([v, l]) => `<button data-so="${v}" class="${f.so === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="sp"></span><button class="btn primary" data-act="nova">${icon('plus')} Nova tarefa</button>
    </div>
    <div class="board">${cols}</div>
    <p class="small muted" style="margin:0">Arraste os cartões entre as colunas para mudar a situação. Clique num cartão para editar.</p>`;

  const rerender = () => quadro(el, ctx, setor, { titulo, embutido });
  el.querySelector('.search').oninput = debounce((e) => { f.q = e.target.value; rerender().then(() => { const s = el.querySelector('.search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }); }, 300);
  el.querySelector('[data-f=resp]').onchange = (e) => { f.resp = e.target.value; rerender(); };
  el.querySelectorAll('[data-so]').forEach((b) => (b.onclick = () => { f.so = b.dataset.so; rerender(); }));
  el.querySelector('[data-act=nova]').onclick = async () => { if (await editarTarefa(ctx, { setor }, cli)) rerender(); };
  el.querySelectorAll('.tcard').forEach((c) => {
    const abrir = async () => { if (await editarTarefa(ctx, todas.find((t) => t.id === c.dataset.id), cli)) rerender(); };
    c.onclick = abrir; c.onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
    c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', c.dataset.id); };
  });
  el.querySelectorAll('.col').forEach((col) => {
    col.ondragover = (e) => { e.preventDefault(); col.classList.add('drop'); };
    col.ondragleave = () => col.classList.remove('drop');
    col.ondrop = async (e) => {
      e.preventDefault(); col.classList.remove('drop');
      const id = e.dataTransfer.getData('text/plain'); const sit = col.dataset.sit;
      const t = todas.find((x) => x.id === id); if (!t || t.situacao === sit) return;
      if (await tentar(() => db.atualizar('tarefas', id, { situacao: sit, concluida_em: sit === 'concluida' ? new Date().toISOString() : null }), sit === 'concluida' ? 'Tarefa concluída' : 'Situação atualizada')) rerender();
    };
  });
}

export async function editarTarefa(ctx, t = {}, cli = []) {
  const novo = !t.id;
  const r = await formModal({
    title: novo ? 'Nova tarefa' : 'Editar tarefa',
    values: { setor: 'operacional', tipo: 'providencia', prioridade: 'normal', situacao: 'a_fazer', ...t },
    note: t.origem === 'djen' ? 'Criada a partir de publicação do DJEN. Confira o prazo calculado antes de marcar como conferido.' : '',
    fields: [
      { name: 'titulo', label: 'Título (partes / assunto)', required: true, full: true, placeholder: 'Ex.: Fulano x Banco' },
      { name: 'descricao', label: 'Próxima providência', type: 'textarea', full: true },
      { name: 'setor', label: 'Setor', type: 'select', options: SETOR },
      { name: 'tipo', label: 'Tipo', type: 'select', options: TIPO },
      { name: 'situacao', label: 'Situação', type: 'select', options: SIT },
      { name: 'prioridade', label: 'Prioridade', type: 'select', options: PRIO },
      { name: 'cliente_id', label: 'Cliente', type: 'select', options: optsClientes(cli) },
      { name: 'processo_numero', label: 'Nº do processo', placeholder: '0000000-00.0000.0.00.0000' },
      { name: 'data_publicacao', label: 'Data da publicação', type: 'date' },
      { name: 'prazo_final', label: 'Prazo final / data', type: 'date' },
      { name: 'prazo_hora', label: 'Horário (audiência)', type: 'time' },
      { name: 'responsavel', label: 'Responsável', type: 'select', options: optsMembros(ctx) },
      { name: 'prazo_conferido', label: 'Prazo conferido por um advogado', type: 'checkbox', full: true },
    ],
    onSubmit: async (v) => {
      v.concluida_em = v.situacao === 'concluida' ? (t.concluida_em || new Date().toISOString()) : null;
      return novo ? db.inserir('tarefas', v) : db.atualizar('tarefas', t.id, v);
    },
    onDelete: novo || ctx.me.papel !== 'socio' ? null : () => db.apagar('tarefas', t.id),
  });
  if (r) toast(r === 'deleted' ? 'Tarefa excluída' : 'Tarefa salva');
  return r;
}

// =====================================================================
// CLIENTES
// =====================================================================
let filtroCli = { q: '', ativos: true };
export async function clientes(el, ctx) {
  const [cli, cob] = await Promise.all([db.listar('clientes', { ordem: 'nome' }), db.listar('cobrancas')]);
  const h = hoje();
  let lista = cli.filter((c) => (filtroCli.ativos ? c.ativo : true));
  if (filtroCli.q) { const q = filtroCli.q.toLowerCase(); lista = lista.filter((c) => `${c.nome} ${c.telefone || ''} ${c.email || ''} ${c.area || ''}`.toLowerCase().includes(q)); }
  const porCli = {};
  for (const c of cob.filter((x) => !x.pago_em)) (porCli[c.cliente_id] ||= []).push(c);
  el.innerHTML = `
    <div class="toolbar"><input class="search" type="search" placeholder="Buscar cliente" value="${esc(filtroCli.q)}" aria-label="Buscar cliente">
      <label class="small"><input type="checkbox" data-f="ativos"${filtroCli.ativos ? ' checked' : ''}> Só ativos</label>
      <span class="sp"></span><span class="small muted">${lista.length} cliente(s)</span><button class="btn primary" data-act="novo">${icon('plus')} Novo cliente</button></div>
    <section class="card"><div class="tw"><table class="t"><thead><tr><th>Cliente</th><th>Área</th><th>WhatsApp</th><th class="num">Em aberto</th><th>Próximo vencimento</th><th>Aniversário</th><th></th></tr></thead><tbody>
    ${lista.map((c) => {
      const ab = (porCli[c.id] || []).sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
      const venc = ab.filter((x) => x.vencimento < h).length;
      return `<tr class="click" data-id="${c.id}"><td><b>${esc(c.nome)}</b>${c.ativo ? '' : ' <span class="badge">inativo</span>'}<div class="small muted">${esc(c.tipo)}${c.origem ? ' · ' + esc(c.origem) : ''}</div></td>
      <td>${esc(c.area || '—')}</td><td class="nowrap">${esc(c.telefone || '—')}</td>
      <td class="num">${ab.length ? brl(ab.reduce((s, x) => s + Number(x.valor), 0)) : '—'}${venc ? `<div><span class="badge bad">${venc} vencida(s)</span></div>` : ''}</td>
      <td class="nowrap">${ab[0] ? dataBR(ab[0].vencimento) : '—'}</td><td class="nowrap">${c.data_nascimento ? dataBR(c.data_nascimento).slice(0, 5) : '—'}</td>
      <td class="nowrap"><a class="btn sm" href="#/cobrancas?c=${c.id}" data-stop>Cobranças</a></td></tr>`;
    }).join('') || `<tr><td colspan="7">${vazio('Nenhum cliente encontrado.')}</td></tr>`}
    </tbody></table></div></section>`;
  el.querySelector('.search').oninput = debounce((e) => { filtroCli.q = e.target.value; clientes(el, ctx).then(() => { const s = el.querySelector('.search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }); }, 300);
  el.querySelector('[data-f=ativos]').onchange = (e) => { filtroCli.ativos = e.target.checked; clientes(el, ctx); };
  el.onclick = async (e) => {
    if (e.target.closest('[data-stop]')) return;
    if (e.target.closest('[data-act=novo]')) { if (await editarCliente(ctx, {})) clientes(el, ctx); return; }
    const tr = e.target.closest('tr[data-id]');
    if (tr && await editarCliente(ctx, cli.find((c) => c.id === tr.dataset.id))) clientes(el, ctx);
  };
}

export async function editarCliente(ctx, c = {}) {
  const novo = !c.id;
  const r = await formModal({
    title: novo ? 'Novo cliente' : 'Editar cliente',
    values: { tipo: 'PF', ativo: true, ...c },
    fields: [
      { name: 'nome', label: 'Nome completo / razão social', required: true, full: true },
      { name: 'tipo', label: 'Tipo', type: 'select', options: [['PF', 'Pessoa física'], ['PJ', 'Pessoa jurídica']] },
      { name: 'documento', label: 'CPF / CNPJ', hint: 'Usado na nota fiscal' },
      { name: 'telefone', label: 'WhatsApp (com DDD)', type: 'tel', placeholder: '(61) 90000-0000' },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'data_nascimento', label: 'Data de nascimento', type: 'date' },
      { name: 'area', label: 'Área', placeholder: 'Cível, família, condominial…' },
      { name: 'origem', label: 'Como chegou', placeholder: 'Indicação, Instagram, Google…' },
      { name: 'responsavel', label: 'Sócio responsável', type: 'select', options: optsMembros(ctx) },
      { name: 'endereco', label: 'Endereço', full: true },
      { name: 'astrea_ref', label: 'Referência no Astrea', hint: 'Opcional: nome ou código usado no Astrea' },
      { name: 'observacoes', label: 'Observações', type: 'textarea', full: true },
      { name: 'ativo', label: 'Cliente ativo', type: 'checkbox', full: true },
    ],
    onSubmit: (v) => (novo ? db.inserir('clientes', v) : db.atualizar('clientes', c.id, v)),
    onDelete: novo || ctx.me.papel !== 'socio' ? null : () => db.apagar('clientes', c.id),
  });
  if (r) toast(r === 'deleted' ? 'Cliente excluído' : 'Cliente salvo');
  return r;
}

// =====================================================================
// COBRANÇAS
// =====================================================================
let filtroCob = { f: 'abertas', q: '' };
export async function cobrancas(el, ctx, params) {
  if (params.f) filtroCob.f = params.f;
  const [cob, cli, msgs] = await Promise.all([db.listar('cobrancas', { ordem: 'vencimento' }), db.listar('clientes'), db.listar('mensagens_cobranca')]);
  const h = hoje(); const mes = h.slice(0, 7);
  const cliMap = Object.fromEntries(cli.map((c) => [c.id, c]));
  const soma = (a, f = 'valor') => a.reduce((s, x) => s + Number(x[f] || 0), 0);
  const ab = cob.filter((c) => !c.pago_em);
  const k = {
    aberto: soma(ab), venc: ab.filter((c) => c.vencimento < h), mesAb: ab.filter((c) => c.vencimento.slice(0, 7) === mes),
    receb: cob.filter((c) => c.pago_em && c.pago_em.slice(0, 7) === mes), semNf: cob.filter((c) => c.pago_em && !c.nf_emitida),
  };
  let lista = cob;
  const F = {
    abertas: (c) => !c.pago_em, vencidas: (c) => !c.pago_em && c.vencimento < h, mes: (c) => c.vencimento.slice(0, 7) === mes || (c.pago_em || '').slice(0, 7) === mes,
    pagas: (c) => !!c.pago_em, semnf: (c) => c.pago_em && !c.nf_emitida, todas: () => true,
  };
  lista = lista.filter(F[filtroCob.f] || F.abertas);
  if (params.c) lista = lista.filter((c) => c.cliente_id === params.c);
  if (filtroCob.q) { const q = filtroCob.q.toLowerCase(); lista = lista.filter((c) => `${(cliMap[c.cliente_id] || {}).nome} ${c.descricao}`.toLowerCase().includes(q)); }
  if (filtroCob.f === 'pagas') lista.sort((a, b) => (a.pago_em < b.pago_em ? 1 : -1));

  el.innerHTML = `
  <div class="kpis">
    <div class="kpi"><div class="lbl">Total em aberto</div><div class="val">${brl(k.aberto)}</div><div class="sub">${ab.length} parcela(s)</div></div>
    <div class="kpi ${k.venc.length ? 'bad' : ''}"><div class="lbl">Vencidas</div><div class="val">${brl(soma(k.venc))}</div><div class="sub">${k.venc.length} parcela(s)</div></div>
    <div class="kpi"><div class="lbl">A receber em ${mesAno(h)}</div><div class="val">${brl(soma(k.mesAb))}</div><div class="sub">${k.mesAb.length} parcela(s)</div></div>
    <div class="kpi ok"><div class="lbl">Recebido em ${mesAno(h)}</div><div class="val">${brl(soma(k.receb, 'valor_pago'))}</div><div class="sub">${k.receb.length} pagamento(s)</div></div>
    <div class="kpi ${k.semNf.length ? 'warn' : ''}"><div class="lbl">Pagas sem nota fiscal</div><div class="val">${k.semNf.length}</div><div class="sub">${brl(soma(k.semNf, 'valor_pago'))}</div></div>
  </div>
  <div class="toolbar">
    <div class="seg" role="group">${[['abertas', 'Em aberto'], ['vencidas', 'Vencidas'], ['mes', 'Este mês'], ['pagas', 'Pagas'], ['semnf', 'Sem NF'], ['todas', 'Todas']].map(([v, l]) => `<button data-f="${v}" class="${filtroCob.f === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <input class="search" type="search" placeholder="Buscar cliente ou descrição" value="${esc(filtroCob.q)}" aria-label="Buscar">
    ${params.c ? `<span class="badge acc">Cliente: ${esc((cliMap[params.c] || {}).nome)} <a href="#/cobrancas" aria-label="Limpar filtro">×</a></span>` : ''}
    <span class="sp"></span><button class="btn primary" data-act="nova">${icon('plus')} Nova cobrança</button>
  </div>
  <section class="card"><div class="tw"><table class="t"><thead><tr><th>Vencimento</th><th>Cliente</th><th>Descrição</th><th class="num">Valor</th><th>Situação</th><th>Nota fiscal</th><th></th></tr></thead><tbody>
  ${lista.map((c) => {
    const s = situacaoCobranca(c, h); const cl = cliMap[c.cliente_id] || {};
    return `<tr><td class="nowrap">${dataBR(c.vencimento)}</td><td><b>${esc(cl.nome)}</b></td>
      <td>${esc(c.descricao)}${c.parcela_num ? ` <span class="muted">(${c.parcela_num}/${c.parcela_total})</span>` : ''}</td>
      <td class="num nowrap">${brl(c.valor)}${c.pago_em && Number(c.valor_pago) !== Number(c.valor) ? `<div class="small muted">pago ${brl(c.valor_pago)}</div>` : ''}</td>
      <td><span class="badge ${s.cls}">${esc(s.label)}</span>${c.pago_em ? `<div class="small muted">em ${dataBR(c.pago_em)}${c.forma_pagamento ? ' · ' + esc(c.forma_pagamento) : ''}</div>` : ''}</td>
      <td>${c.nf_emitida ? `<span class="badge ok">Emitida${c.nf_numero ? ' nº ' + esc(c.nf_numero) : ''}</span>` : c.pago_em ? '<span class="badge warn">Pendente</span>' : '<span class="muted small">—</span>'}</td>
      <td class="nowrap">${c.pago_em ? `<button class="btn sm" data-act="nf" data-id="${c.id}">Nota fiscal</button>` : `<button class="btn sm primary" data-act="pagar" data-id="${c.id}">${icon('check')} Registrar pagamento</button>`}
        ${!c.pago_em ? `<a class="btn wa sm" title="Abrir WhatsApp com mensagem de cobrança" href="${esc(linkWhatsApp(cl.telefone, mensagemAvulsa(ctx, c, cl, h)))}" target="_blank" rel="noopener">${icon('wa')}</a>` : ''}
        <button class="btn sm ghost" data-act="editar" data-id="${c.id}">Editar</button></td></tr>`;
  }).join('') || `<tr><td colspan="7">${vazio('Nenhuma cobrança neste filtro.')}</td></tr>`}
  </tbody></table></div></section>`;

  const re = () => cobrancas(el, ctx, { c: params.c });
  el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtroCob.f = b.dataset.f; re(); }));
  el.querySelector('.search').oninput = debounce((e) => { filtroCob.q = e.target.value; re().then(() => { const s = el.querySelector('.search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }); }, 300);
  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = cob.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === 'nova' && await novaCobranca(ctx, cli, params.c)) re();
    if (b.dataset.act === 'pagar' && await registrarPagamento(c, msgs)) re();
    if (b.dataset.act === 'nf' && await notaFiscal(c)) re();
    if (b.dataset.act === 'editar' && await editarCobranca(ctx, c, cli)) re();
  };
}

function mensagemAvulsa(ctx, c, cl, h) {
  const s = situacaoCobranca(c, h);
  const tipo = s.key === 'vencida' ? 'atraso' : s.key === 'hoje' ? 'dia' : 'vespera';
  const desc = c.descricao + (c.parcela_num ? ` (${c.parcela_num}/${c.parcela_total})` : '');
  if (tipo === 'vespera' && s.key !== 'amanha') return `Olá, ${String(cl.nome || '').split(' ')[0]}! Passando para lembrar da parcela de ${desc}, no valor de ${brl(c.valor)}, com vencimento em ${dataBR(c.vencimento)}. Santos & Araujo Advocacia`;
  return preencherModelo(ctx.cfg['msg_' + tipo], { nome: cl.nome, descricao: desc, valor: c.valor, vencimento: c.vencimento, dias: s.dias || 0 });
}

async function novaCobranca(ctx, cli, clienteId) {
  if (!cli.filter((c) => c.ativo).length) { toast('Cadastre o cliente primeiro', true); return null; }
  const r = await formModal({
    title: 'Nova cobrança',
    values: { cliente_id: clienteId || '', parcelas: 1, vencimento: hoje() },
    note: 'Para parcelamento, informe o número de parcelas: elas são criadas mês a mês a partir do 1º vencimento, todas com o mesmo valor.',
    fields: [
      { name: 'cliente_id', label: 'Cliente', type: 'select', options: optsClientes(cli, '— escolha —'), required: true, full: true },
      { name: 'descricao', label: 'Descrição', required: true, full: true, placeholder: 'Honorários contratuais' },
      { name: 'valor', label: 'Valor de cada parcela (R$)', type: 'money', required: true },
      { name: 'vencimento', label: '1º vencimento', type: 'date', required: true },
      { name: 'parcelas', label: 'Nº de parcelas', type: 'number', required: true },
      { name: 'primeira', label: 'Começa na parcela nº', type: 'number', hint: 'Use se já houver parcelas anteriores (ex.: 3)' },
      { name: 'observacoes', label: 'Observações', type: 'textarea', full: true },
    ],
    onSubmit: async (v) => {
      const n = Math.max(1, Math.min(120, Number(v.parcelas) || 1));
      const ini = Math.max(1, Number(v.primeira) || 1);
      const tot = n > 1 || v.primeira ? ini + n - 1 : null;
      const rows = Array.from({ length: n }, (_, i) => ({
        cliente_id: v.cliente_id, descricao: v.descricao, valor: v.valor, vencimento: addMeses(v.vencimento, i),
        parcela_num: tot ? ini + i : null, parcela_total: tot, observacoes: v.observacoes,
      }));
      return db.inserir('cobrancas', rows);
    },
  });
  if (r) toast('Cobrança criada');
  return r;
}

export async function registrarPagamento(c, msgs = []) {
  const r = await formModal({
    title: 'Registrar pagamento',
    values: { pago_em: hoje(), valor_pago: c.valor, nf_emitida: false },
    note: `${esc(c.descricao)}${c.parcela_num ? ` (${c.parcela_num}/${c.parcela_total})` : ''} · ${brl(c.valor)} · venc. ${dataBR(c.vencimento)}. Lembre de registrar também no Astrea.`,
    fields: [
      { name: 'pago_em', label: 'Data do pagamento', type: 'date', required: true },
      { name: 'valor_pago', label: 'Valor recebido (R$)', type: 'money', required: true },
      { name: 'forma_pagamento', label: 'Forma', type: 'select', options: [['Pix', 'Pix'], ['Transferência', 'Transferência'], ['Boleto', 'Boleto'], ['Dinheiro', 'Dinheiro'], ['Cartão', 'Cartão'], ['Outro', 'Outro']] },
      { name: 'nf_emitida', label: 'Nota fiscal já emitida', type: 'checkbox' },
      { name: 'nf_numero', label: 'Nº da nota fiscal' },
      { name: 'nf_data', label: 'Data da nota fiscal', type: 'date' },
    ],
    onSubmit: async (v) => {
      await db.atualizar('cobrancas', c.id, v);
      for (const m of msgs.filter((x) => x.cobranca_id === c.id && !x.enviada_em && !x.descartada)) await db.atualizar('mensagens_cobranca', m.id, { descartada: true });
      return true;
    },
  });
  if (r) toast('Pagamento registrado');
  return r;
}

async function notaFiscal(c) {
  const r = await formModal({
    title: 'Nota fiscal', values: { ...c, nf_emitida: true, nf_data: c.nf_data || hoje() },
    fields: [
      { name: 'nf_emitida', label: 'Nota fiscal emitida', type: 'checkbox', full: true },
      { name: 'nf_numero', label: 'Nº da nota fiscal' },
      { name: 'nf_data', label: 'Data de emissão', type: 'date' },
    ],
    onSubmit: (v) => db.atualizar('cobrancas', c.id, v),
  });
  if (r) toast('Nota fiscal atualizada');
  return r;
}

async function editarCobranca(ctx, c, cli) {
  const r = await formModal({
    title: 'Editar cobrança', values: c,
    fields: [
      { name: 'cliente_id', label: 'Cliente', type: 'select', options: optsClientes(cli, '— escolha —'), required: true, full: true },
      { name: 'descricao', label: 'Descrição', required: true, full: true },
      { name: 'valor', label: 'Valor (R$)', type: 'money', required: true },
      { name: 'vencimento', label: 'Vencimento', type: 'date', required: true },
      { name: 'parcela_num', label: 'Parcela nº', type: 'number' },
      { name: 'parcela_total', label: 'Total de parcelas', type: 'number' },
      { name: 'pago_em', label: 'Pago em', type: 'date', hint: 'Deixe vazio se ainda não foi pago' },
      { name: 'valor_pago', label: 'Valor pago (R$)', type: 'money' },
      { name: 'forma_pagamento', label: 'Forma de pagamento' },
      { name: 'nf_emitida', label: 'Nota fiscal emitida', type: 'checkbox' },
      { name: 'nf_numero', label: 'Nº da nota fiscal' },
      { name: 'nf_data', label: 'Data da nota fiscal', type: 'date' },
      { name: 'astrea_ref', label: 'Referência no Astrea' },
      { name: 'observacoes', label: 'Observações', type: 'textarea', full: true },
    ],
    onSubmit: (v) => db.atualizar('cobrancas', c.id, v),
    onDelete: ctx.me.papel === 'socio' ? () => db.apagar('cobrancas', c.id) : null,
  });
  if (r) toast(r === 'deleted' ? 'Cobrança excluída' : 'Cobrança salva');
  return r;
}

// =====================================================================
// FINANCEIRO
// =====================================================================
let mesFin = null;
export async function financeiro(el, ctx) {
  const h = hoje(); mesFin ||= h.slice(0, 7);
  const [cob, lan, cli] = await Promise.all([db.listar('cobrancas'), db.listar('lancamentos', { ordem: 'data' }), db.listar('clientes')]);
  const cliMap = Object.fromEntries(cli.map((c) => [c.id, c.nome]));
  const noMes = (d) => (d || '').slice(0, 7) === mesFin;
  const soma = (a, f = 'valor') => a.reduce((s, x) => s + Number(x[f] || 0), 0);
  const recCob = cob.filter((c) => c.pago_em && noMes(c.pago_em));
  const aRec = cob.filter((c) => !c.pago_em && noMes(c.vencimento));
  const lm = lan.filter((l) => noMes(l.data));
  const recLan = lm.filter((l) => l.tipo === 'receita');
  const desp = lm.filter((l) => l.tipo === 'despesa');
  const entradas = soma(recCob, 'valor_pago') + soma(recLan.filter((l) => l.realizado));
  const saidas = soma(desp.filter((l) => l.realizado));
  const prevE = entradas + soma(aRec) + soma(recLan.filter((l) => !l.realizado));
  const prevS = saidas + soma(desp.filter((l) => !l.realizado));
  const cats = {};
  desp.forEach((d) => { cats[d.categoria || 'Sem categoria'] = (cats[d.categoria || 'Sem categoria'] || 0) + Number(d.valor); });
  const cx = calcCaixa(ctx.cfg, cob, lan);
  el.innerHTML = `
  <div class="toolbar"><div class="seg"><button data-m="-1" aria-label="Mês anterior">‹</button><button class="on" style="min-width:110px">${mesAno(mesFin + '-01')}</button><button data-m="1" aria-label="Próximo mês">›</button></div>
    <span class="small muted">Recebimentos das cobranças entram automaticamente. Os lançamentos do Astrea vêm sozinhos todo dia.</span>
    <span class="sp"></span><button class="btn" data-act="caixa">Ajustar saldo do caixa</button><button class="btn" data-act="novo" data-tipo="despesa">${icon('plus')} Despesa</button><button class="btn primary" data-act="novo" data-tipo="receita">${icon('plus')} Receita</button></div>
  <div class="kpis">
    ${kpiCaixa(cx)}
    <div class="kpi ok"><div class="lbl">Entradas realizadas</div><div class="val">${brl(entradas)}</div><div class="sub">previsto no mês: ${brl(prevE)}</div></div>
    <div class="kpi bad"><div class="lbl">Saídas realizadas</div><div class="val">${brl(saidas)}</div><div class="sub">previsto no mês: ${brl(prevS)}</div></div>
    <div class="kpi ${entradas - saidas < 0 ? 'bad' : 'ok'}"><div class="lbl">Resultado realizado</div><div class="val">${brl(entradas - saidas)}</div><div class="sub">previsto: ${brl(prevE - prevS)}</div></div>
    <div class="kpi"><div class="lbl">Cobranças a receber no mês</div><div class="val">${brl(soma(aRec))}</div><div class="sub">${aRec.length} parcela(s)</div></div>
  </div>
  <div class="grid2">
    ${card('Lançamentos do mês', `<div class="tw"><table class="t"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th></th></tr></thead><tbody>
      ${[...recCob.map((c) => ({ data: c.pago_em, descricao: `${cliMap[c.cliente_id] || ''} · ${c.descricao}`, categoria: 'Honorários (cobrança)', valor: c.valor_pago, tipo: 'receita', realizado: true, _cob: true })), ...lm]
        .sort((a, b) => (a.data < b.data ? -1 : 1)).map((l) => `<tr ${l._cob ? '' : `class="click" data-id="${l.id}"`}><td class="nowrap">${dataBR(l.data)}</td><td>${esc(l.descricao)}${l.origem === 'astrea' ? ' <span class="badge info">Astrea</span>' : ''}</td><td>${esc(l.categoria || '—')}</td>
        <td class="num nowrap" style="color:var(--${l.tipo === 'receita' ? 'ok' : 'bad'})">${l.tipo === 'despesa' ? '−' : ''}${brl(l.valor)}</td><td>${l.realizado ? '' : '<span class="badge">previsto</span>'}</td></tr>`).join('') || `<tr><td colspan="5">${vazio('Nenhum lançamento neste mês.')}</td></tr>`}
      </tbody></table></div>`)}
    ${card('Despesas por categoria', Object.keys(cats).length ? `<div class="tw"><table class="t"><tbody>${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${brl(v)}</td></tr>`).join('')}</tbody></table></div>` : vazio('Sem despesas lançadas neste mês.'), `<a class="btn sm" href="${esc(CONFIG.painelUrl)}" target="_blank" rel="noopener">Painel mensal (Astrea)</a>`)}
  </div>
  <div id="qfin"></div>`;
  el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { const x = addMeses(`${mesFin}-01`, Number(b.dataset.m)); mesFin = x.slice(0, 7); financeiro(el, ctx); }));
  el.onclick = async (e) => {
    if (e.target.closest('[data-act=caixa]')) { if (await ajustarCaixa(ctx, cx)) ctx.recarregar(); return; }
    const b = e.target.closest('[data-act=novo]');
    if (b) { if (await editarLancamento(ctx, { tipo: b.dataset.tipo, data: mesFin === h.slice(0, 7) ? h : `${mesFin}-01` }, cli)) financeiro(el, ctx); return; }
    const tr = e.target.closest('tr[data-id]');
    if (tr && await editarLancamento(ctx, lan.find((l) => l.id === tr.dataset.id), cli)) financeiro(el, ctx);
  };
  await quadro(el.querySelector('#qfin'), ctx, 'financeiro', { titulo: 'Tarefas do financeiro', embutido: true });
}

async function editarLancamento(ctx, l, cli) {
  const novo = !l.id;
  const r = await formModal({
    title: `${novo ? 'Nova' : 'Editar'} ${l.tipo === 'receita' ? 'receita' : 'despesa'}`, values: l,
    fields: [
      { name: 'descricao', label: 'Descrição', required: true, full: true },
      { name: 'valor', label: 'Valor (R$)', type: 'money', required: true },
      { name: 'data', label: 'Data', type: 'date', required: true },
      { name: 'categoria', label: 'Categoria', placeholder: l.tipo === 'despesa' ? 'Impostos, condomínio, pró-labore…' : 'Honorários, sucumbência…' },
      { name: 'cliente_id', label: 'Cliente (opcional)', type: 'select', options: optsClientes(cli) },
      { name: 'realizado', label: l.tipo === 'despesa' ? 'Já foi pago' : 'Já foi recebido', type: 'checkbox', full: true },
      { name: 'observacoes', label: 'Observações', type: 'textarea', full: true },
    ],
    onSubmit: (v) => (novo ? db.inserir('lancamentos', { ...v, tipo: l.tipo }) : db.atualizar('lancamentos', l.id, v)),
    onDelete: novo || ctx.me.papel !== 'socio' ? null : () => db.apagar('lancamentos', l.id),
  });
  if (r) toast(r === 'deleted' ? 'Lançamento excluído' : 'Lançamento salvo');
  return r;
}

// =====================================================================
// COMERCIAL / CRM
// =====================================================================
export async function comercial(el, ctx) {
  const [leads, cli] = await Promise.all([db.listar('leads', { ordem: 'proximo_contato' }), db.listar('clientes')]);
  const h = hoje();
  const ativos = leads.filter((l) => !['fechado', 'perdido'].includes(l.etapa));
  const fechMes = leads.filter((l) => l.etapa === 'fechado' && (l.atualizado_em || l.criado_em || '').slice(0, 7) === h.slice(0, 7));
  el.innerHTML = `
  <div class="kpis">
    <div class="kpi"><div class="lbl">Oportunidades em aberto</div><div class="val">${ativos.length}</div><div class="sub">${brl(ativos.reduce((s, l) => s + Number(l.valor_estimado || 0), 0))} estimados</div></div>
    <div class="kpi ${ativos.filter((l) => l.proximo_contato && l.proximo_contato <= h).length ? 'warn' : ''}"><div class="lbl">Retornos para hoje ou atrasados</div><div class="val">${ativos.filter((l) => l.proximo_contato && l.proximo_contato <= h).length}</div><div class="sub">próximo contato vencido</div></div>
    <div class="kpi ok"><div class="lbl">Fechados no mês</div><div class="val">${fechMes.length}</div><div class="sub">${brl(fechMes.reduce((s, l) => s + Number(l.valor_estimado || 0), 0))}</div></div>
  </div>
  <div class="toolbar"><h2 style="font-size:15px">Funil de clientes (CRM)</h2><span class="sp"></span><button class="btn primary" data-act="novo">${icon('plus')} Novo contato</button></div>
  <div class="pipe">${ETAPA.map(([k, lb]) => {
    const it = leads.filter((l) => l.etapa === k);
    return `<div class="col"><h3>${lb} <span class="n">${it.length}</span></h3><div class="cards">${it.map((l) => `
      <div class="tcard" data-id="${l.id}" tabindex="0"><div class="tt">${esc(l.nome)}</div>
      <div class="ds">${esc([l.area, l.origem].filter(Boolean).join(' · '))}</div>
      <div class="ft">${l.valor_estimado ? `<span class="badge acc">${brl(l.valor_estimado)}</span>` : ''}${l.proximo_contato && !['fechado', 'perdido'].includes(k) ? `<span class="badge ${l.proximo_contato < h ? 'bad' : l.proximo_contato === h ? 'warn' : 'info'}">Retorno ${dataBR(l.proximo_contato)}</span>` : ''}${l.cliente_id ? '<span class="badge ok">virou cliente</span>' : ''}</div>${k === 'fechado' ? '' : `<button class="btn sm" data-act="fechar" data-id="${l.id}">${icon('bulb')} Como fechar</button>`}</div>`).join('')}</div></div>`;
  }).join('')}</div>
  <div id="qcom"></div>`;
  el.onclick = async (e) => {
    if (e.target.closest('[data-act=novo]')) { if (await editarLead(ctx, {}, cli)) comercial(el, ctx); return; }
    const cf = e.target.closest('[data-act=fechar]');
    if (cf) { comoFechar(leads.find((l) => l.id === cf.dataset.id), ctx, () => ctx.recarregar()); return; }
    const c = e.target.closest('.pipe .tcard');
    if (c && await editarLead(ctx, leads.find((l) => l.id === c.dataset.id), cli)) comercial(el, ctx);
  };
  await quadro(el.querySelector('#qcom'), ctx, 'comercial', { titulo: 'Tarefas do comercial e marketing', embutido: true });
}

async function editarLead(ctx, l, cli) {
  const novo = !l.id;
  const r = await formModal({
    title: novo ? 'Novo contato' : 'Editar contato', values: { etapa: 'novo', ...l },
    note: novo ? '' : 'Ao mudar para "Fechado", o contato pode virar cliente automaticamente (marque a opção abaixo).',
    fields: [
      { name: 'nome', label: 'Nome', required: true, full: true },
      { name: 'telefone', label: 'WhatsApp', type: 'tel' },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'origem', label: 'Origem', placeholder: 'Instagram, indicação…' },
      { name: 'area', label: 'Área / assunto' },
      { name: 'etapa', label: 'Etapa', type: 'select', options: ETAPA },
      { name: 'valor_estimado', label: 'Honorários estimados (R$)', type: 'money' },
      { name: 'ultimo_contato', label: 'Último contato', type: 'date' },
      { name: 'proximo_contato', label: 'Próximo contato', type: 'date' },
      { name: 'responsavel', label: 'Responsável', type: 'select', options: optsMembros(ctx) },
      { name: 'observacoes', label: 'Observações', type: 'textarea', full: true },
      ...(l.cliente_id ? [] : [{ name: '_virar', label: 'Cadastrar como cliente agora', type: 'checkbox', full: true }]),
    ],
    onSubmit: async (v) => {
      const virar = v._virar; delete v._virar;
      let reg = novo ? await db.inserir('leads', v) : await db.atualizar('leads', l.id, v);
      if (virar) {
        const c = await db.inserir('clientes', { nome: v.nome, telefone: v.telefone, email: v.email, origem: v.origem, area: v.area, responsavel: v.responsavel, observacoes: v.observacoes });
        reg = await db.atualizar('leads', reg.id, { cliente_id: c.id, etapa: 'fechado' });
        toast('Cliente cadastrado');
      }
      return reg;
    },
    onDelete: novo || ctx.me.papel !== 'socio' ? null : () => db.apagar('leads', l.id),
  });
  void cli;
  return r;
}

// =====================================================================
// ANIVERSÁRIOS
// =====================================================================
export async function aniversarios(el, ctx) {
  const cli = (await db.listar('clientes')).filter((c) => c.ativo);
  const h = hoje();
  const com = cli.filter((c) => c.data_nascimento).map((c) => ({ c, d: diasAteAniv(c.data_nascimento, h) })).sort((a, b) => a.d - b.d);
  const sem = cli.filter((c) => !c.data_nascimento);
  el.innerHTML = `
  ${card('Próximos aniversários', com.length ? `<div class="list">${com.map(({ c, d }) => {
    const idade = Number(h.slice(0, 4)) - Number(c.data_nascimento.slice(0, 4)) + (d > 0 && addDias(h, d).slice(0, 4) !== h.slice(0, 4) ? 1 : 0);
    const msg = preencherModelo(ctx.cfg.msg_aniversario, { nome: c.nome });
    return `<div class="li"><div class="grow"><div class="ttl">${esc(c.nome)} ${d === 0 ? '<span class="badge acc">Hoje</span>' : ''}</div>
      <div class="small muted">${dataBR(c.data_nascimento).slice(0, 5)} · ${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`}${c.data_nascimento.slice(0, 4) > '1900' ? ` · faz ${idade} anos` : ''}${c.telefone ? '' : ' · sem WhatsApp cadastrado'}</div></div>
      <a class="btn ${d === 0 ? 'wa' : ''} sm" href="${esc(linkWhatsApp(c.telefone, msg))}" target="_blank" rel="noopener">${icon('wa')} Mensagem</a></div>`;
  }).join('')}</div>` : vazio('Nenhum cliente com data de nascimento cadastrada.'))}
  ${sem.length ? card(`Clientes sem data de nascimento (${sem.length})`, `<div class="body small muted">${sem.map((c) => esc(c.nome)).join(' · ')}</div>`, '<a class="btn sm" href="#/clientes">Completar cadastros</a>') : ''}`;
}

// =====================================================================
// PUBLICAÇÕES (DJEN)
// =====================================================================
export async function publicacoes(el, ctx) {
  const [pubs, cli] = await Promise.all([db.listar('publicacoes', { ordem: 'data_disponibilizacao', asc: false }), db.listar('clientes')]);
  const novas = pubs.filter((p) => p.situacao === 'nova');
  el.innerHTML = `
  ${card('Publicações do diário', pubs.length ? `<div class="list">${pubs.map((p) => `
    <div class="li"><div class="grow"><div class="ttl">${esc(p.processo_numero || 'Sem nº')} <span class="badge">${esc(p.tribunal || '')}</span> ${p.situacao === 'nova' ? '<span class="badge warn">Nova</span>' : p.situacao === 'tratada' ? '<span class="badge ok">Tarefa criada</span>' : '<span class="badge">Sem prazo</span>'}</div>
      <div class="small muted">Disponibilizada ${dataBR(p.data_disponibilizacao)} · publicada ${dataBR(p.data_publicacao)} · ${esc(p.tipo_comunicacao || '')} · ${esc(p.orgao || '')}</div>
      ${p.prazo_final ? `<div class="acts"><span class="badge ${p.prazo_conferido ? 'info' : 'warn'}">Prazo calculado: ${p.prazo_dias} dias ${p.contagem === 'uteis' ? 'úteis' : 'corridos'} → ${dataBR(p.prazo_final)}${p.prazo_conferido ? '' : ' · conferir'}</span></div>` : ''}
      <div class="msg">${esc((p.texto || '').slice(0, 900))}${(p.texto || '').length > 900 ? '…' : ''}</div>
      ${p.situacao === 'nova' ? `<div class="acts"><button class="btn primary sm" data-act="tarefa" data-id="${p.id}">Criar tarefa</button><button class="btn ghost sm" data-act="semprazo" data-id="${p.id}">Não gera prazo</button></div>` : ''}
    </div></div>`).join('')}</div>` : `<div class="placeholder"><h2>Ainda não há publicações importadas</h2>
      <p class="muted">Na etapa 3, uma rotina automática consulta todo dia de manhã o DJEN (Diário de Justiça Eletrônico Nacional) pelas OABs do escritório e:</p>
      <ul><li>registra cada publicação aqui, sem repetir;</li><li>calcula o prazo final (dias úteis e feriados do tribunal) e marca como "conferir";</li><li>cria a tarefa no quadro Operacional e avisa os sócios.</li></ul></div>`, novas.length ? `<span class="badge warn">${novas.length} nova(s)</span>` : '')}`;
  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const p = pubs.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === 'semprazo' && await tentar(() => db.atualizar('publicacoes', p.id, { situacao: 'sem_prazo' }), 'Marcada como sem prazo')) publicacoes(el, ctx);
    if (b.dataset.act === 'tarefa') {
      const t = await editarTarefa(ctx, { setor: 'operacional', tipo: 'prazo', origem: 'djen', titulo: p.processo_numero || 'Publicação', descricao: `${p.tipo_comunicacao || 'Publicação'}: `, processo_numero: p.processo_numero, data_publicacao: p.data_publicacao, prazo_final: p.prazo_final, publicacao_id: p.id }, cli);
      if (t && t !== 'deleted') { await tentar(() => db.atualizar('publicacoes', p.id, { situacao: 'tratada', tarefa_id: t.id })); publicacoes(el, ctx); }
    }
  };
}

// =====================================================================
// E-MAILS (Gmail do escritório)
// =====================================================================
let filtroEm = 'novo';
const linkGmail = (ctx, destino) => `https://mail.google.com/mail/${ctx.cfg.gmail_conta ? '?authuser=' + encodeURIComponent(ctx.cfg.gmail_conta) : ''}${destino}`;
export async function emails(el, ctx) {
  const [ems, cli] = await Promise.all([db.listar('emails', { ordem: 'recebido_em', asc: false }), db.listar('clientes')]);
  const cliMap = Object.fromEntries(cli.map((c) => [c.id, c.nome]));
  const lista = ems.filter((m) => filtroEm === 'todos' || m.situacao === filtroEm);
  el.innerHTML = `
  <div class="toolbar"><div class="seg">${[['novo', 'Para tratar'], ['tratado', 'Tratados'], ['ignorado', 'Ignorados'], ['todos', 'Todos']].map(([v, l]) => `<button data-f="${v}" class="${filtroEm === v ? 'on' : ''}">${l} ${v === 'novo' ? `(${ems.filter((m) => m.situacao === 'novo').length})` : ''}</button>`).join('')}</div>
    <span class="sp"></span><a class="btn" href="${esc(linkGmail(ctx, '#inbox'))}" target="_blank" rel="noopener">Abrir o Gmail</a></div>
  ${card('E-mails recebidos', lista.length ? `<div class="list">${lista.map((m) => `
    <div class="li"><div class="grow"><div class="ttl">${esc(m.assunto || '(sem assunto)')} <span class="badge ${m.categoria === 'intimacao' ? 'bad' : m.categoria === 'financeiro' ? 'ok' : m.categoria === 'comercial' ? 'acc' : 'info'}">${esc(rot(CAT_EMAIL, m.categoria))}</span></div>
      <div class="small muted">${esc(m.remetente || '')} · ${m.recebido_em ? new Date(m.recebido_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}${m.cliente_id ? ' · cliente: ' + esc(cliMap[m.cliente_id] || '') : ''}</div>
      ${m.resumo ? `<div class="msg">${esc(m.resumo)}</div>` : ''}
      <div class="acts"><a class="btn sm" href="${esc(linkGmail(ctx, '#all/' + encodeURIComponent(m.gmail_id)))}" target="_blank" rel="noopener">Abrir no Gmail</a>
        ${m.situacao === 'novo' ? `<button class="btn sm primary" data-act="tarefa" data-id="${m.id}">Criar tarefa</button>${m.categoria === 'comercial' ? `<button class="btn sm" data-act="lead" data-id="${m.id}">Levar para o CRM</button>` : ''}<button class="btn sm" data-act="tratado" data-id="${m.id}">${icon('check')} Tratado</button><button class="btn ghost sm" data-act="ignorar" data-id="${m.id}">Ignorar</button>` : `<button class="btn ghost sm" data-act="reabrir" data-id="${m.id}">Reabrir</button>`}
      </div></div></div>`).join('')}</div>` : `<div class="placeholder"><h2>${ems.length ? 'Nada neste filtro' : 'Ainda não há e-mails importados'}</h2>
      ${ems.length ? '' : `<p class="muted">Quando a integração com o Gmail do escritório estiver ligada, a rotina diária lê a caixa de entrada (sem apagar, responder nem marcar nada) e traz para cá:</p>
      <ul><li>intimações e avisos de tribunais → viram tarefas no Operacional;</li><li>comprovantes e assuntos financeiros → ligados à cobrança do cliente;</li><li>pedidos de consulta e novos contatos → vão para o CRM;</li><li>mensagens de clientes → ligadas ao cadastro do cliente.</li></ul>`}</div>`)}`;
  el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtroEm = b.dataset.f; emails(el, ctx); }));
  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const m = ems.find((x) => x.id === b.dataset.id); const a = b.dataset.act;
    const set = (sit, msg) => tentar(() => db.atualizar('emails', m.id, { situacao: sit }), msg);
    if (a === 'tratado' && await set('tratado', 'Marcado como tratado')) emails(el, ctx);
    if (a === 'ignorar' && await set('ignorado', 'E-mail ignorado')) emails(el, ctx);
    if (a === 'reabrir' && await set('novo')) emails(el, ctx);
    if (a === 'tarefa') {
      const setor = { intimacao: 'operacional', financeiro: 'financeiro', comercial: 'comercial', administrativo: 'administrativo' }[m.categoria] || 'operacional';
      const t = await editarTarefa(ctx, { setor, titulo: m.assunto || 'E-mail', descricao: m.resumo || '', cliente_id: m.cliente_id || '' }, cli);
      if (t && t !== 'deleted') { await tentar(() => db.atualizar('emails', m.id, { situacao: 'tratado', tarefa_id: t.id })); emails(el, ctx); }
    }
    if (a === 'lead') {
      const l = await editarLead(ctx, { nome: m.remetente || '', origem: 'E-mail', observacoes: `${m.assunto || ''}\n${m.resumo || ''}`.trim() }, cli);
      if (l && l !== 'deleted') { await tentar(() => db.atualizar('emails', m.id, { situacao: 'tratado', lead_id: l.id })); emails(el, ctx); }
    }
  };
}

// =====================================================================
// AGENDA (prazos, audiências, cobranças, aniversários e retornos do CRM)
// =====================================================================
const agendaEstado = { mes: null, resp: '', ver: 'mes', tipos: { tarefa: true, cobranca: true, aniversario: true, crm: true } };
export async function agenda(el, ctx) {
  const h = hoje();
  agendaEstado.mes ||= h.slice(0, 7);
  const st = agendaEstado;
  const [tar, cob, cli, leads] = await Promise.all([db.listar('tarefas'), db.listar('cobrancas'), db.listar('clientes'), db.listar('leads')]);
  const cliMap = Object.fromEntries(cli.map((c) => [c.id, c]));
  const [ano, mes] = st.mes.split('-').map(Number);
  const ini = `${st.mes}-01`;
  const ultimo = new Date(ano, mes, 0).getDate();
  const fimMes = `${st.mes}-${String(ultimo).padStart(2, '0')}`;
  const deAte = st.ver === 'mes' ? [addDias(ini, -7), addDias(fimMes, 7)] : [h, addDias(h, 45)];
  const dentro = (d) => d && d >= deAte[0] && d <= deAte[1];

  // Monta os eventos
  const ev = [];
  if (st.tipos.tarefa) for (const t of tar) {
    if (!t.prazo_final || !dentro(t.prazo_final)) continue;
    if (st.resp && (st.resp === '-' ? t.responsavel : t.responsavel !== st.resp)) continue;
    const venc = t.situacao !== 'concluida' && t.prazo_final < h;
    ev.push({ data: t.prazo_final, hora: t.prazo_hora ? String(t.prazo_hora).slice(0, 5) : '', tipo: 'tarefa', id: t.id,
      cls: t.situacao === 'concluida' ? 'ok' : venc ? 'bad' : t.tipo === 'audiencia' ? 'acc' : t.prioridade !== 'normal' ? 'warn' : 'info',
      txt: `${t.tipo === 'audiencia' ? 'Audiência: ' : ''}${t.titulo}`, sub: t.descricao || '', resp: t.responsavel, feito: t.situacao === 'concluida' });
  }
  if (st.tipos.cobranca && !st.resp) for (const c of cob) {
    if (c.pago_em || !dentro(c.vencimento)) continue;
    ev.push({ data: c.vencimento, tipo: 'cobranca', id: c.id, cls: c.vencimento < h ? 'bad' : 'ok', txt: `Cobrança: ${(cliMap[c.cliente_id] || {}).nome || ''}`, sub: `${c.descricao} · ${brl(c.valor)}` });
  }
  if (st.tipos.aniversario && !st.resp) for (const c of cli) {
    if (!c.ativo || !c.data_nascimento) continue;
    for (const a of [ano - 1, ano, ano + 1]) {
      const d = `${a}-${c.data_nascimento.slice(5, 10)}`;
      if (dentro(d)) ev.push({ data: d, tipo: 'aniversario', id: c.id, cls: 'acc', txt: `Aniversário: ${c.nome}`, sub: '' });
    }
  }
  if (st.tipos.crm) for (const l of leads) {
    if (!l.proximo_contato || ['fechado', 'perdido'].includes(l.etapa) || !dentro(l.proximo_contato)) continue;
    if (st.resp && (st.resp === '-' ? l.responsavel : l.responsavel !== st.resp)) continue;
    ev.push({ data: l.proximo_contato, tipo: 'crm', id: l.id, cls: 'info', txt: `Retorno: ${l.nome}`, sub: l.area || '', resp: l.responsavel });
  }
  ev.sort((a, b) => (a.data + (a.hora || '99')).localeCompare(b.data + (b.hora || '99')));
  const porDia = {};
  ev.forEach((e) => (porDia[e.data] ||= []).push(e));
  const chip = (e, curto) => `<button class="ev badge ${e.cls}" data-tipo="${e.tipo}" data-id="${e.id}" title="${esc(e.txt + (e.sub ? ' — ' + e.sub : ''))}"${e.feito ? ' style="text-decoration:line-through;opacity:.7"' : ''}>${e.hora ? esc(e.hora) + ' ' : ''}${esc(curto ? e.txt.slice(0, 34) : e.txt)}${e.resp && !curto ? ` · ${esc(ctx.nomeMembro(e.resp))}` : ''}</button>`;

  let corpo;
  if (st.ver === 'mes') {
    const dow = (new Date(ano, mes - 1, 1).getDay() + 6) % 7; // segunda = 0
    const cel = [];
    const total = Math.ceil((dow + ultimo) / 7) * 7;
    for (let i = 0; i < total; i++) {
      const d = addDias(ini, i - dow);
      const fora = d.slice(0, 7) !== st.mes;
      const lista = porDia[d] || [];
      cel.push(`<div class="dia${fora ? ' fora' : ''}${d === h ? ' hoje' : ''}" data-dia="${d}"><div class="dn">${Number(d.slice(8))}</div>
        ${lista.slice(0, 4).map((e) => chip(e, true)).join('')}${lista.length > 4 ? `<button class="mais small" data-dia-lista="${d}">+${lista.length - 4} mais</button>` : ''}</div>`);
    }
    corpo = `<div class="cal"><div class="cab">${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => `<div>${d}</div>`).join('')}</div><div class="grade">${cel.join('')}</div></div>`;
  } else {
    const dias = Object.keys(porDia).sort();
    corpo = card('Próximos 45 dias', dias.length ? `<div class="list">${dias.map((d) => `<div class="li"><div style="min-width:92px"><b>${dataBR(d).slice(0, 5)}</b><div class="small muted">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00').getDay()]}${d === h ? ' · hoje' : ''}</div></div>
      <div class="grow" style="display:grid;gap:6px">${porDia[d].map((e) => `<div>${chip(e, false)}${e.sub ? `<div class="small muted">${esc(e.sub)}</div>` : ''}</div>`).join('')}</div></div>`).join('')}</div>` : vazio('Nada agendado nos próximos 45 dias.'));
  }

  el.innerHTML = `
  <div class="toolbar">
    <div class="seg"><button data-m="-1" aria-label="Mês anterior" ${st.ver !== 'mes' ? 'disabled' : ''}>‹</button><button class="on" style="min-width:120px">${st.ver === 'mes' ? mesAno(ini) : 'Próximos dias'}</button><button data-m="1" aria-label="Próximo mês" ${st.ver !== 'mes' ? 'disabled' : ''}>›</button></div>
    <button class="btn sm" data-hoje>Hoje</button>
    <div class="seg">${[['mes', 'Mês'], ['lista', 'Lista']].map(([v, l]) => `<button data-ver="${v}" class="${st.ver === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <select class="f" data-f="resp" aria-label="Responsável"><option value="">Todos</option><option value="${ctx.me.user_id}"${st.resp === ctx.me.user_id ? ' selected' : ''}>Só as minhas</option>${ctx.membros.filter((m) => m.user_id !== ctx.me.user_id).map((m) => `<option value="${m.user_id}"${st.resp === m.user_id ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}<option value="-"${st.resp === '-' ? ' selected' : ''}>Sem responsável</option></select>
    <span class="sp"></span>
    ${[['tarefa', 'Prazos e tarefas'], ['cobranca', 'Cobranças'], ['aniversario', 'Aniversários'], ['crm', 'Retornos CRM']].map(([k, l]) => `<label class="small"><input type="checkbox" data-t="${k}"${st.tipos[k] ? ' checked' : ''}> ${l}</label>`).join('')}
    <button class="btn primary" data-nova>${icon('plus')} Novo compromisso</button>
  </div>
  ${corpo}
  <p class="small muted" style="margin:0">Clique num dia vazio para criar um compromisso nessa data. Clique num item para abrir. Cobranças e aniversários aparecem só no filtro "Todos".</p>`;

  const re = () => agenda(el, ctx);
  el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { st.mes = addMeses(`${st.mes}-01`, Number(b.dataset.m)).slice(0, 7); re(); }));
  el.querySelector('[data-hoje]').onclick = () => { st.mes = h.slice(0, 7); re(); };
  el.querySelectorAll('[data-ver]').forEach((b) => (b.onclick = () => { st.ver = b.dataset.ver; re(); }));
  el.querySelector('[data-f=resp]').onchange = (e) => { st.resp = e.target.value; re(); };
  el.querySelectorAll('[data-t]').forEach((c) => (c.onchange = () => { st.tipos[c.dataset.t] = c.checked; re(); }));
  const novo = async (data) => { if (await editarTarefa(ctx, { setor: 'operacional', prazo_final: data || h, prazo_conferido: true, responsavel: ctx.me.user_id }, cli)) re(); };
  el.querySelector('[data-nova]').onclick = () => novo();
  el.onclick = async (e) => {
    const b = e.target.closest('.ev');
    if (b) {
      e.stopPropagation();
      const { tipo, id } = b.dataset;
      if (tipo === 'tarefa' && await editarTarefa(ctx, tar.find((t) => t.id === id), cli)) re();
      if (tipo === 'cobranca') location.hash = `#/cobrancas?c=${(cob.find((c) => c.id === id) || {}).cliente_id || ''}`;
      if (tipo === 'aniversario') location.hash = '#/aniversarios';
      if (tipo === 'crm') location.hash = '#/comercial';
      return;
    }
    const m = e.target.closest('[data-dia-lista]');
    if (m) { st.ver = 'lista'; re(); return; }
    const d = e.target.closest('.dia');
    if (d && !d.classList.contains('fora')) novo(d.dataset.dia);
  };
}

// =====================================================================
// PAINEL MENSAL e CONFIGURAÇÕES
// =====================================================================
export async function painel(el) {
  el.innerHTML = card('Painel mensal do escritório', `<div class="placeholder">
    <p class="muted">O painel com os números do Astrea e do Notion (carteira de processos, parados, fluxo de caixa, receitas e despesas) continua sendo atualizado todo dia 10 e fica protegido pela senha do painel.</p>
    <p><a class="btn primary" href="${esc(CONFIG.painelUrl)}" target="_blank" rel="noopener">Abrir o painel mensal</a></p>
    <p class="small muted">Nas próximas etapas, esses números passam a ficar dentro deste sistema, atualizados todos os dias.</p></div>`);
}

export async function configuracoes(el, ctx) {
  const cfgRows = await db.listar('configuracoes');
  const cfg = Object.fromEntries(cfgRows.map((c) => [c.chave, c.valor]));
  let aud = [];
  if (db.modo === 'supabase' && ctx.me.papel === 'socio') { try { aud = await db.listar('auditoria', { ordem: 'em', asc: false, limite: 40 }); } catch { aud = []; } }
  const MODELOS = [['msg_vespera', 'Cobrança — véspera do vencimento'], ['msg_dia', 'Cobrança — dia do vencimento'], ['msg_atraso', 'Cobrança — após o vencimento'], ['msg_aniversario', 'Aniversário']];
  el.innerHTML = `
  <div class="grid2">
  ${card('Membros com acesso', `<div class="tw"><table class="t"><thead><tr><th>Nome</th><th>Papel</th><th>Situação</th></tr></thead><tbody>
    ${ctx.membros.map((m) => `<tr><td>${esc(m.nome)}${m.user_id === ctx.me.user_id ? ' <span class="badge acc">você</span>' : ''}</td><td>${m.papel === 'socio' ? 'Sócio' : 'Equipe'}</td><td>${m.ativo ? '<span class="badge ok">Ativo</span>' : '<span class="badge">Inativo</span>'}</td></tr>`).join('')}
    </tbody></table></div><div class="body small muted">Para dar acesso a alguém: crie o usuário no Supabase (Authentication › Users › Add user) e cadastre-o em Membros, conforme o guia de instalação.</div>`)}
  ${card('Lembretes automáticos', `<div class="body small">
    <p style="margin-top:0">Todo dia às <b>7h</b> o sistema prepara as mensagens de cobrança (véspera, dia do vencimento e atrasos de <b>${esc(cfg.dias_atraso || '')}</b> dias) e avisa os sócios. Também avisa prazos vencidos ou dos próximos 2 dias e aniversários do dia.</p>
    <div class="toolbar"><button class="btn" data-act="dias">Mudar dias de atraso</button><button class="btn" data-act="gerar">${icon('refresh')} Gerar lembretes agora</button>
    ${db.modo === 'demo' ? '<button class="btn danger" data-act="reset">Reiniciar demonstração</button>' : '<button class="btn" data-act="senha">Trocar minha senha</button>'}</div></div>`)}
  </div>
  ${card('Modelos de mensagem', `<div class="list">${MODELOS.map(([k, lb]) => `<div class="li"><div class="grow"><div class="ttl">${lb}</div><div class="msg">${esc(cfg[k] || '')}</div></div><button class="btn sm" data-act="modelo" data-k="${k}">Editar</button></div>`).join('')}</div>
    <div class="body small muted">Campos que o sistema preenche: {nome} (primeiro nome), {descricao}, {valor}, {vencimento}, {dias}.</div>`)}
  ${aud.length ? card('Histórico de alterações (últimas 40)', `<div class="tw"><table class="t"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Onde</th></tr></thead><tbody>${aud.map((a) => `<tr><td class="nowrap">${new Date(a.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(ctx.nomeMembro(a.usuario) || 'rotina automática')}</td><td>${{ INSERT: 'criou', UPDATE: 'alterou', DELETE: 'excluiu' }[a.acao] || a.acao}</td><td>${esc(a.tabela)}</td></tr>`).join('')}</tbody></table></div>`) : ''}`;
  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    const salvarCfg = (chave, valor) => (cfgRows.some((c) => c.chave === chave) ? db.atualizar('configuracoes', chave, { valor }) : db.inserir('configuracoes', { chave, valor }));
    if (a === 'modelo') {
      const k = b.dataset.k;
      const r = await formModal({ title: 'Editar modelo', fields: [{ name: 'valor', label: 'Texto', type: 'textarea', full: true, required: true }], values: { valor: cfg[k] }, onSubmit: (v) => salvarCfg(k, v.valor) });
      if (r) { toast('Modelo salvo'); await ctx.recarregarCfg(); configuracoes(el, ctx); }
    }
    if (a === 'dias') {
      const r = await formModal({ title: 'Dias de atraso para lembrar', fields: [{ name: 'valor', label: 'Dias após o vencimento (separados por vírgula)', full: true, required: true, hint: 'Ex.: 1,7,15,30' }], values: { valor: cfg.dias_atraso },
        onSubmit: (v) => { const ok = /^\s*\d+(\s*,\s*\d+)*\s*$/.test(v.valor); if (!ok) throw new Error('Use só números separados por vírgula.'); return salvarCfg('dias_atraso', v.valor.replace(/\s/g, '')); } });
      if (r) { toast('Salvo'); configuracoes(el, ctx); }
    }
    if (a === 'gerar') { b.disabled = true; await tentar(() => db.gerarLembretes(), 'Lembretes atualizados'); ctx.atualizarSino(); b.disabled = false; }
    if (a === 'reset' && confirm('Apagar os dados de demonstração e começar de novo?')) { db.demoReiniciar(); location.reload(); }
    if (a === 'senha') {
      const r = await formModal({ title: 'Trocar senha', fields: [{ name: 'nova', label: 'Nova senha (mín. 10 caracteres)', type: 'password', required: true, full: true }, { name: 'conf', label: 'Repita a nova senha', type: 'password', required: true, full: true }],
        onSubmit: async (v) => { if (v.nova.length < 10) throw new Error('Use pelo menos 10 caracteres.'); if (v.nova !== v.conf) throw new Error('As senhas não conferem.'); await db.trocarSenha(v.nova); } });
      if (r) toast('Senha alterada');
    }
  };
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export { telefoneWa };
