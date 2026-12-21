// Google Agenda e Calendário da Apple (iCloud) no calendário do painel (só leitura).
// POST { url }  -> guarda mais um link de agenda (até 5) e já traz os eventos de todas
// POST {}       -> atualiza com o endereço guardado
// POST { sair } -> desconecta (apaga o endereço e os eventos trazidos)
// Os links ficam no doc 'google-agenda-link' e os eventos em 'google-agenda' (o painel lê este).
import { usuarioDoPedido, comBanco } from './_comum.js';
import { lerDoc, gravarDoc } from './_strava.js';
import { linkValido, buscarAgenda, fonteDe } from './_agenda.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  const userId = await usuarioDoPedido(req);
  if (!userId) return res.status(401).json({ erro: 'Faça login de novo.' });
  const corpo = (req.body && typeof req.body === 'object') ? req.body : {};
  try {
    const r = await comBanco(async db => {
      if (corpo.sair) {
        await db.query(`delete from public.docs where user_id = $1 and id in ('google-agenda-link', 'google-agenda')`, [userId]);
        return { ok: true, conectado: false };
      }
      const salvo = (await lerDoc(db, userId, 'google-agenda-link')) || {};
      let urls = Array.isArray(salvo.urls) ? salvo.urls : salvo.url ? [salvo.url] : [];
      if (corpo.url) {
        const link = linkValido(corpo.url);
        if (!link) throw new Error('Esse não parece um link de agenda. O do Google começa com https://calendar.google.com/calendar/ical/ e o da Apple com webcal://p…-caldav.icloud.com/published/.');
        urls = [...urls.filter(u => u !== link), link].slice(-5);
      }
      if (!urls.length) throw new Error('Nenhuma agenda foi ligada ainda.');
      const agendas = [], eventos = [];
      for (const u of urls) {
        const fonte = fonteDe(u);
        try { const a = await buscarAgenda(u); agendas.push({ fonte, nome: a.nome }); a.eventos.forEach(e => eventos.push({ ...e, fonte })); }
        catch (e) { if (u === linkValido(corpo.url)) throw e; agendas.push({ fonte, erro: e.message }); }
      }
      if (corpo.url) await gravarDoc(db, userId, 'google-agenda-link', { urls });
      eventos.sort((a, b) => (a.date + (a.hora || '99')).localeCompare(b.date + (b.hora || '99')));
      const dados = { conectado: true, agendas, atualizado: new Date().toISOString(), eventos };
      await gravarDoc(db, userId, 'google-agenda', dados);
      return dados;
    });
    res.status(200).json(r);
  } catch (e) { res.status(400).json({ erro: e.message }); }
}
