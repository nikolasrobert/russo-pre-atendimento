// O quadro do Trello manda no status: mover o card atualiza o banco; "Agendado" com data vira sessão.
// O mesmo tatuador não fica com duas sessões no mesmo horário: se bater, comenta no card e não marca.
import { lerAcao } from './trello.mjs';

export const SESSAO_HORAS_PADRAO = 3;

async function sessaoMarcada(db, fichaId) {
  const [s] = await db.rest(`/sessoes?select=id,inicio&ficha_id=eq.${fichaId}&status=eq.marcada&limit=1`);
  return s || null;
}

// outra sessão marcada do mesmo tatuador que bate com o horário pedido (ou null)
async function choqueDeHorario(db, fichaId, inicio, horas) {
  const [ficha] = await db.rest(`/fichas?select=tatuador_id&id=eq.${fichaId}&limit=1`);
  if (!ficha?.tatuador_id) return null;
  const comeco = new Date(inicio).getTime();
  const fim = comeco + horas * 3600e3;
  const desde = new Date(comeco - 12 * 3600e3).toISOString(); // sessão mais longa: 12 h
  const ate = new Date(fim).toISOString();
  const outras = await db.rest(
    `/sessoes?select=id,ficha_id,inicio,duracao_horas,fichas!inner(tatuador_id,clientes(nome))` +
    `&status=eq.marcada&ficha_id=neq.${fichaId}&fichas.tatuador_id=eq.${ficha.tatuador_id}` +
    `&inicio=gte.${encodeURIComponent(desde)}&inicio=lt.${encodeURIComponent(ate)}`
  );
  return outras.find((s) => {
    const ini = new Date(s.inicio).getTime();
    return s.ficha_id !== fichaId && ini < fim && ini + Number(s.duracao_horas) * 3600e3 > comeco;
  }) || null;
}

const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const dia = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

async function marcarSessao(db, fichaId, inicio, horas, avisar) {
  const atual = await sessaoMarcada(db, fichaId);
  if (atual && new Date(atual.inicio).getTime() === new Date(inicio).getTime()) return 'mantida';

  const choque = await choqueDeHorario(db, fichaId, inicio, horas);
  if (choque) {
    const nome = choque.fichas?.clientes?.nome || 'outro cliente';
    await avisar(`Esse horário bate com a sessão de ${nome} (${dia(choque.inicio)} às ${hora(choque.inicio)}). Escolhe outra data ou hora no card que a sessão entra na agenda.`);
    return 'em conflito, não marcada';
  }

  if (atual) {
    await db.rest(`/sessoes?id=eq.${atual.id}`, { metodo: 'PATCH', corpo: { inicio }, prefer: 'return=minimal' });
    return 'atualizada';
  }
  await db.rest('/sessoes', { metodo: 'POST', corpo: [{ ficha_id: fichaId, inicio, duracao_horas: horas }], prefer: 'return=minimal' });
  return 'criada';
}

/**
 * @param {object} acao  campo "action" do webhook do Trello
 * @returns {Promise<string>} o que aconteceu (vai para o log e para os testes)
 */
export async function aplicarAcao(acao, { db, trello, estudioId, horasPadrao = SESSAO_HORAS_PADRAO }) {
  const lida = lerAcao(acao);
  if (!lida) return 'ignorada';

  const [ficha] = await db.rest(`/fichas?select=id,status&trello_card_id=eq.${encodeURIComponent(lida.cardId)}&estudio_id=eq.${estudioId}&limit=1`);
  if (!ficha) return 'card sem ficha';
  const avisar = (texto) => trello.comentar(lida.cardId, texto);

  // só mudou a data do card
  if (lida.mudouData) {
    if (ficha.status !== 'agendado' || !lida.due) return 'data ignorada';
    return `sessão ${await marcarSessao(db, ficha.id, new Date(lida.due).toISOString(), horasPadrao, avisar)}`;
  }

  if (lida.status !== ficha.status) {
    await db.rest(`/fichas?id=eq.${ficha.id}`, { metodo: 'PATCH', corpo: { status: lida.status }, prefer: 'return=minimal' });
  }

  if (lida.status === 'agendado') {
    const card = await trello.buscarCard(lida.cardId);
    if (!card.due) {
      await trello.comentar(lida.cardId, 'Coloca a data e a hora no card (Datas → Entrega) que a sessão entra na agenda sozinha.');
      return 'agendado sem data';
    }
    return `status agendado, sessão ${await marcarSessao(db, ficha.id, new Date(card.due).toISOString(), horasPadrao, avisar)}`;
  }

  if (['perdido', 'arquivado'].includes(lida.status)) {
    await db.rest(`/sessoes?ficha_id=eq.${ficha.id}&status=eq.marcada`, { metodo: 'PATCH', corpo: { status: 'cancelada' }, prefer: 'return=minimal' });
  }
  return `status ${lida.status}`;
}
