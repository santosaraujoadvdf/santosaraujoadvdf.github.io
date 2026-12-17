// Estrutura do app: login, menu, rotas e notificações.
import * as db from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, toast, msgErro, hoje } from './util.js';
import * as P from './pages.js';
import * as I from './insights.js';

const MENU = [
  ['Visão geral', [['inicio', 'Início', 'home'], ['agenda', 'Agenda', 'calendar'], ['diagnostico', 'Diagnóstico', 'bulb']]],
  ['Jurídico', [['operacional', 'Operacional', 'gavel'], ['publicacoes', 'Publicações', 'news'], ['emails', 'E-mails', 'receipt']]],
  ['Clientes', [['clientes', 'Clientes', 'users'], ['aniversarios', 'Aniversários', 'cake']]],
  ['Financeiro', [['cobrancas', 'Cobranças', 'money'], ['financeiro', 'Receitas e despesas', 'chart']]],
  ['Comercial', [['comercial', 'Comercial e CRM', 'target'], ['conteudos', 'Conteúdos', 'send']]],
  ['Gestão', [['administrativo', 'Administrativo', 'briefcase'], ['painel', 'Painel mensal', 'panel'], ['config', 'Configurações', 'gear']]],
];
const TITULOS = Object.fromEntries(MENU.flatMap(([, it]) => it.map(([k, l]) => [k, l])));
const ROTAS = {
  inicio: P.inicio, agenda: P.agenda, diagnostico: I.diagnostico, conteudos: I.conteudos, operacional: (el, ctx) => P.quadro(el, ctx, 'operacional'), administrativo: (el, ctx) => P.quadro(el, ctx, 'administrativo'),
  publicacoes: P.publicacoes, emails: P.emails, clientes: P.clientes, aniversarios: P.aniversarios,
  cobrancas: P.cobrancas, financeiro: P.financeiro, comercial: P.comercial, painel: P.painel, config: P.configuracoes,
};

const app = document.getElementById('app');
let ctx = null;

async function iniciar() {
  // Link de convite ou de "esqueci a senha": a pessoa precisa criar a senha.
  const criarSenha = /type=(invite|recovery)/.test(location.hash);
  try { await db.iniciar(); } catch (e) { app.innerHTML = `<div class="login"><p class="err">Não foi possível carregar o sistema: ${esc(msgErro(e))}</p></div>`; return; }
  db.aoMudarSessao((ev) => { if (ev === 'SIGNED_OUT') telaLogin(); if (ev === 'PASSWORD_RECOVERY') telaNovaSenha(); });
  if (criarSenha) { await new Promise((r) => setTimeout(r, 400)); return telaNovaSenha(); }
  let s = null;
  try { s = await db.sessao(); } catch (e) { return telaLogin(msgErro(e)); }
  if (!s) return telaLogin();
  await abrir(s);
}

function telaLogin(erro = '') {
  ctx = null;
  app.innerHTML = `<div class="login"><form id="lf" autocomplete="on">
    <div class="eyebrow">${esc(CONFIG.escritorio)}</div>
    <h1>Sistema do escritório</h1>
    <p class="muted small" style="margin:0">Acesso restrito aos sócios e à equipe. Dados protegidos por sigilo profissional.</p>
    <label class="small muted" for="le" style="font-weight:600">E-mail</label><input id="le" type="email" autocomplete="username" required class="search" style="min-width:0">
    <label class="small muted" for="ls" style="font-weight:600">Senha</label><input id="ls" type="password" autocomplete="current-password" required class="search" style="min-width:0">
    <button class="btn primary" style="justify-content:center;padding:10px" type="submit">Entrar</button>
    <button class="btn ghost sm" type="button" id="esq">Esqueci a senha</button>
    <div class="err" role="alert">${esc(erro)}</div></form></div>`;
  const f = document.getElementById('lf'); const err = f.querySelector('.err');
  f.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try { await db.entrar(f.le.value.trim(), f.ls.value); await abrir(await db.sessao()); }
    catch (x) { err.textContent = msgErro(x); b.disabled = false; }
  };
  document.getElementById('esq').onclick = async () => {
    const em = f.le.value.trim(); if (!em) { err.textContent = 'Digite seu e-mail acima e clique de novo.'; return; }
    try { await db.redefinirSenha(em); err.textContent = ''; toast('Se o e-mail estiver cadastrado, chegará um link para criar nova senha.'); } catch (x) { err.textContent = msgErro(x); }
  };
}

function telaNovaSenha() {
  if (document.getElementById('nsf')) return;
  ctx = null;
  app.innerHTML = `<div class="login"><form id="nsf" autocomplete="on">
    <div class="eyebrow">${esc(CONFIG.escritorio)}</div>
    <h1>Crie sua senha</h1>
    <p class="muted small" style="margin:0">Use pelo menos 10 caracteres. A senha é pessoal: não compartilhe.</p>
    <label class="small muted" for="n1" style="font-weight:600">Nova senha</label><input id="n1" type="password" autocomplete="new-password" required minlength="10" class="search" style="min-width:0">
    <label class="small muted" for="n2" style="font-weight:600">Repita a senha</label><input id="n2" type="password" autocomplete="new-password" required class="search" style="min-width:0">
    <button class="btn primary" style="justify-content:center;padding:10px" type="submit">Salvar senha e entrar</button>
    <div class="err" role="alert"></div></form></div>`;
  const f = document.getElementById('nsf'); const err = f.querySelector('.err');
  f.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    if (f.n1.value.length < 10) { err.textContent = 'Use pelo menos 10 caracteres.'; return; }
    if (f.n1.value !== f.n2.value) { err.textContent = 'As senhas não conferem.'; return; }
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try {
      await db.trocarSenha(f.n1.value);
      history.replaceState(null, '', location.pathname + '#/inicio');
      toast('Senha criada. Bem-vindo(a)!');
      await abrir(await db.sessao());
    } catch (x) { err.textContent = /session|missing/i.test(String(x.message)) ? 'O link expirou. Peça um novo convite ou use "Esqueci a senha".' : msgErro(x); b.disabled = false; }
  };
}

async function abrir(s) {
  const membros = await db.listar('membros', { ordem: 'nome' });
  ctx = {
    me: s.membro, membros,
    nomeMembro: (id) => (membros.find((m) => m.user_id === id) || {}).nome || '',
    cfg: {},
    recarregar: () => { I.limparDiagnostico(); render(); },
    recarregarCfg: async () => { ctx.cfg = Object.fromEntries((await db.listar('configuracoes')).map((c) => [c.chave, c.valor])); },
    atualizarSino: () => atualizarSino(),
  };
  await ctx.recarregarCfg();
  app.innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <div class="brand"><div class="eyebrow">Santos &amp; Araujo</div><div class="name">Advocacia</div></div>
      <nav class="nav" aria-label="Menu principal">${MENU.map(([g, it]) => `<div class="grp">${g}</div>${it.map(([k, l, ic]) => `<a href="#/${k}" data-r="${k}">${icon(ic)}<span>${l}</span><span class="count hidden" data-c="${k}"></span></a>`).join('')}`).join('')}</nav>
      <div class="side-foot">${esc(s.membro.nome)}<br>${db.modo === 'demo' ? 'Modo demonstração' : 'Conectado com segurança'}</div>
    </aside>
    <div class="main">
      ${db.modo === 'demo' ? '<div class="demo-bar">Modo demonstração: dados fictícios, salvos só neste navegador. Nada aqui é real nem é enviado a lugar nenhum.</div>' : ''}
      <div class="top"><button class="icon-btn menu-btn" id="mb" aria-label="Abrir menu">${icon('menu')}</button><h1 id="tt"></h1><span class="sp"></span>
        <button class="icon-btn" id="sino" aria-label="Notificações">${icon('bell')}<span class="dot hidden" id="sinoN"></span></button>
        ${db.modo === 'demo' ? '' : `<button class="btn ghost sm" id="sair">${icon('out')} Sair</button>`}</div>
      <main class="content" id="pg" tabindex="-1"></main>
    </div></div>`;
  document.getElementById('mb').onclick = () => document.getElementById('side').classList.toggle('open');
  document.getElementById('sino').onclick = abrirNotificacoes;
  const sair = document.getElementById('sair'); if (sair) sair.onclick = async () => { await db.sair(); telaLogin(); };
  window.onhashchange = render;
  if (!location.hash) location.hash = '#/inicio';
  render();
}

let renderId = 0;
async function render() {
  if (!ctx) return;
  const [rota, qs] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('?');
  const nome = ROTAS[rota] ? rota : 'inicio';
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === nome));
  document.getElementById('side').classList.remove('open');
  document.getElementById('tt').textContent = TITULOS[nome];
  document.title = `${TITULOS[nome]} · Santos & Araujo`;
  const pg = document.getElementById('pg');
  const meu = ++renderId;
  pg.onclick = null;
  pg.setAttribute('aria-busy', 'true');
  try {
    const tmp = document.createElement('div'); tmp.style.display = 'contents';
    await ROTAS[nome](tmp, ctx, params);
    if (meu !== renderId) return;
    pg.replaceChildren(tmp);
    I.painelArea(ctx, nome).then((d) => { if (d && meu === renderId) pg.prepend(d); }).catch(() => {});
  } catch (e) {
    if (meu === renderId) pg.innerHTML = `<section class="card"><div class="empty">Não foi possível carregar: ${esc(msgErro(e))}</div></section>`;
  }
  pg.removeAttribute('aria-busy');
  atualizarSino(); atualizarContadores();
}

async function atualizarSino() {
  try {
    const n = (await db.listar('notificacoes')).filter((x) => x.para === ctx.me.user_id && !x.lida_em).length;
    const d = document.getElementById('sinoN'); if (!d) return;
    d.textContent = n > 99 ? '99+' : n; d.classList.toggle('hidden', !n);
  } catch { /* sem notificações */ }
}

async function atualizarContadores() {
  try {
    const h = hoje();
    const [t, m, c, e] = await Promise.all([db.listar('tarefas'), db.listar('mensagens_cobranca'), db.listar('cobrancas'), db.listar('emails')]);
    const pagas = new Set(c.filter((x) => x.pago_em).map((x) => x.id));
    const set = (k, n) => { const el = document.querySelector(`[data-c=${k}]`); if (el) { el.textContent = n; el.classList.toggle('hidden', !n); } };
    set('operacional', t.filter((x) => x.setor === 'operacional' && x.situacao !== 'concluida' && x.prazo_final && x.prazo_final <= h).length);
    set('inicio', m.filter((x) => !x.enviada_em && !x.descartada && !pagas.has(x.cobranca_id)).length);
    set('emails', e.filter((x) => x.situacao === 'novo').length);
  } catch { /* ignora */ }
}

async function abrirNotificacoes() {
  const old = document.querySelector('.drawer'); if (old) { old.remove(); return; }
  const lista = (await db.listar('notificacoes', { ordem: 'criada_em', asc: false, limite: 60 })).filter((x) => x.para === ctx.me.user_id);
  const d = document.createElement('aside'); d.className = 'drawer'; d.setAttribute('aria-label', 'Notificações');
  d.innerHTML = `<header><h2>Notificações</h2><button class="btn sm" data-all>Marcar todas como lidas</button><button class="btn ghost sm" data-x aria-label="Fechar">${icon('x')}</button></header>
    <div class="list">${lista.map((n) => `<a class="li ${n.lida_em ? '' : 'unread'}" href="${esc(n.link || '#/inicio')}" data-id="${n.id}" style="text-decoration:none;color:inherit"><div class="grow"><div class="ttl">${esc(n.titulo)}</div><div class="small muted">${esc(n.texto || '')}</div><div class="small muted">${new Date(n.criada_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div></div></a>`).join('') || '<div class="empty">Sem notificações.</div>'}</div>`;
  document.body.appendChild(d);
  d.querySelector('[data-x]').onclick = () => d.remove();
  d.querySelector('[data-all]').onclick = async () => {
    for (const n of lista.filter((x) => !x.lida_em)) await db.atualizar('notificacoes', n.id, { lida_em: new Date().toISOString() });
    d.remove(); atualizarSino();
  };
  d.querySelectorAll('a[data-id]').forEach((a) => (a.onclick = async () => {
    const n = lista.find((x) => x.id === a.dataset.id);
    if (!n.lida_em) await db.atualizar('notificacoes', n.id, { lida_em: new Date().toISOString() }).catch(() => {});
    d.remove(); atualizarSino();
  }));
}

iniciar();
