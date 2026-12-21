// Lê o "endereço secreto no formato iCal" do Google Agenda e devolve os eventos em dias do horário de São Paulo.
// Arquivo com _ não vira rota.
const TZ = 'America/Sao_Paulo';
const DIAS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const pad = n => String(n).padStart(2, '0');

// Só aceita endereços do Google Agenda ou do Calendário do iCloud (Apple) (evita que a rota busque qualquer site).
export function linkValido(bruto) {
  let s = String(bruto || '').trim().replace(/^webcal:\/\//i, 'https://');
  try {
    const u = new URL(s);
    const google = u.hostname === 'calendar.google.com' && /^\/calendar\/ical\/.+\.ics$/.test(u.pathname);
    const apple = /^p\d+-caldav\.icloud\.com$/.test(u.hostname) && /^\/published\/\d+\/.+/.test(u.pathname);
    if (u.protocol !== 'https:' || !(google || apple)) return null;
    return u.toString();
  } catch (e) { return null; }
}

const desescapar = s => String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

function linhas(txt) {
  const out = [];
  String(txt).replace(/\r\n/g, '\n').split('\n').forEach(l => {
    if ((l.startsWith(' ') || l.startsWith('\t')) && out.length) out[out.length - 1] += l.slice(1);
    else if (l) out.push(l);
  });
  return out;
}

// "DTSTART;TZID=America/Sao_Paulo:20261222T100000" -> { nome, params, valor }
function campo(l) {
  const i = l.indexOf(':'); if (i < 0) return null;
  const [nome, ...ps] = l.slice(0, i).split(';');
  const params = {}; ps.forEach(p => { const [k, v] = p.split('='); params[k.toUpperCase()] = (v || '').replace(/"/g, ''); });
  return { nome: nome.toUpperCase(), params, valor: l.slice(i + 1) };
}

// Partes de data e hora de um instante em um fuso.
function partes(ms, tz) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = {}; f.formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute };
}
// Hora local num fuso -> instante (ms).
function deLocal(y, m, d, h, mi, s, tz) {
  const chute = Date.UTC(y, m - 1, d, h, mi, s);
  let p; try { p = partes(chute, tz); } catch (e) { return chute; }
  const desvio = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Date.UTC(y, m - 1, d, h, mi);
  return chute - desvio;
}

// Valor de data do iCal -> { dia: 'AAAA-MM-DD', hora: 'HH:MM' | '' } no horário de São Paulo.
function quando(f) {
  if (!f) return null;
  const v = f.valor.trim(), m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h === undefined || f.params.VALUE === 'DATE') return { dia: `${y}-${mo}-${d}`, hora: '' };
  const tz = z ? 'UTC' : (f.params.TZID || TZ);
  const ms = tz === TZ ? null : deLocal(+y, +mo, +d, +h, +mi, +(s || 0), tz);
  if (ms === null) return { dia: `${y}-${mo}-${d}`, hora: `${h}:${mi}` };
  const p = partes(ms, TZ);
  return { dia: `${p.y}-${pad(p.m)}-${pad(p.d)}`, hora: `${pad(p.h)}:${pad(p.mi)}` };
}

const dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const str = x => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
const mais = (s, n) => { const x = dt(s); x.setUTCDate(x.getUTCDate() + n); return str(x); };
const difDias = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const diasNoMes = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

// Confere se o dia s cai na regra de repetição (RRULE) que começa em ini.
function casaRegra(r, ini, s) {
  const a = dt(ini), b = dt(s), iv = Math.max(1, +r.INTERVAL || 1);
  const wd = b.getUTCDay(), dd = b.getUTCDate(), mm = b.getUTCMonth();
  const byday = r.BYDAY ? r.BYDAY.split(',').map(x => { const k = x.match(/^([+-]?\d+)?([A-Z]{2})$/); return k ? { n: k[1] ? +k[1] : 0, d: DIAS.indexOf(k[2]) } : null; }).filter(Boolean) : null;
  const bymd = r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : null;
  const bymes = r.BYMONTH ? r.BYMONTH.split(',').map(x => +x - 1) : null;
  const ordinal = (n, d) => { // n-ésimo dia da semana d do mês (negativo conta do fim)
    if (wd !== d) return false;
    if (!n) return true;
    const pos = Math.ceil(dd / 7), neg = -Math.ceil((diasNoMes(b.getUTCFullYear(), mm) - dd + 1) / 7);
    return n > 0 ? pos === n : neg === n;
  };
  const casaMes = () => {
    if (bymd) return bymd.some(n => (n > 0 ? n : diasNoMes(b.getUTCFullYear(), mm) + n + 1) === dd);
    if (byday) return byday.some(x => ordinal(x.n, x.d));
    return dd === a.getUTCDate();
  };
  switch (r.FREQ) {
    case 'DAILY': return difDias(ini, s) % iv === 0 && (!byday || byday.some(x => x.d === wd)) && (!bymes || bymes.includes(mm));
    case 'WEEKLY': {
      const seg = x => { const y = new Date(x); y.setUTCDate(y.getUTCDate() - ((y.getUTCDay() + 6) % 7)); return y; };
      const sem = Math.round((seg(b) - seg(a)) / (7 * 864e5));
      return sem % iv === 0 && (byday ? byday.some(x => x.d === wd) : wd === a.getUTCDay());
    }
    case 'MONTHLY': {
      const meses = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + mm - a.getUTCMonth();
      return meses % iv === 0 && (!bymes || bymes.includes(mm)) && casaMes();
    }
    case 'YEARLY': {
      const anos = b.getUTCFullYear() - a.getUTCFullYear();
      if (anos % iv !== 0) return false;
      if (!(bymes ? bymes.includes(mm) : mm === a.getUTCMonth())) return false;
      return (bymd || byday) ? casaMes() : dd === a.getUTCDate();
    }
    default: return false;
  }
}

// Devolve [{ date, hora, title, local }] entre de e ate (AAAA-MM-DD).
export function lerIcs(txt, de, ate) {
  const eventos = []; let atual = null;
  for (const l of linhas(txt)) {
    if (l === 'BEGIN:VEVENT') { atual = { exdates: new Set() }; continue; }
    if (l === 'END:VEVENT') { if (atual) eventos.push(atual); atual = null; continue; }
    if (!atual) continue;
    const f = campo(l); if (!f) continue;
    if (f.nome === 'SUMMARY') atual.title = desescapar(f.valor);
    else if (f.nome === 'LOCATION') atual.local = desescapar(f.valor);
    else if (f.nome === 'UID') atual.uid = f.valor;
    else if (f.nome === 'STATUS') atual.status = f.valor.toUpperCase();
    else if (f.nome === 'DTSTART') atual.ini = quando(f);
    else if (f.nome === 'DTEND') atual.fim = quando(f);
    else if (f.nome === 'RRULE') atual.rrule = Object.fromEntries(f.valor.split(';').map(p => p.split('=')).map(([k, v]) => [k.toUpperCase(), v]));
    else if (f.nome === 'RECURRENCE-ID') atual.recId = quando(f);
    else if (f.nome === 'EXDATE') f.valor.split(',').forEach(v => { const q = quando({ ...f, valor: v }); if (q) atual.exdates.add(q.dia); });
  }

  // Ocorrências alteradas ou canceladas de um evento que se repete.
  const trocas = {};
  eventos.filter(e => e.recId && e.uid).forEach(e => { (trocas[e.uid] = trocas[e.uid] || new Set()).add(e.recId.dia); });

  const out = [];
  const por = (e, dia) => {
    if (dia < de || dia > ate) return;
    // Evento de dia inteiro com vários dias (ex.: férias) aparece em cada dia.
    const dur = e.ini.hora === '' && e.fim && e.fim.hora === '' ? Math.min(31, Math.max(1, difDias(e.ini.dia, e.fim.dia))) : 1;
    for (let k = 0; k < dur; k++) { const s = mais(dia, k); if (s >= de && s <= ate) out.push({ date: s, hora: e.ini.hora, title: e.title || '(sem título)', ...(e.local ? { local: e.local } : {}) }); }
  };
  for (const e of eventos) {
    if (!e.ini || e.status === 'CANCELLED') continue;
    if (!e.rrule || e.recId) { por(e, e.ini.dia); continue; }
    const r = e.rrule, fimRegra = r.UNTIL ? quando({ params: {}, valor: r.UNTIL }).dia : null;
    const limite = fimRegra && fimRegra < ate ? fimRegra : ate, maxN = r.COUNT ? +r.COUNT : Infinity, pulos = trocas[e.uid] || new Set();
    let n = 0;
    for (let s = e.ini.dia, i = 0; s <= limite && n < maxN && i < 20000; s = mais(s, 1), i++) {
      if (s !== e.ini.dia && !casaRegra(r, e.ini.dia, s)) continue;
      n++;
      if (!e.exdates.has(s) && !pulos.has(s)) por(e, s);
    }
  }
  return out.sort((a, b) => (a.date + (a.hora || '99')).localeCompare(b.date + (b.hora || '99')));
}

export const fonteDe = u => (/icloud\.com/.test(u) ? 'apple' : 'google');

export async function buscarAgenda(link) {
  const r = await fetch(link, { headers: { 'User-Agent': 'Mozilla/5.0 (painel pessoal)' } });
  if (r.status === 404 || r.status === 403) throw new Error('A agenda não reconheceu esse endereço. Copie o link de novo.');
  if (!r.ok) throw new Error('O Google Agenda não respondeu agora. Tente de novo daqui a pouco.');
  const txt = await r.text();
  if (!txt.includes('BEGIN:VCALENDAR')) throw new Error('Esse endereço não trouxe uma agenda. Confira se copiou o endereço secreto no formato iCal.');
  const hj = partes(Date.now(), TZ), hoje = `${hj.y}-${pad(hj.m)}-${pad(hj.d)}`;
  const nome = (txt.match(/^X-WR-CALNAME:(.*)$/m) || [])[1];
  return { nome: nome ? desescapar(nome) : '', eventos: lerIcs(txt, mais(hoje, -90), mais(hoje, 400)) };
}
