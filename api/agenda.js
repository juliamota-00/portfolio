// Google Agenda no calendário do painel (só leitura).
// POST { url }  -> guarda o endereço secreto iCal e já traz os eventos
// POST {}       -> atualiza com o endereço guardado
// POST { sair } -> desconecta (apaga o endereço e os eventos trazidos)
// O endereço fica no doc 'google-agenda-link' e os eventos em 'google-agenda' (o painel lê este).
import { usuarioDoPedido, comBanco } from './_comum.js';
import { lerDoc, gravarDoc } from './_strava.js';
import { linkValido, buscarAgenda } from './_agenda.js';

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
      let link;
      if (corpo.url) {
        link = linkValido(corpo.url);
        if (!link) throw new Error('Esse não parece o endereço do Google Agenda. Ele começa com https://calendar.google.com/calendar/ical/ e termina com .ics.');
      } else {
        const salvo = await lerDoc(db, userId, 'google-agenda-link');
        link = salvo && salvo.url;
        if (!link) throw new Error('O Google Agenda ainda não foi conectado.');
      }
      const { nome, eventos } = await buscarAgenda(link);
      if (corpo.url) await gravarDoc(db, userId, 'google-agenda-link', { url: link });
      const dados = { conectado: true, nome, atualizado: new Date().toISOString(), eventos };
      await gravarDoc(db, userId, 'google-agenda', dados);
      return dados;
    });
    res.status(200).json(r);
  } catch (e) { res.status(400).json({ erro: e.message }); }
}
