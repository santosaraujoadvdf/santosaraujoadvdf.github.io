// Caixa, diagnóstico por área, assistente "Como fechar" e conteúdos para clientes.
import * as db from './db.js';
import { esc, brl, hoje, addDias, addMeses, difDias, dataBR, mesAno, linkWhatsApp, icon, toast, copiar, formModal, msgErro } from './util.js';

const soma = (a, f = 'valor') => a.reduce((s, x) => s + Number(x[f] || 0), 0);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const ehRetirada = (l) => /capitaliza|pr[óo]-?labore/i.test(l.categoria || '') || /\blucros?\b/i.test(l.descricao || '');

// ---------------------------------------------------------------- CAIXA
export function calcCaixa(cfg, cob, lan) {
  let base = null; try { base = JSON.parse(cfg.caixa_base || 'null'); } catch { base = null; }
  const de = base ? base.data : ''; const h = hoje(); const fim = addDias(addMeses(`${h.slice(0, 7)}-01`, 1), -1);
  const dep = (d) => d && d > de;
  const ent = soma(cob.filter((c) => dep(c.pago_em)), 'valor_pago') + soma(lan.filter((l) => l.tipo === 'receita' && l.realizado && dep(l.data)));
  const sai = soma(lan.filter((l) => l.tipo === 'despesa' && l.realizado && dep(l.data)));
  const saldo = Number(base ? base.valor : 0) + ent - sai;
  const receber = soma(cob.filter((c) => !c.pago_em && c.vencimento <= fim)) + soma(lan.filter((l) => l.tipo === 'receita' && !l.realizado && l.data >= `${h.slice(0, 7)}-01` && l.data <= fim));
  const pagar = soma(lan.filter((l) => l.tipo === 'despesa' && !l.realizado && l.data >= `${h.slice(0, 7)}-01` && l.data <= fim));
  return { saldo, receber, pagar, previsto: saldo + receber - pagar, base };
}
export function kpiCaixa(x, link = '#/financeiro') {
  return `<a class="kpi ${x.saldo < 0 ? 'bad' : x.saldo < 5000 ? 'warn' : 'ok'}" href="${link}"><div class="lbl">Em caixa hoje</div><div class="val">${brl(x.saldo)}</div><div class="sub">fim do mês: ${brl(x.previsto)} (+${brl(x.receber)} a receber, −${brl(x.pagar)} a pagar)</div></a>`;
}
export async function ajustarCaixa(ctx, atual) {
  const r = await formModal({
    title: 'Ajustar saldo do caixa', values: { valor: atual.saldo.toFixed(2) },
    note: 'Informe o saldo real das contas do escritório agora, já contando tudo o que entrou e saiu até hoje. Daqui em diante, o sistema soma os recebimentos e desconta as despesas lançadas com data a partir de amanhã.',
    fields: [{ name: 'valor', label: 'Saldo real hoje (R$)', required: true, full: true, hint: 'Ex.: 3969.06. Pode ser negativo.' }],
    onSubmit: async (v) => {
      const s = String(v.valor).trim(); const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
      if (!Number.isFinite(n)) throw new Error('Digite um valor válido.');
      const valor = JSON.stringify({ data: hoje(), valor: n });
      const tem = (await db.listar('configuracoes')).some((c) => c.chave === 'caixa_base');
      return tem ? db.atualizar('configuracoes', 'caixa_base', { valor }) : db.inserir('configuracoes', { chave: 'caixa_base', valor });
    },
  });
  if (r) { await ctx.recarregarCfg(); toast('Saldo ajustado'); }
  return r;
}

// ---------------------------------------------------------------- DIAGNÓSTICO
export const AREAS = [['financeiro', 'Financeiro'], ['cobrancas', 'Cobranças'], ['comercial', 'Comercial'], ['conteudos', 'Conteúdos'], ['clientes', 'Clientes'], ['aniversarios', 'Aniversários'], ['operacional', 'Operacional'], ['publicacoes', 'Publicações'], ['emails', 'E-mails'], ['administrativo', 'Administrativo']];
const TIPOS = { fraco: ['Ponto fraco', 'bad'], gasto: ['Gasto a rever', 'warn'], oportunidade: ['Oportunidade', 'info'], forte: ['Ponto forte', 'ok'] };
const PESO = { fraco: 0, gasto: 1, oportunidade: 2, forte: 3 };

// Itens calculados na hora, com os números do sistema.
async function aoVivo(ctx) {
  const L = (t) => db.listar(t).catch(() => []);
  const [cob, lan, cli, tar, leads, msgs, pubs, ems] = await Promise.all(['cobrancas', 'lancamentos', 'clientes', 'tarefas', 'leads', 'mensagens_cobranca', 'publicacoes', 'emails'].map(L));
  const h = hoje(); const ini3 = addMeses(`${h.slice(0, 7)}-01`, -2); const R = [];
  const add = (area, tipo, prioridade, titulo, texto, acao) => R.push({ area, tipo, prioridade, titulo, texto, acao, vivo: true });
  const nome = Object.fromEntries(cli.map((c) => [c.id, c.nome]));

  // Financeiro
  const cx = calcCaixa(ctx.cfg, cob, lan);
  const ent3 = soma(cob.filter((c) => c.pago_em >= ini3 && c.pago_em <= h), 'valor_pago') + soma(lan.filter((l) => l.tipo === 'receita' && l.realizado && l.data >= ini3 && l.data <= h));
  const d3 = lan.filter((l) => l.tipo === 'despesa' && l.realizado && l.data >= ini3 && l.data <= h);
  const ret3 = soma(d3.filter(ehRetirada)); const op3 = soma(d3) - ret3;
  if (ent3 > 0) {
    const p = pct(ret3, ent3);
    if (p > 50) add('financeiro', 'fraco', 1, `Retiradas dos sócios: ${p}% do que entrou`, `Nos últimos 3 meses entraram ${brl(ent3)}. Os sócios retiraram ${brl(ret3)} e o escritório gastou ${brl(op3)} para funcionar.`, 'Definir um percentual fixo de retirada e separar primeiro impostos, custos do mês e uma reserva.');
    else add('financeiro', 'forte', 2, `Retiradas sob controle: ${p}% do que entrou`, `Nos últimos 3 meses entraram ${brl(ent3)} e saíram ${brl(ret3)} para os sócios.`);
  }
  const custoMes = op3 / 3;
  if (custoMes > 0) {
    const meses = cx.saldo / custoMes;
    if (meses < 3) add('financeiro', 'fraco', 1, `O caixa cobre ${Math.max(0, meses).toFixed(1).replace('.', ',')} mês(es) de custo`, `Há ${brl(cx.saldo)} em caixa, e o escritório gasta em média ${brl(custoMes)} por mês, sem contar as retiradas.`, `Formar uma reserva de 3 meses (${brl(custoMes * 3)}), guardando uma parte de cada honorário recebido.`);
    else add('financeiro', 'forte', 2, `O caixa cobre ${meses.toFixed(1).replace('.', ',')} meses de custo`, `Há ${brl(cx.saldo)} em caixa.`);
  }
  const prox = addMeses(`${h.slice(0, 7)}-01`, 1).slice(0, 7); const pm = cob.filter((c) => !c.pago_em && c.vencimento.startsWith(prox));
  if (pm.length) {
    const por = {}; pm.forEach((c) => { por[c.cliente_id] = (por[c.cliente_id] || 0) + Number(c.valor); });
    const [idM, vM] = Object.entries(por).sort((a, b) => b[1] - a[1])[0]; const p = pct(vM, soma(pm));
    if (p >= 40) add('financeiro', 'fraco', 1, `${p}% da receita de ${mesAno(`${prox}-01`)} depende de um cliente`, `${nome[idM] || 'Um cliente'} responde por ${brl(vM)} dos ${brl(soma(pm))} previstos. Se esse contrato acabar, o escritório não se paga.`, 'Cuidar da renovação com antecedência e fechar novos contratos mensais.');
    const em6 = addMeses(`${prox}-01`, 5).slice(0, 7); const s = (m) => soma(cob.filter((c) => !c.pago_em && c.vencimento.startsWith(m) && c.cliente_id !== idM));
    if (p >= 40 && s(em6) < s(prox) * 0.7) add('financeiro', 'fraco', 1, 'A receita dos outros clientes está acabando', `Sem o maior cliente, o contratado cai de ${brl(s(prox))} em ${mesAno(`${prox}-01`)} para ${brl(s(em6))} em ${mesAno(`${em6}-01`)}.`, 'Fechar pelo menos um contrato novo por mês. O caminho mais curto são os leads já parados no CRM.');
  }
  // Cobranças
  const venc = cob.filter((c) => !c.pago_em && c.vencimento < h);
  if (venc.length) add('cobrancas', 'fraco', 1, `${venc.length} parcela(s) em atraso: ${brl(soma(venc))}`, 'Quanto mais tempo passa, menor a chance de receber.', 'Enviar hoje as mensagens prontas do Início e registrar a data prometida nas observações.');
  else if (cob.length) add('cobrancas', 'forte', 2, 'Nenhuma parcela em atraso', 'Todos os clientes estão em dia. Poucos escritórios conseguem isso.', 'Manter o lembrete na véspera do vencimento.');
  const sNF = cob.filter((c) => c.pago_em && !c.nf_emitida);
  if (sNF.length) add('cobrancas', 'fraco', 2, `${sNF.length} pagamentos sem nota fiscal registrada`, `Somam ${brl(soma(sNF, 'valor_pago'))}. Pode ser só falta de registro aqui, porque o Astrea não guarda essa informação.`, 'Pedir ao contador a relação de notas emitidas e marcar no sistema. Se alguma não foi emitida, regularizar com ele.');
  // Comercial
  const ab = leads.filter((l) => !['fechado', 'perdido'].includes(l.etapa)); const ref = (l) => l.ultimo_contato || (l.atualizado_em || l.criado_em || h).slice(0, 10);
  const par = ab.filter((l) => difDias(ref(l), h) > 15); const prop = ab.filter((l) => l.etapa === 'proposta');
  if (par.length) add('comercial', 'fraco', 1, `${par.length} lead(s) sem contato há mais de 15 dias`, prop.length ? `${prop.length} já receberam proposta ou valores, ou seja, estavam perto de fechar.` : 'São pessoas que já procuraram o escritório.', 'Abrir o lead, clicar em "Como fechar" e mandar a mensagem. Começar por quem já recebeu proposta.');
  else if (ab.length) add('comercial', 'forte', 2, 'Leads com acompanhamento em dia', 'Ninguém está parado há mais de 15 dias.');
  if (!leads.length) add('comercial', 'fraco', 1, 'Nenhum contato no CRM', 'Sem registro, não dá para saber quem falta retornar.', 'Cadastrar todo novo contato no mesmo dia.');
  // Clientes
  const at = cli.filter((c) => c.ativo); const sT = at.filter((c) => !c.telefone).length; const sA = at.filter((c) => !c.area).length; const sO = at.filter((c) => !c.origem).length;
  if (sT) add('clientes', 'fraco', 2, `${sT} de ${at.length} clientes sem WhatsApp no cadastro`, 'Para eles, lembretes de cobrança e conteúdos não abrem na conversa certa.', 'Completar os números, começando por quem tem parcela em aberto.');
  if (sO > at.length / 2) add('clientes', 'fraco', 2, `${sO} clientes sem "como chegou"`, 'Sem essa informação, não dá para saber se quem traz cliente é indicação, Instagram ou anúncio.', 'Perguntar a cada cliente novo e preencher os atuais de memória.');
  if (sA) add('clientes', 'fraco', 3, `${sA} clientes sem área de interesse`, 'A área define quem recebe cada conteúdo.', 'Preencher com Condominial, Imobiliário, Família...');
  const sN = at.filter((c) => c.tipo === 'PF' && !c.data_nascimento).length;
  if (sN) add('aniversarios', 'fraco', 3, `${sN} clientes sem data de nascimento`, 'O parabéns é o contato mais simples para ser lembrado e indicado.', 'Pegar a data nos documentos que o cliente já entregou.');
  // Operacional
  const ta = tar.filter((t) => t.situacao !== 'concluida'); const op = ta.filter((t) => t.setor === 'operacional');
  const v = op.filter((t) => t.prazo_final && t.prazo_final < h); const sR = op.filter((t) => !t.responsavel); const sP = op.filter((t) => !t.prazo_final && t.situacao !== 'aguardando'); const nC = op.filter((t) => t.prazo_final && !t.prazo_conferido);
  if (v.length) add('operacional', 'fraco', 1, `${v.length} prazo(s) vencido(s) em aberto`, v.slice(0, 4).map((t) => t.titulo).join('; '), 'Conferir hoje se foram cumpridos e concluir as tarefas.');
  else if (op.length) add('operacional', 'forte', 2, 'Nenhum prazo vencido no quadro');
  if (op.length && sR.length > op.length / 3) add('operacional', 'fraco', 1, `${sR.length} de ${op.length} tarefas sem responsável`, 'Tarefa sem dono é onde prazo se perde: cada sócio pode achar que o outro está cuidando.', 'Distribuir todas numa reunião de 15 minutos, toda segunda-feira.');
  if (sP.length) add('operacional', 'fraco', 2, `${sP.length} tarefas a fazer sem data`, 'Elas não aparecem na Agenda nem nos lembretes.', 'Dar uma data para cada uma, mesmo que seja interna.');
  if (nC.length) add('operacional', 'fraco', 2, `${nC.length} prazo(s) ainda não conferido(s)`, 'Foram calculados automaticamente e precisam do olhar de um advogado.', 'Conferir no PJe ou Projudi e marcar "Prazo conferido".');
  const pn = pubs.filter((p) => p.situacao === 'nova').length;
  if (pn) add('publicacoes', 'fraco', 2, `${pn} publicações sem tratamento`, 'As anteriores a 26/11 entraram só como histórico, sem prazo calculado.', 'Marcar "Não gera prazo" nas antigas e tratar as novas no mesmo dia.');
  else if (pubs.length) add('publicacoes', 'forte', 2, 'Todas as publicações tratadas');
  const en = ems.filter((e) => e.situacao === 'novo').length;
  if (en > 10) add('emails', 'fraco', 2, `${en} e-mails esperando tratamento`, 'Intimação e proposta se misturam com o resto.', 'Reservar 10 minutos por dia para zerar a lista.');
  else if (ems.length) add('emails', 'forte', 3, `Caixa de e-mails sob controle (${en} para tratar)`);
  const enviar = msgs.filter((m) => !m.enviada_em && !m.descartada).length;
  if (enviar) add('cobrancas', 'oportunidade', 2, `${enviar} lembrete(s) pronto(s) para enviar`, 'Cliente lembrado na véspera paga em dia.', 'Enviar pelo Início.');
  const adm = ta.filter((t) => t.setor === 'administrativo').length;
  if (!adm) add('administrativo', 'fraco', 3, 'Nenhuma tarefa administrativa registrada', 'Contratos, certificado digital, notas fiscais e vencimentos da sala ficam só na memória.', 'Cadastrar as rotinas do mês com data e responsável.');
  return R;
}
let cache = null;
async function todos(ctx) {
  if (cache && Date.now() - cache.em < 20000) return cache.r;
  const [vivos, salvos] = await Promise.all([aoVivo(ctx), db.listar('insights').catch(() => [])]);
  const r = [...vivos, ...salvos.filter((i) => i.situacao === 'aberto')].sort((a, b) => PESO[a.tipo] - PESO[b.tipo] || a.prioridade - b.prioridade);
  cache = { em: Date.now(), r }; return r;
}
const item = (i) => `<div class="li"><div class="grow"><div class="ttl"><span class="badge ${TIPOS[i.tipo][1]}">${TIPOS[i.tipo][0]}</span> ${esc(i.titulo)}</div>
  ${i.texto ? `<div class="small muted">${esc(i.texto)}</div>` : ''}${i.acao ? `<div class="small" style="margin-top:4px"><b>O que fazer:</b> ${esc(i.acao)}</div>` : ''}
  ${i.id ? `<div class="acts"><button class="btn sm" data-ins="feito" data-id="${i.id}">${icon('check')} ${i.tipo === 'forte' ? 'Ok' : 'Resolvido'}</button><button class="btn ghost sm" data-ins="descartado" data-id="${i.id}">Não se aplica</button>${i.tipo === 'forte' ? '' : `<button class="btn ghost sm" data-ins="tarefa" data-id="${i.id}">Virar tarefa</button>`}</div>` : ''}</div></div>`;
function ligar(el, ctx, lista, depois) {
  el.querySelectorAll('[data-ins]').forEach((b) => (b.onclick = async (e) => {
    e.preventDefault(); e.stopPropagation(); const i = lista.find((x) => x.id === b.dataset.id); b.disabled = true;
    try {
      if (b.dataset.ins === 'tarefa') {
        const setor = ['financeiro', 'cobrancas'].includes(i.area) ? 'financeiro' : ['comercial', 'conteudos'].includes(i.area) ? 'comercial' : i.area === 'operacional' ? 'operacional' : 'administrativo';
        await db.inserir('tarefas', { setor, titulo: i.titulo, descricao: i.acao || i.texto, prioridade: i.prioridade === 1 ? 'alta' : 'normal', responsavel: ctx.me.user_id, prazo_final: addDias(hoje(), 7), prazo_conferido: true });
        toast('Tarefa criada para você, com data para daqui a 7 dias');
      } else { await db.atualizar('insights', i.id, { situacao: b.dataset.ins }); cache = null; toast('Atualizado'); depois(); }
    } catch (x) { toast(msgErro(x), true); }
    b.disabled = false;
  }));
}
export function limparDiagnostico() { cache = null; }
export async function painelArea(ctx, area) {
  if (!AREAS.some((a) => a[0] === area)) return null;
  const lista = (await todos(ctx)).filter((i) => i.area === area); if (!lista.length) return null;
  const fr = lista.filter((i) => i.tipo === 'fraco' || i.tipo === 'gasto').length; const fo = lista.filter((i) => i.tipo === 'forte').length; const op = lista.length - fr - fo;
  const d = document.createElement('details'); d.className = 'card diag'; const k = `sa-diag-${area}`;
  d.open = localStorage.getItem(k) === '1';
  d.innerHTML = `<summary>${icon('bulb')}<b>Diagnóstico desta área</b>${fr ? `<span class="badge bad">${fr} a melhorar</span>` : ''}${op ? `<span class="badge info">${op} oportunidade${op > 1 ? 's' : ''}</span>` : ''}${fo ? `<span class="badge ok">${fo} ponto${fo > 1 ? 's' : ''} forte${fo > 1 ? 's' : ''}</span>` : ''}</summary><div class="list">${lista.map(item).join('')}</div>`;
  d.ontoggle = () => localStorage.setItem(k, d.open ? '1' : '0');
  ligar(d, ctx, lista, ctx.recarregar); return d;
}
export async function diagnostico(el, ctx) {
  const lista = await todos(ctx); const n = (t) => lista.filter((i) => i.tipo === t).length;
  const top = lista.filter((i) => i.tipo !== 'forte' && i.prioridade === 1).slice(0, 6);
  const rot = Object.fromEntries(AREAS);
  el.innerHTML = `<div class="kpis">
    <div class="kpi bad"><div class="lbl">Pontos fracos</div><div class="val">${n('fraco')}</div><div class="sub">o que mais trava o crescimento</div></div>
    <div class="kpi warn"><div class="lbl">Gastos a rever</div><div class="val">${n('gasto')}</div><div class="sub">cortar, renegociar ou conferir</div></div>
    <div class="kpi"><div class="lbl">Oportunidades</div><div class="val">${n('oportunidade')}</div><div class="sub">onde dá para faturar mais</div></div>
    <div class="kpi ok"><div class="lbl">Pontos fortes</div><div class="val">${n('forte')}</div><div class="sub">o que manter e divulgar</div></div></div>
  <section class="card"><header><h2>${icon('bulb')} Comece por aqui</h2></header><div class="list">${top.map((i) => item(i).replace('<div class="ttl">', `<div class="ttl"><span class="badge acc">${esc(rot[i.area] || i.area)}</span> `)).join('') || '<div class="empty">Nada urgente no momento.</div>'}</div></section>
  ${AREAS.map(([k, l]) => { const x = lista.filter((i) => i.area === k); return x.length ? `<section class="card"><header><h2>${l}</h2><span class="sp"></span><a class="btn sm" href="#/${k}">Abrir</a></header><div class="list">${x.map(item).join('')}</div></section>` : ''; }).join('')}
  <p class="small muted" style="margin:0">Itens com botões são análises gravadas, renovadas toda semana. Os demais são calculados na hora, com os dados do sistema, e somem sozinhos quando o problema é resolvido.</p>`;
  ligar(el, ctx, lista, () => diagnostico(el, ctx));
}

// ---------------------------------------------------------------- COMO FECHAR
const ROTEIROS = [
  ['sumiu', 'Recebeu a proposta e sumiu', 'Silêncio quase nunca é "não": costuma ser dúvida, medo do valor ou correria. Retome pelo problema dele, não pela proposta, e termine com uma pergunta fácil de responder.', 'Olá, {nome}! Tudo bem? Estava revendo o seu caso{area} e fiquei com uma dúvida: a situação continua igual ou mudou alguma coisa? Se ainda precisar resolver, posso te explicar em 10 minutos por ligação qual seria o primeiro passo. Prefere hoje à tarde ou amanhã de manhã?'],
  ['caro', 'Achou caro', 'Não baixe o preço logo. Primeiro descubra se o problema é o valor total ou a parcela. Mostre o que está incluído e o que acontece se nada for feito. Se precisar ajustar, reduza o escopo ou comece por uma etapa, nunca só o preço.', 'Entendo, {nome}, e agradeço a sinceridade. Para eu te ajudar melhor: o que pesa mais é o valor total ou o valor da parcela? Podemos conversar sobre dividir o trabalho em etapas, começando pela mais urgente, para você resolver sem apertar o orçamento.'],
  ['pensar', 'Disse que vai pensar', '"Vou pensar" esconde uma dúvida que não foi dita. Pergunte qual é e combine uma data para a resposta. Sem data, a conversa morre.', 'Claro, {nome}, é uma decisão importante. Para eu te ajudar a pensar: ficou alguma dúvida sobre o caso, sobre como trabalhamos ou sobre os valores? Posso te procurar daqui a dois dias para saber o que decidiu?'],
  ['familia', 'Precisa falar com a família', 'Quem decide não estava na conversa. Ofereça uma conversa curta com os dois, para o cliente não ter de explicar o caso sozinho.', 'Perfeito, {nome}, é bom decidir junto. Se ajudar, posso fazer uma ligação rápida com vocês dois e responder às dúvidas na hora. Qual horário fica melhor: no fim da tarde ou à noite?'],
  ['comparando', 'Está comparando com outro advogado', 'Não fale do colega. Mostre diferença concreta: atendimento direto com os sócios, experiência na área e relatórios do andamento.', 'Faz bem em comparar, {nome}. Para ajudar na escolha, vale perguntar a qualquer escritório: quem vai cuidar do caso, com que frequência você recebe notícias e o que está incluído nos honorários. Aqui, quem atende são os próprios sócios, e avisamos a cada andamento. Quer que eu detalhe essas respostas para o seu caso?'],
  ['docs', 'Fechou, mas não mandou documentos ou assinatura', 'Ele já disse sim. Facilite: peça uma coisa por vez e envie o contrato para assinar pelo celular.', 'Olá, {nome}! Para começarmos o seu caso{area}, falta só um passo do seu lado. Pode me mandar uma foto do seu documento por aqui mesmo? Em seguida, envio o contrato para assinar pelo celular, e já partimos para a primeira providência.'],
  ['diagnostico', 'Fez o diagnóstico e não contratou', 'Já confiou e já pagou. Conecte o resultado do diagnóstico com o próximo passo e o prazo.', 'Olá, {nome}! Com o diagnóstico{area} em mãos, o próximo passo é colocar o plano em prática. Posso te mostrar em uma ligação de 15 minutos o que faríamos primeiro e quanto tempo costuma levar cada etapa. Qual dia fica bom para você?'],
  ['antigo', 'Lead antigo (mais de 2 meses)', 'Evite "conseguiu resolver o seu caso?": essa pergunta costuma ficar sem resposta. Ofereça uma resposta de 2 segundos, com opção de encerrar. Quem pedir para parar não deve receber mais mensagens.', 'Olá, {nome}! Aqui é do escritório Santos & Araujo. Para não te incomodar à toa, pode responder só com um número: 1 - já resolvi; 2 - ainda está pendente e quero conversar; 3 - não preciso mais. Se for 2, combinamos uma ligação de 10 minutos no horário que for melhor para você.'],
];
export function comoFechar(l, ctx, depois) {
  const h = hoje(); const ref = l.ultimo_contato || (l.criado_em || h).slice(0, 10); const dias = difDias(ref, h);
  let sel = l.mensagem_sugerida ? 'ia' : dias > 60 ? 'antigo' : l.etapa === 'proposta' ? 'sumiu' : 'pensar';
  const nome = /^\+?\d/.test(l.nome) ? '' : l.nome.replace(/\(.*$/, '').trim().split(' ')[0];
  const monta = (t) => t.replace('Olá, {nome}!', nome ? `Olá, ${nome}!` : 'Olá!').replace(/, \{nome\}/g, nome ? `, ${nome}` : '').replaceAll('{area}', l.area ? ` (${l.area.toLowerCase()})` : '');
  const ov = document.createElement('div'); ov.className = 'ov'; document.body.appendChild(ov);
  const fechar = () => { ov.remove(); document.removeEventListener('keydown', tecla); }; const tecla = (e) => { if (e.key === 'Escape') fechar(); }; document.addEventListener('keydown', tecla);
  const desenha = () => {
    const r = ROTEIROS.find((x) => x[0] === sel); const dica = sel === 'ia' ? l.dica : r[2]; const msg = sel === 'ia' ? l.mensagem_sugerida : monta(r[3]);
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Como fechar"><header><h2>Como fechar com ${esc(l.nome)}</h2><button class="btn ghost sm" data-x aria-label="Fechar">${icon('x')}</button></header>
      <div style="padding:8px 22px 22px;display:grid;gap:12px">
      <div class="small muted">Último contato: ${dataBR(ref)} (${dias} dia${dias === 1 ? '' : 's'} atrás)${l.telefone ? '' : ' · <b>sem WhatsApp no cadastro</b>: escolha a conversa ao abrir'}</div>
      <div class="fld"><label for="cf">Qual é a situação?</label><select id="cf">${l.mensagem_sugerida ? `<option value="ia"${sel === 'ia' ? ' selected' : ''}>Análise desta conversa</option>` : ''}${ROTEIROS.map(([k, t]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      <div class="hint"><b>Estratégia:</b> ${esc(dica || '')}</div>
      <div class="fld"><label for="cm">Mensagem (edite antes de enviar)</label><textarea id="cm" style="min-height:150px">${esc(msg)}</textarea></div>
      <div class="toolbar"><a class="btn wa" data-w target="_blank" rel="noopener">${icon('wa')} Abrir no WhatsApp</a><button class="btn" data-c>${icon('copy')} Copiar</button><span class="sp"></span><button class="btn primary" data-r>Registrar contato e lembrar em 3 dias</button></div></div></div>`;
    const tx = ov.querySelector('#cm'); const w = ov.querySelector('[data-w]'); const up = () => { w.href = linkWhatsApp(l.telefone, tx.value); }; up(); tx.oninput = up;
    ov.querySelector('#cf').onchange = (e) => { sel = e.target.value; desenha(); };
    ov.querySelector('[data-x]').onclick = fechar; ov.querySelector('[data-c]').onclick = () => copiar(tx.value);
    ov.querySelector('[data-r]').onclick = async () => { try { await db.atualizar('leads', l.id, { ultimo_contato: h, proximo_contato: addDias(h, 3) }); cache = null; fechar(); toast('Contato registrado'); depois(); } catch (e) { toast(msgErro(e), true); } };
  };
  ov.onmousedown = (e) => { if (e.target === ov) fechar(); }; desenha();
}

// ---------------------------------------------------------------- CONTEÚDOS
const TEMA = { condominial: ['Direito condominial', /condom/i], imobiliario: ['Direito imobiliário', /imobili|im[óo]ve|usucapi|loca[çc][ãa]o|posse/i] };
let filtroCt = 'novo'; let aberto = null;
export async function conteudos(el, ctx) {
  const [ct, cli, env] = await Promise.all([db.listar('conteudos', { ordem: 'criado_em', asc: false }), db.listar('clientes', { ordem: 'nome' }), db.listar('conteudos_envios')]);
  const lista = ct.filter((c) => filtroCt === 'todos' || c.situacao === filtroCt);
  const alvo = (c) => cli.filter((x) => x.ativo && TEMA[c.tema][1].test(x.area || ''));
  const primeiro = (n) => (/^(cond|banco|lc|m[óo]dul|set )/i.test(n) ? '' : n.replace(/[(-].*$/, '').trim().split(' ')[0]);
  const texto = (c, x) => { const n = primeiro(x.nome); return (c.mensagem || '').replace('Olá, {nome}!', n ? `Olá, ${n}!` : 'Olá!').replaceAll('{nome}', n); };
  el.innerHTML = `<div class="toolbar"><div class="seg">${[['novo', 'Para usar'], ['usado', 'Já usados'], ['todos', 'Todos']].map(([v, l]) => `<button data-f="${v}" class="${filtroCt === v ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sp"></span><span class="small muted">Temas em alta, renovados toda semana</span></div>
  <div class="hint-bar small"><b>Regra da OAB (Provimento 205/2021):</b> envie só a clientes ou a quem autorizou receber. O conteúdo deve ser informativo, sem preço, desconto, oferta de serviço ou promessa de resultado.</div>
  ${lista.map((c) => {
    const a = alvo(c); const foi = new Set(env.filter((e) => e.conteudo_id === c.id).map((e) => e.cliente_id)); const ab = aberto === c.id;
    return `<section class="card"><header><h2>${esc(c.titulo)}</h2><span class="badge ${c.tema === 'condominial' ? 'acc' : 'info'}">${TEMA[c.tema][0]}</span></header><div class="body" style="display:grid;gap:10px">
      <div>${esc(c.resumo || '')}</div>${c.por_que ? `<div class="small muted"><b>Por que agora:</b> ${esc(c.por_que)}</div>` : ''}
      <div><b class="small">Mensagem para clientes</b><div class="msgbox">${esc((c.mensagem || '').replace('Olá, {nome}!', 'Olá, (nome)!'))}</div></div>
      ${ab && c.post ? `<div><b class="small">Roteiro para Instagram</b><div class="msgbox">${esc(c.post)}</div></div>` : ''}
      ${ab && c.fontes ? `<div class="small muted"><b>Fontes:</b> ${c.fontes.split('\n').filter((u) => /^https:\/\//.test(u)).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`).join(' · ')}</div>` : ''}
      <div class="toolbar"><button class="btn primary sm" data-a="abrir" data-id="${c.id}">${ab ? 'Fechar' : `Enviar para ${a.length} cliente(s) interessado(s)`}</button><button class="btn sm" data-a="copiar" data-id="${c.id}">${icon('copy')} Copiar mensagem</button>${c.post ? `<button class="btn sm" data-a="post" data-id="${c.id}">${icon('copy')} Copiar roteiro do post</button>` : ''}<button class="btn ghost sm" data-a="${c.situacao === 'novo' ? 'usado' : 'novo'}" data-id="${c.id}">${c.situacao === 'novo' ? 'Marcar como usado' : 'Voltar para "usar"'}</button></div>
      ${ab ? `<div class="list" style="border-top:1px solid var(--line)">${a.map((x) => `<div class="li" style="align-items:center"><div class="grow"><b>${esc(x.nome)}</b> <span class="small muted">${x.telefone ? '' : 'sem WhatsApp no cadastro'}</span></div>${foi.has(x.id) ? '<span class="badge ok">Enviado</span>' : `<a class="btn wa sm" target="_blank" rel="noopener" href="${esc(linkWhatsApp(x.telefone, texto(c, x)))}">${icon('wa')} Abrir</a><button class="btn sm" data-a="enviado" data-id="${c.id}" data-cli="${x.id}">${icon('check')} Enviado</button>`}</div>`).join('') || '<div class="empty">Nenhum cliente com essa área de interesse. Preencha o campo "Área" em Clientes.</div>'}</div>` : ''}
    </div></section>`;
  }).join('') || '<section class="card"><div class="empty">Nenhum conteúdo neste filtro.</div></section>'}`;
  const re = () => conteudos(el, ctx);
  el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtroCt = b.dataset.f; re(); }));
  el.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const c = ct.find((x) => x.id === b.dataset.id); const a = b.dataset.a;
    try {
      if (a === 'abrir') { aberto = aberto === c.id ? null : c.id; re(); }
      if (a === 'copiar') copiar((c.mensagem || '').replace('Olá, {nome}!', 'Olá!'));
      if (a === 'post') copiar(c.post);
      if (a === 'usado' || a === 'novo') { await db.atualizar('conteudos', c.id, { situacao: a }); re(); }
      if (a === 'enviado') { await db.inserir('conteudos_envios', { conteudo_id: c.id, cliente_id: b.dataset.cli }); re(); }
    } catch (x) { toast(msgErro(x), true); }
  };
}
