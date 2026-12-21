// painel/arquivos.js
// Aba "Arquivos": uma pastinha tipo Drive para fotos, prints, PDFs e documentos.
// Os arquivos ficam no Supabase Storage (balde privado "arquivos"), cada pessoa na própria pasta.
// A ponte com o banco está em supa.js (window.arquivosDoPainel).
(function () {
  const LIMITE_TOTAL = 1024 * 1024 * 1024; // plano grátis do Supabase: 1 GB
  const LIMITE_ARQ = 50 * 1024 * 1024;     // 50 MB por arquivo
  let raiz = null, lista = [], links = {}, busca = '', enviando = 0, carregado = false;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tam = b => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const ext = n => ((n.match(/\.([a-z0-9]{1,5})$/i) || [])[1] || '').toUpperCase();
  const ehImagem = a => /^image\//.test(a.tipo) || /\.(jpe?g|png|gif|webp|svg|heic)$/i.test(a.nome);
  const dataBr = iso => iso ? new Date(iso).toLocaleDateString('pt-BR') : '';
  const aviso = t => (typeof avisar === 'function' ? avisar(t) : alert(t));
  const perguntar = async t => (typeof confirmar === 'function' ? confirmar(t) : confirm(t));
  const api = () => window.arquivosDoPainel;

  async function carregar() {
    try {
      lista = await api().listar();
      links = await api().links(lista.map(a => a.caminho));
      carregado = true;
    } catch (e) {
      carregado = false;
      aviso('Não consegui abrir seus arquivos agora. Confira a internet e tente de novo.');
    }
    desenhar();
  }

  async function enviar(arquivos) {
    const fila = Array.from(arquivos || []);
    if (!fila.length) return;
    const grandes = fila.filter(f => f.size > LIMITE_ARQ);
    if (grandes.length) aviso(`${grandes.map(f => f.name).join(', ')}: passa de 50 MB, não dá para guardar aqui.`);
    const ok = fila.filter(f => f.size <= LIMITE_ARQ);
    enviando += ok.length; desenhar();
    let erros = 0;
    for (const f of ok) {
      try { await api().enviar(f); } catch (e) { erros++; }
      enviando--; desenhar();
    }
    if (erros) aviso(erros === 1 ? 'Um arquivo não foi enviado. Tente de novo.' : `${erros} arquivos não foram enviados. Tente de novo.`);
    await carregar();
  }

  async function baixar(caminho) {
    const a = lista.find(x => x.caminho === caminho); if (!a) return;
    try {
      const url = await api().link(caminho, a.nome);
      const el = document.createElement('a'); el.href = url; el.download = a.nome; el.rel = 'noopener';
      document.body.appendChild(el); el.click(); el.remove();
    } catch (e) { aviso('Não consegui baixar agora. Tente de novo.'); }
  }

  async function apagar(caminho) {
    const a = lista.find(x => x.caminho === caminho); if (!a) return;
    if (!(await perguntar(`Apagar "${a.nome}"? Não dá para desfazer.`))) return;
    try { await api().apagar(caminho); lista = lista.filter(x => x.caminho !== caminho); desenhar(); aviso('Arquivo apagado.'); }
    catch (e) { aviso('Não consegui apagar agora. Tente de novo.'); }
  }

  function cartao(a) {
    const url = links[a.caminho] || '';
    const capa = ehImagem(a) && url
      ? `<img src="${esc(url)}" alt="" loading="lazy" />`
      : `<span class="arq-ext">${esc(ext(a.nome) || 'ARQ')}</span>`;
    return `<div class="arq-card">
      <a class="arq-capa" href="${esc(url)}" target="_blank" rel="noopener" title="Abrir">${capa}</a>
      <div class="arq-info"><strong title="${esc(a.nome)}">${esc(a.nome)}</strong><small>${tam(a.tamanho)} · ${dataBr(a.criado)}</small></div>
      <div class="arq-acoes">
        <a href="${esc(url)}" target="_blank" rel="noopener">Abrir</a>
        <button type="button" data-baixar="${esc(a.caminho)}">Baixar</button>
        <button type="button" class="arq-apagar" data-apagar="${esc(a.caminho)}" aria-label="Apagar ${esc(a.nome)}">Apagar</button>
      </div>
    </div>`;
  }

  function desenhar() {
    if (!raiz) return;
    const usado = lista.reduce((s, a) => s + (a.tamanho || 0), 0);
    const q = busca.trim().toLowerCase();
    const vis = q ? lista.filter(a => a.nome.toLowerCase().includes(q)) : lista;
    const grade = !carregado && !lista.length ? '<div class="empty-state">Abrindo seus arquivos…</div>'
      : !lista.length ? '<div class="empty-state">Nenhum arquivo ainda. Toque em <strong>+ Guardar arquivos</strong> para enviar fotos, prints ou PDFs.</div>'
      : !vis.length ? '<div class="empty-state">Nada com esse nome.</div>'
      : `<div class="arq-grade">${vis.map(cartao).join('')}</div>`;
    raiz.innerHTML = `
      <div class="arq-topo">
        <label class="btn-primary arq-enviar">+ Guardar arquivos<input type="file" multiple hidden id="arq-input" /></label>
        <input type="search" class="search-input" id="arq-busca" placeholder="Buscar pelo nome…" value="${esc(busca)}" />
        <span class="arq-uso">${lista.length} ${lista.length === 1 ? 'arquivo' : 'arquivos'} · ${tam(usado)} de 1 GB</span>
      </div>
      ${enviando ? `<div class="arq-enviando">Enviando ${enviando} ${enviando === 1 ? 'arquivo' : 'arquivos'}…</div>` : ''}
      <div class="arq-solta" id="arq-solta">Você também pode arrastar arquivos para cá. Fotos, prints, PDFs e documentos de até 50 MB. Só você vê.</div>
      ${grade}`;
    raiz.querySelector('#arq-input').addEventListener('change', ev => { enviar(ev.target.files); ev.target.value = ''; });
    const b = raiz.querySelector('#arq-busca');
    b.addEventListener('input', () => { busca = b.value; const pos = b.selectionStart; desenhar(); const nb = raiz.querySelector('#arq-busca'); nb.focus(); nb.setSelectionRange(pos, pos); });
    raiz.querySelectorAll('[data-baixar]').forEach(el => el.addEventListener('click', () => baixar(el.dataset.baixar)));
    raiz.querySelectorAll('[data-apagar]').forEach(el => el.addEventListener('click', () => apagar(el.dataset.apagar)));
    if (usado > LIMITE_TOTAL * 0.9) raiz.querySelector('.arq-uso').classList.add('cheio');
  }

  function ligarArrastar(alvo) {
    ['dragenter', 'dragover'].forEach(t => alvo.addEventListener(t, ev => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); alvo.classList.add('arrastando'); } }));
    ['dragleave', 'drop'].forEach(t => alvo.addEventListener(t, ev => { if (t === 'dragleave' && alvo.contains(ev.relatedTarget)) return; alvo.classList.remove('arrastando'); }));
    alvo.addEventListener('drop', ev => { if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); enviar(ev.dataTransfer.files); } });
  }

  const css = `
  .arq-topo{display:flex;gap:.7rem;align-items:center;flex-wrap:wrap;margin-bottom:.8rem}
  .arq-topo .search-input{flex:1;min-width:160px;max-width:320px}
  .arq-enviar{display:inline-flex;align-items:center;cursor:pointer}
  .arq-uso{color:var(--muted);font-size:.82rem;margin-left:auto}
  .arq-uso.cheio{color:var(--danger);font-weight:500}
  .arq-solta{border:1.5px dashed var(--border);border-radius:12px;padding:.8rem 1rem;color:var(--muted);font-size:.84rem;margin-bottom:1rem;text-align:center}
  .arrastando .arq-solta{border-color:var(--gold);background:var(--card);color:var(--gold)}
  .arq-enviando{background:var(--info-bg);color:var(--info);border-radius:10px;padding:.5rem .9rem;font-size:.85rem;margin-bottom:.8rem}
  .arq-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:.9rem}
  .arq-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
  .arq-capa{display:flex;align-items:center;justify-content:center;aspect-ratio:4/3;background:var(--card);text-decoration:none;overflow:hidden}
  .arq-capa img{width:100%;height:100%;object-fit:cover;display:block}
  .arq-ext{font-weight:600;letter-spacing:.08em;color:var(--gold);font-size:1.1rem;border:1.5px solid var(--gold-light);border-radius:8px;padding:.5rem .8rem;background:var(--surface)}
  .arq-info{padding:.6rem .75rem .2rem;display:flex;flex-direction:column;min-width:0}
  .arq-info strong{font-weight:500;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .arq-info small{color:var(--muted);font-size:.75rem}
  .arq-acoes{display:flex;gap:.2rem;padding:.3rem .5rem .6rem;flex-wrap:wrap}
  .arq-acoes a,.arq-acoes button{background:none;border:none;font:inherit;font-size:.78rem;color:var(--gold);cursor:pointer;padding:.25rem .35rem;text-decoration:none;border-radius:6px}
  .arq-acoes a:hover,.arq-acoes button:hover{background:var(--card)}
  .arq-acoes .arq-apagar{color:var(--muted);margin-left:auto}
  .arq-acoes .arq-apagar:hover{color:var(--danger)}
  @media (max-width:600px){.arq-solta{display:none}.arq-grade{grid-template-columns:repeat(2,1fr);gap:.6rem}.arq-uso{margin-left:0;width:100%}.arq-topo .search-input{max-width:none}}
  `;
  const estilo = document.createElement('style'); estilo.textContent = css; document.head.appendChild(estilo);

  window.Arquivos = {
    render(container) {
      if (raiz !== container) { raiz = container; ligarArrastar(container); }
      desenhar();
      carregar();
    },
  };
})();
