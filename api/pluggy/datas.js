// Busca de novo, na Pluggy, as transações dos bancos conectados e devolve só a data de cada uma ({ id: 'AAAA-MM-DD' }).
// Só lê: não grava nada. O painel usa isso para preencher a data dos lançamentos antigos importados do banco,
// depois de mostrar o resumo e você confirmar.
import { usuarioDoPedido, comBanco, pluggy, pluggyConfigurada, todasTransacoes } from '../_comum.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  const userId = await usuarioDoPedido(req);
  if (!userId) return res.status(401).json({ erro: 'Faça login de novo.' });
  if (!pluggyConfigurada()) return res.status(503).json({ erro: 'As chaves da Pluggy ainda não foram colocadas na Vercel.' });
  // Desde quando buscar (o painel manda o mês do lançamento sem data mais antigo). No máximo 3 anos.
  const limite = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
  const pedido = String((req.body && req.body.desde) || '');
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido > limite ? pedido : limite;
  try {
    const itens = await comBanco(async db => {
      const q = await db.query(`select data from public.docs where id = 'pluggy-itens' and user_id = $1`, [userId]);
      return ((q.rows[0] && q.rows[0].data && q.rows[0].data.itens) || []).map(x => (typeof x === 'string' ? x : x.id)).filter(Boolean);
    });
    const datas = {}, erros = [];
    for (const itemId of itens) {
      let contas = [];
      try { contas = (await pluggy('/accounts?itemId=' + encodeURIComponent(itemId))).results || []; }
      catch (e) { erros.push('item ' + itemId + ': ' + e.message); continue; }
      for (const a of contas) {
        try {
          for (const t of await todasTransacoes(a.id, desde, 200)) {
            const d = String(t.date || '').slice(0, 10);
            if (t.id && /^\d{4}-\d{2}-\d{2}$/.test(d)) datas[t.id] = d;
          }
        } catch (e) { erros.push((a.name || 'conta') + ': ' + e.message); }
      }
    }
    return res.status(200).json({ ok: true, desde, datas, erros });
  } catch (e) { return res.status(500).json({ erro: e.message }); }
}
