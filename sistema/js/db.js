// Camada de dados: Supabase (produção) ou navegador (demonstração).
import { CONFIG } from './config.js';
import { hoje, addDias, difDias, preencherModelo } from './util.js';

let supa = null;
export let modo = 'demo';

export async function iniciar() {
  const forcarDemo = new URLSearchParams(location.search).has('demo');
  if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey && !forcarDemo) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    supa = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    modo = 'supabase';
  } else {
    demoCarregar();
  }
}

// ---------------- Sessão ----------------
export async function sessao() {
  if (modo === 'demo') return { user: { id: 'demo', email: 'demonstracao' }, membro: demo.membros[0] };
  const { data } = await supa.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const { data: m, error } = await supa.from('membros').select('*').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  if (!m || !m.ativo) { await supa.auth.signOut(); throw new Error('Seu usuário ainda não foi liberado no sistema. Peça a um sócio para cadastrá-lo em Membros.'); }
  return { user, membro: m };
}
export async function entrar(email, senha) {
  const { error } = await supa.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(/invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message);
}
export async function sair() { if (supa) await supa.auth.signOut(); }
export async function redefinirSenha(email) {
  const { error } = await supa.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw error;
}
export async function trocarSenha(nova) {
  const { error } = await supa.auth.updateUser({ password: nova });
  if (error) throw error;
}
export function aoMudarSessao(cb) { if (supa) supa.auth.onAuthStateChange((ev) => cb(ev)); }

// ---------------- CRUD ----------------
const CHAVE = { configuracoes: 'chave', membros: 'user_id' };
const k = (t) => CHAVE[t] || 'id';

export async function listar(t, { ordem, asc = true, limite } = {}) {
  if (modo === 'demo') {
    let r = (demo[t] || []).map((x) => ({ ...x }));
    if (ordem) r.sort((a, b) => cmp(a[ordem], b[ordem]) * (asc ? 1 : -1));
    return limite ? r.slice(0, limite) : r;
  }
  let q = supa.from(t).select('*');
  if (ordem) q = q.order(ordem, { ascending: asc, nullsFirst: false });
  if (limite) q = q.limit(limite);
  const all = []; let de = 0; const passo = 1000;
  for (;;) { // pagina para não cortar em 1000 linhas
    const { data, error } = await q.range(de, de + passo - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < passo || limite) break;
    de += passo;
  }
  return all;
}

export async function inserir(t, rows) {
  const lista = Array.isArray(rows) ? rows : [rows];
  if (modo === 'demo') {
    const out = lista.map((r) => ({ ...PADRAO(t), ...limpar(r), id: r.id || crypto.randomUUID(), criado_em: new Date().toISOString() }));
    demo[t] = [...(demo[t] || []), ...out]; demoSalvar();
    return Array.isArray(rows) ? out : out[0];
  }
  const { data, error } = await supa.from(t).insert(lista.map(limpar)).select();
  if (error) throw error;
  return Array.isArray(rows) ? data : data[0];
}

export async function atualizar(t, id, patch) {
  if (modo === 'demo') {
    const i = (demo[t] || []).findIndex((x) => x[k(t)] === id);
    if (i < 0) throw new Error('Registro não encontrado');
    demo[t][i] = { ...demo[t][i], ...limpar(patch), atualizado_em: new Date().toISOString() }; demoSalvar();
    return { ...demo[t][i] };
  }
  const { data, error } = await supa.from(t).update(limpar(patch)).eq(k(t), id).select().single();
  if (error) throw error;
  return data;
}

export async function apagar(t, id) {
  if (modo === 'demo') { demo[t] = (demo[t] || []).filter((x) => x[k(t)] !== id); demoSalvar(); return; }
  const { error } = await supa.from(t).delete().eq(k(t), id);
  if (error) throw error;
}

export async function gerarLembretes() {
  if (modo === 'demo') return demoLembretes();
  const { data, error } = await supa.rpc('gerar_lembretes');
  if (error) throw error;
  return data;
}

const limpar = (r) => { const o = { ...r }; delete o._; return o; };
const cmp = (a, b) => (a === b ? 0 : a === null || a === undefined || a === '' ? 1 : b === null || b === undefined || b === '' ? -1 : a < b ? -1 : 1);

// =====================================================================
// MODO DEMONSTRAÇÃO — dados fictícios, guardados no navegador
// =====================================================================
const LS = 'sa-sistema-demo-v1';
let demo = null;

const PADRAO = (t) => ({
  clientes: { tipo: 'PF', ativo: true },
  cobrancas: { nf_emitida: false, pago_em: null },
  tarefas: { setor: 'operacional', tipo: 'providencia', prioridade: 'normal', situacao: 'a_fazer', origem: 'manual', prazo_conferido: false },
  leads: { etapa: 'novo' },
  lancamentos: { realizado: false, origem: 'manual' },
  mensagens_cobranca: { descartada: false, enviada_em: null },
  notificacoes: { lida_em: null },
  emails: { situacao: 'novo', categoria: 'outros' },
  publicacoes: { situacao: 'nova', prazo_conferido: false },
}[t] || {});

function demoSalvar() { localStorage.setItem(LS, JSON.stringify(demo)); }

export function demoReiniciar() { localStorage.removeItem(LS); demoCarregar(); }

function demoCarregar() {
  try { demo = JSON.parse(localStorage.getItem(LS)); } catch { demo = null; }
  if (demo && demo.versao === 1) return;
  const h = hoje(); const d = (n) => addDias(h, n);
  const id = () => crypto.randomUUID();
  const me = 'demo';
  const nasc = (n) => { const x = d(n); return '1985' + x.slice(4); };
  const c = [
    { id: id(), nome: 'Ana Exemplo da Silva', tipo: 'PF', telefone: '(61) 90000-0001', email: 'ana@exemplo.com', data_nascimento: nasc(0), area: 'Família', origem: 'Indicação' },
    { id: id(), nome: 'Bruno Fictício Souza', tipo: 'PF', telefone: '(61) 90000-0002', data_nascimento: nasc(5), area: 'Cível', origem: 'Instagram' },
    { id: id(), nome: 'Condomínio Residencial Modelo', tipo: 'PJ', telefone: '(61) 90000-0003', area: 'Condominial', origem: 'Indicação' },
    { id: id(), nome: 'Carla Teste Ramos', tipo: 'PF', telefone: '(61) 90000-0004', data_nascimento: nasc(20), area: 'Imobiliário', origem: 'Google' },
    { id: id(), nome: 'Daniel Amostra Lima', tipo: 'PF', telefone: '', area: 'Trabalhista', origem: 'Site' },
  ].map((x) => ({ ...PADRAO('clientes'), ...x, criado_em: new Date().toISOString() }));
  const cob = (cli, desc, n, tot, valor, venc, extra = {}) => ({ ...PADRAO('cobrancas'), id: id(), cliente_id: cli.id, descricao: desc, parcela_num: n, parcela_total: tot, valor, vencimento: venc, ...extra });
  const cobrancas = [
    cob(c[0], 'Honorários contratuais', 3, 10, 500, d(1)),
    cob(c[1], 'Honorários contratuais', 2, 6, 800, d(0)),
    cob(c[3], 'Honorários – usucapião', 4, 12, 350, d(-1)),
    cob(c[4], 'Diagnóstico', 1, 1, 600, d(-7)),
    cob(c[2], 'Honorário mensal', null, null, 4500, d(10)),
    cob(c[0], 'Honorários contratuais', 2, 10, 500, d(-29), { pago_em: d(-29), valor_pago: 500, forma_pagamento: 'Pix', nf_emitida: false }),
    cob(c[2], 'Honorário mensal', null, null, 4500, d(-20), { pago_em: d(-19), valor_pago: 4500, forma_pagamento: 'Transferência', nf_emitida: true, nf_numero: '000123', nf_data: d(-18) }),
  ];
  const tar = (x) => ({ ...PADRAO('tarefas'), id: id(), criado_em: new Date().toISOString(), ...x });
  const tarefas = [
    tar({ titulo: 'Exemplo x Banco Fictício', descricao: 'Sentença: opor embargos de declaração', tipo: 'prazo', data_publicacao: d(-3), prazo_final: d(2), prioridade: 'urgente', origem: 'djen' }),
    tar({ titulo: 'Condomínio Modelo x Morador', descricao: 'Contrarrazões à apelação', tipo: 'prazo', prazo_final: d(9), prioridade: 'alta', prazo_conferido: true }),
    tar({ titulo: 'Carla Teste — usucapião', descricao: 'Aguardar manifestação do engenheiro', tipo: 'aguardando', situacao: 'aguardando' }),
    tar({ titulo: 'Bruno Fictício x Empresa', descricao: 'Audiência de conciliação', tipo: 'audiencia', prazo_final: d(15), prazo_hora: '16:00', prazo_conferido: true }),
    tar({ titulo: 'Daniel Amostra', descricao: 'Analisar documentos e montar a inicial', situacao: 'em_andamento' }),
    tar({ titulo: 'Exemplo x Fazenda', descricao: 'Manifestação sobre cálculos', tipo: 'prazo', prazo_final: d(-1), prioridade: 'alta' }),
    tar({ titulo: 'Exemplo — processo SP', descricao: 'Manifestar sobre valor penhorado', tipo: 'prazo', situacao: 'concluida', concluida_em: new Date().toISOString() }),
    tar({ setor: 'administrativo', titulo: 'Renovar certificado digital', descricao: 'Vence no fim do mês', prazo_final: d(12), prazo_conferido: true }),
    tar({ setor: 'administrativo', titulo: 'Organizar contratos assinados', descricao: 'Digitalizar e arquivar na pasta de cada cliente' }),
    tar({ setor: 'financeiro', titulo: 'Emitir notas fiscais do mês', descricao: 'Conferir pagamentos sem NF', prazo_final: d(5), prazo_conferido: true }),
    tar({ setor: 'comercial', titulo: 'Postar conteúdo semanal', descricao: 'Tema: direito condominial' }),
  ];
  const leads = [
    { id: id(), nome: 'Eduarda Prospecto', telefone: '(61) 90000-0010', origem: 'Instagram', area: 'Família', etapa: 'novo', proximo_contato: d(1) },
    { id: id(), nome: 'Felipe Contato', telefone: '(61) 90000-0011', origem: 'Indicação', area: 'Cível', etapa: 'reuniao', valor_estimado: 5000, proximo_contato: d(3) },
    { id: id(), nome: 'Gabriela Proposta', origem: 'Google', area: 'Imobiliário', etapa: 'proposta', valor_estimado: 8000, proximo_contato: d(-1) },
    { id: id(), nome: 'Condomínio Exemplo II', origem: 'Indicação', area: 'Condominial', etapa: 'contato', valor_estimado: 3000 },
  ].map((x) => ({ ...PADRAO('leads'), ...x, criado_em: new Date().toISOString() }));
  const lancamentos = [
    { tipo: 'despesa', categoria: 'Condomínio da sala', descricao: 'Condomínio', valor: 620, data: d(-5), realizado: true },
    { tipo: 'despesa', categoria: 'Software', descricao: 'Software jurídico', valor: 350.4, data: d(-12), realizado: true },
    { tipo: 'despesa', categoria: 'Impostos', descricao: 'DAS Simples', valor: 938, data: d(4) },
    { tipo: 'receita', categoria: 'Honorários', descricao: 'Sucumbência (exemplo)', valor: 317.53, data: d(-10), realizado: true },
  ].map((x) => ({ ...PADRAO('lancamentos'), id: id(), ...x, criado_em: new Date().toISOString() }));
  const emails = [
    { id: id(), gmail_id: 'demo1', recebido_em: new Date().toISOString(), remetente: 'Tribunal (exemplo)', assunto: 'Intimação eletrônica — processo 0000000-00.2026.8.07.0001', resumo: 'Intimação para manifestação em 15 dias (exemplo fictício).', categoria: 'intimacao', situacao: 'novo' },
    { id: id(), gmail_id: 'demo2', recebido_em: new Date(Date.now() - 3.6e6).toISOString(), remetente: 'Ana Exemplo', assunto: 'Comprovante de pagamento', resumo: 'Cliente enviou comprovante da parcela 2/10 (exemplo fictício).', categoria: 'financeiro', cliente_id: c[0].id, situacao: 'novo' },
    { id: id(), gmail_id: 'demo3', recebido_em: new Date(Date.now() - 8.6e7).toISOString(), remetente: 'Contato pelo site', assunto: 'Gostaria de agendar uma consulta', resumo: 'Pessoa interessada em consulta sobre inventário (exemplo fictício).', categoria: 'comercial', situacao: 'novo' },
  ];
  demo = {
    versao: 1,
    membros: [{ user_id: me, nome: 'Sócio (demonstração)', papel: 'socio', ativo: true }],
    clientes: c, cobrancas, tarefas, leads, lancamentos, emails,
    publicacoes: [], mensagens_cobranca: [], notificacoes: [],
    configuracoes: [
      { chave: 'msg_vespera', valor: 'Olá, {nome}! Tudo bem? Passando para lembrar que amanhã ({vencimento}) vence a parcela de {descricao}, no valor de {valor}. Qualquer dúvida, estamos à disposição. Santos & Araujo Advocacia' },
      { chave: 'msg_dia', valor: 'Olá, {nome}! Hoje ({vencimento}) vence a parcela de {descricao}, no valor de {valor}. Se já tiver feito o pagamento, por favor desconsidere esta mensagem e, se puder, nos envie o comprovante. Obrigado! Santos & Araujo Advocacia' },
      { chave: 'msg_atraso', valor: 'Olá, {nome}! Não identificamos o pagamento da parcela de {descricao}, no valor de {valor}, vencida em {vencimento} ({dias} dia(s) em atraso). Se já pagou, por favor nos envie o comprovante; se precisar, podemos conversar sobre a melhor forma de regularizar. Santos & Araujo Advocacia' },
      { chave: 'msg_aniversario', valor: 'Olá, {nome}! Toda a equipe da Santos & Araujo Advocacia deseja um feliz aniversário, com muita saúde e realizações. Um grande abraço!' },
      { chave: 'dias_atraso', valor: '1,7,15,30' },
    ],
  };
  demoSalvar();
  demoLembretes();
}

// Mesma regra da função gerar_lembretes() do banco.
function demoLembretes() {
  const h = hoje(); let n = 0;
  const cfg = Object.fromEntries(demo.configuracoes.map((x) => [x.chave, x.valor]));
  const marcos = String(cfg.dias_atraso || '').split(',').map(Number);
  const socios = demo.membros.filter((m) => m.ativo && m.papel === 'socio');
  const notificar = (tipo, titulo, texto, link, chave) => socios.forEach((m) => {
    if (demo.notificacoes.some((x) => x.para === m.user_id && x.chave === chave)) return;
    demo.notificacoes.push({ id: crypto.randomUUID(), para: m.user_id, tipo, titulo, texto, link, chave, criada_em: new Date().toISOString(), lida_em: null }); n++;
  });
  for (const c of demo.cobrancas.filter((x) => !x.pago_em)) {
    const dias = difDias(c.vencimento, h);
    const tipo = dias === -1 ? 'vespera' : dias === 0 ? 'dia' : marcos.includes(dias) ? 'atraso' : null;
    if (!tipo) continue;
    const cli = demo.clientes.find((x) => x.id === c.cliente_id) || {};
    if (!demo.mensagens_cobranca.some((m) => m.cobranca_id === c.id && m.tipo === tipo && m.data_ref === h)) {
      demo.mensagens_cobranca.push({ id: crypto.randomUUID(), cobranca_id: c.id, tipo, data_ref: h, telefone: cli.telefone, gerada_em: new Date().toISOString(), enviada_em: null, descartada: false,
        texto: preencherModelo(cfg['msg_' + tipo], { nome: cli.nome, descricao: c.descricao + (c.parcela_num ? ` (${c.parcela_num}/${c.parcela_total})` : ''), valor: c.valor, vencimento: c.vencimento, dias: Math.max(dias, 0) }) });
    }
    notificar('cobranca', tipo === 'vespera' ? 'Cobrança vence amanhã' : tipo === 'dia' ? 'Cobrança vence hoje' : `Cobrança em atraso (${dias} dia(s))`,
      `${cli.nome} · R$ ${Number(c.valor).toFixed(2).replace('.', ',')}. Mensagem pronta para enviar pelo WhatsApp.`, '#/inicio', `cob-${c.id}-${h}`);
  }
  for (const t of demo.tarefas.filter((x) => x.situacao !== 'concluida' && x.prazo_final && difDias(h, x.prazo_final) <= 2)) {
    const d = difDias(h, t.prazo_final);
    notificar('prazo', d < 0 ? 'Prazo vencido' : d === 0 ? 'Prazo vence hoje' : `Prazo em ${d} dia(s)`, `${t.titulo} — ${t.descricao || ''}`, '#/' + t.setor, `prz-${t.id}-${h}`);
  }
  for (const c of demo.clientes.filter((x) => x.ativo && x.data_nascimento && x.data_nascimento.slice(5) === h.slice(5))) {
    notificar('aniversario', 'Aniversário de cliente hoje', `${c.nome}. Mensagem pronta na tela Aniversários.`, '#/aniversarios', `ani-${c.id}-${h}`);
  }
  demoSalvar();
  return n;
}
