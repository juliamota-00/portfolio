// Caminho inverso: o calendário do painel vira uma agenda que o Google e o iPhone podem "assinar".
// GET  ?k=<chave>  -> arquivo .ics com os compromissos do painel (quem assina é o Google/Apple, sem login)
// POST (com login) -> cria a chave (ou troca, com { trocar: true }) e devolve o link
// POST { sair }    -> apaga a chave (o link para de funcionar)
// A chave fica no doc 'agenda-feed' da pessoa.
import crypto from 'crypto';
import { usuarioDoPedido, comBanco } from './_comum.js';
import { lerDoc, gravarDoc } from './_strava.js';

const pad = n => String(n).padStart(2, '0');
const DIAS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Linhas longas são dobradas a cada ~70 bytes sem partir letras acentuadas ou emojis.
const dobrar = l => { const out = []; let cur = '', n = 0; for (const ch of l) { const b = Buffer.byteLength(ch); if (n + b > 70) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } out.push(cur); return out.join('\r\n'); };
const ymd = s => s.replace(/-/g, '');
const somarDia = s => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
// Hora de São Paulo (UTC-3 o ano todo, sem horário de verão desde 2019) -> UTC.
const utc = (dia, hora, mais) => { const d = new Date(`${dia}T${hora}:00-03:00`); d.setUTCMinutes(d.getUTCMinutes() + (mais || 0)); return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };

export function montarIcs(eventos, nome) {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Painel Julia//Calendario//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + esc(nome), 'X-WR-TIMEZONE:America/Sao_Paulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of eventos || []) {
    if (!e || !e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
    L.push('BEGIN:VEVENT', 'UID:painel-' + e.id + '@juliamota', 'DTSTAMP:' + agora, 'SUMMARY:' + esc(e.title || 'Compromisso'));
    if (e.hora && /^\d{2}:\d{2}$/.test(e.hora)) L.push('DTSTART:' + utc(e.date, e.hora), 'DTEND:' + utc(e.date, e.hora, 60));
    else L.push('DTSTART;VALUE=DATE:' + ymd(e.date), 'DTEND;VALUE=DATE:' + ymd(somarDia(e.date)));
    const r = e.repeat === 'weekly' ? 'FREQ=WEEKLY' : e.repeat === 'monthly' ? 'FREQ=MONTHLY' : e.repeat === 'yearly' ? 'FREQ=YEARLY'
      : e.repeat === 'dias' && Array.isArray(e.dias) && e.dias.length ? 'FREQ=WEEKLY;BYDAY=' + e.dias.map(d => DIAS[d]).filter(Boolean).join(',') : '';
    if (r) L.push('RRULE:' + r);
    if (e.conta && e.conta.val) L.push('DESCRIPTION:' + esc('Conta a pagar: R$ ' + Number(e.conta.val).toFixed(2).replace('.', ',')));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(dobrar).join('\r\n') + '\r\n';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const k = String((req.query && req.query.k) || '');
      if (!/^[a-f0-9]{40}$/.test(k)) return res.status(404).send('Não encontrado.');
      const ics = await comBanco(async db => {
        const q = await db.query(`select user_id from public.docs where id = 'agenda-feed' and data->>'chave' = $1`, [k]);
        if (!q.rows.length) return null;
        const st = await lerDoc(db, q.rows[0].user_id, 'jm_financas_v2');
        return montarIcs((st && st.events) || [], 'Meu painel');
      });
      if (!ics) return res.status(404).send('Não encontrado.');
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      return res.status(200).send(ics);
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'Use GET ou POST.' });
    const userId = await usuarioDoPedido(req);
    if (!userId) return res.status(401).json({ erro: 'Faça login de novo.' });
    const corpo = (req.body && typeof req.body === 'object') ? req.body : {};
    const r = await comBanco(async db => {
      if (corpo.sair) { await db.query(`delete from public.docs where user_id = $1 and id = 'agenda-feed'`, [userId]); return { ok: true }; }
      let d = await lerDoc(db, userId, 'agenda-feed');
      if (!d || !d.chave || corpo.trocar) { d = { chave: crypto.randomBytes(20).toString('hex'), criado: new Date().toISOString() }; await gravarDoc(db, userId, 'agenda-feed', d); }
      return { ok: true, chave: d.chave };
    });
    res.status(200).json(r);
  } catch (e) { res.status(500).json({ erro: e.message }); }
}
