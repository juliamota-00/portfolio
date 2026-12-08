// painel/curriculo.js
// Aba "Currículos": três modelos, formulário com pré-visualização e baixar em PDF (pelo "Salvar como PDF" do navegador).
// Dados salvos no mesmo lugar dos outros dados do painel (data/users/<id>/curriculos), separados por pessoa.
(function () {
  const CHAVE = 'curriculos';
  const MODELOS = { classico: 'Clássico', moderno: 'Moderno', compacto: 'Compacto' };

  // Exemplo fictício para a demonstração (não é dado de ninguém).
  const DEMO = {
    modelo: 'moderno',
    dados: {
      nome: 'Maria Exemplo', cargo: 'Estagiária de Direito', email: 'maria@exemplo.com', telefone: '(11) 90000-0000',
      cidade: 'São Paulo, SP', linkedin: 'linkedin.com/in/maria-exemplo', site: '',
      resumo: 'Estudante de Direito no 4º ano, com interesse em direito civil e contratos. Organizada, boa redação e rotina de pesquisa de jurisprudência.',
      experiencias: [
        { cargo: 'Estagiária', empresa: 'Escritório Exemplo Advogados', periodo: '03/2025 – atual', descricao: 'Elaboração de petições simples, pesquisa de jurisprudência e controle de prazos.' },
      ],
      formacao: [{ curso: 'Bacharelado em Direito', instituicao: 'Universidade Exemplo', periodo: '2023 – 2027' }],
      cursos: [{ nome: 'Direito Civil: contratos', instituicao: 'Curso online', ano: '2025' }],
      habilidades: 'Pesquisa jurisdicional, redação jurídica, Word, Excel',
      idiomas: 'Inglês (intermediário)',
    },
  };

  const vazio = () => ({
    modelo: 'classico',
    dados: { nome: '', cargo: '', email: '', telefone: '', cidade: '', linkedin: '', site: '', resumo: '',
      experiencias: [], formacao: [], cursos: [], habilidades: '', idiomas: '' },
  });

  let estado = vazio();
  let carregou = false;
  let raiz = null;
  let timer = null;
  let statusMsg = '';
  let textoImportado = '';

  // ---------- armazenamento ----------
  async function carregar() {
    if (window.DEMO) { carregou = true; return JSON.parse(JSON.stringify(DEMO)); }
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      const id = await user.id();
      const snap = await db.collection('data/users/' + id).doc(CHAVE).get();
      carregou = true;
      if (!snap.exists) return vazio();
      const v = JSON.parse(JSON.stringify(snap.data()));
      return { ...vazio(), ...v, dados: { ...vazio().dados, ...(v.dados || {}) } };
    } catch (e) {
      carregou = false; // não grava nada se não conseguiu ler, para não apagar dados existentes
      return vazio();
    }
  }

  async function salvar() {
    if (!carregou || window.DEMO) return;
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      const id = await user.id();
      await db.collection('data/users/' + id).doc(CHAVE).set(JSON.parse(JSON.stringify(estado)));
    } catch (e) {
      alert('Não consegui salvar o currículo. Confira a internet e tente de novo.');
    }
  }
  const salvarDepois = () => { clearTimeout(timer); timer = setTimeout(salvar, 500); };

  // ---------- helpers ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lista = txt => String(txt || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  const temConteudo = arr => arr.some(x => String(x || '').trim());

  // ---------- formulário ----------
  const CAMPO = (rotulo, campo, valor, tipo) => {
    const v = esc(valor);
    const input = tipo === 'area'
      ? `<textarea rows="3" data-campo="${campo}" placeholder="">${v}</textarea>`
      : `<input type="text" data-campo="${campo}" value="${v}" />`;
    return `<label class="cv-campo"><span>${rotulo}</span>${input}</label>`;
  };

  function blocoLista(chave, titulo, campos, nova) {
    const itens = estado.dados[chave];
    const linhas = itens.map((it, i) => `
      <div class="cv-item">
        ${campos.map(([f, r]) => `<label class="cv-campo"><span>${r}</span><input type="text" data-lista="${chave}" data-idx="${i}" data-f="${f}" value="${esc(it[f])}" /></label>`).join('')}
        <button type="button" class="cv-x" data-acao="rm" data-lista="${chave}" data-idx="${i}" aria-label="Remover">Remover</button>
      </div>`).join('');
    return `<fieldset class="cv-bloco"><legend>${titulo}</legend>${linhas}
      <button type="button" class="cv-add" data-acao="add" data-lista="${chave}" data-novo='${esc(JSON.stringify(nova))}'>+ Adicionar</button></fieldset>`;
  }

  function formulario() {
    const d = estado.dados;
    return `
      <div class="cv-topo">
        <div class="cv-modelos">
          ${Object.entries(MODELOS).map(([k, r]) => `<button type="button" class="cv-modelo${estado.modelo === k ? ' on' : ''}" data-acao="modelo" data-valor="${k}">${r}</button>`).join('')}
        </div>
        <div class="cv-acoes">
          <label class="cv-pdf cv-pdf-in">Importar de PDF<input type="file" accept="application/pdf" class="cv-arquivo" hidden /></label>
          <button type="button" class="cv-pdf" data-acao="pdf">Baixar em PDF</button>
        </div>
      </div>
      <p class="cv-dica">Já tem um currículo em PDF? Importe e os campos são preenchidos sozinhos: confira e ajuste. A leitura acontece só no seu navegador, o arquivo não é enviado a lugar nenhum. Para baixar o currículo montado aqui, use "Baixar em PDF" e escolha "Salvar como PDF" na janela de impressão.</p>
      ${statusMsg ? `<p class="cv-status">${esc(statusMsg)}</p>` : ''}
      ${textoImportado ? `<details class="cv-texto"><summary>Ver o texto lido do PDF</summary><textarea readonly rows="8">${esc(textoImportado)}</textarea></details>` : ''}
      <div class="cv-grade">
        <div class="cv-form">
          <fieldset class="cv-bloco"><legend>Dados pessoais</legend>
            ${CAMPO('Nome completo', 'nome', d.nome)}
            ${CAMPO('Cargo ou objetivo', 'cargo', d.cargo)}
            ${CAMPO('E-mail', 'email', d.email)}
            ${CAMPO('Telefone', 'telefone', d.telefone)}
            ${CAMPO('Cidade', 'cidade', d.cidade)}
            ${CAMPO('LinkedIn', 'linkedin', d.linkedin)}
            ${CAMPO('Site ou portfólio', 'site', d.site)}
          </fieldset>
          <fieldset class="cv-bloco"><legend>Resumo</legend>${CAMPO('Resumo profissional', 'resumo', d.resumo, 'area')}</fieldset>
          ${blocoLista('experiencias', 'Experiência e estágios', [['cargo', 'Cargo'], ['empresa', 'Empresa'], ['periodo', 'Período'], ['descricao', 'Atividades']], { cargo: '', empresa: '', periodo: '', descricao: '' })}
          ${blocoLista('formacao', 'Formação', [['curso', 'Curso'], ['instituicao', 'Instituição'], ['periodo', 'Período']], { curso: '', instituicao: '', periodo: '' })}
          ${blocoLista('cursos', 'Cursos e extensões', [['nome', 'Curso'], ['instituicao', 'Instituição'], ['ano', 'Ano']], { nome: '', instituicao: '', ano: '' })}
          <fieldset class="cv-bloco"><legend>Habilidades e idiomas</legend>
            ${CAMPO('Habilidades (separe por vírgula)', 'habilidades', d.habilidades)}
            ${CAMPO('Idiomas', 'idiomas', d.idiomas)}
          </fieldset>
        </div>
        <div class="cv-previa"><div id="curriculo-folha" class="cv-folha">${modelo()}</div></div>
      </div>`;
  }

  // ---------- os três modelos ----------
  function secao(titulo, conteudo) {
    if (!conteudo) return '';
    return `<section class="cv-sec"><h2>${titulo}</h2>${conteudo}</section>`;
  }
  const contatos = d => [d.email, d.telefone, d.cidade, d.linkedin, d.site].filter(x => String(x || '').trim()).map(esc);
  const experiencias = d => d.experiencias.filter(x => temConteudo(Object.values(x))).map(x => `
    <div class="cv-entrada"><div class="cv-linha"><strong>${esc(x.cargo)}${x.empresa ? ' · ' + esc(x.empresa) : ''}</strong><span>${esc(x.periodo)}</span></div>${x.descricao ? `<p>${esc(x.descricao)}</p>` : ''}</div>`).join('');
  const formacao = d => d.formacao.filter(x => temConteudo(Object.values(x))).map(x => `
    <div class="cv-entrada"><div class="cv-linha"><strong>${esc(x.curso)}</strong><span>${esc(x.periodo)}</span></div><p>${esc(x.instituicao)}</p></div>`).join('');
  const cursos = d => d.cursos.filter(x => temConteudo(Object.values(x))).map(x => `
    <div class="cv-entrada"><div class="cv-linha"><strong>${esc(x.nome)}</strong><span>${esc(x.ano)}</span></div><p>${esc(x.instituicao)}</p></div>`).join('');
  const habilidades = d => lista(d.habilidades).map(esc).join(' · ');

  function modeloClassico(d) {
    return `<div class="cv cv-classico">
      <header><h1>${esc(d.nome) || 'Seu nome'}</h1>${d.cargo ? `<p class="cv-cargo">${esc(d.cargo)}</p>` : ''}<p class="cv-contato">${contatos(d).join(' · ')}</p></header>
      ${secao('Resumo', d.resumo ? `<p>${esc(d.resumo)}</p>` : '')}
      ${secao('Experiência', experiencias(d))}
      ${secao('Formação', formacao(d))}
      ${secao('Cursos e extensões', cursos(d))}
      ${secao('Habilidades', habilidades(d) ? `<p>${habilidades(d)}</p>` : '')}
      ${secao('Idiomas', d.idiomas ? `<p>${esc(d.idiomas)}</p>` : '')}
    </div>`;
  }

  function modeloModerno(d) {
    return `<div class="cv cv-moderno">
      <aside>
        <h1>${esc(d.nome) || 'Seu nome'}</h1>
        ${d.cargo ? `<p class="cv-cargo">${esc(d.cargo)}</p>` : ''}
        <div class="cv-lado"><h3>Contato</h3>${contatos(d).map(c => `<p>${c}</p>`).join('')}</div>
        ${habilidades(d) ? `<div class="cv-lado"><h3>Habilidades</h3><p>${habilidades(d)}</p></div>` : ''}
        ${d.idiomas ? `<div class="cv-lado"><h3>Idiomas</h3><p>${esc(d.idiomas)}</p></div>` : ''}
      </aside>
      <main>
        ${secao('Resumo', d.resumo ? `<p>${esc(d.resumo)}</p>` : '')}
        ${secao('Experiência', experiencias(d))}
        ${secao('Formação', formacao(d))}
        ${secao('Cursos e extensões', cursos(d))}
      </main>
    </div>`;
  }

  function modeloCompacto(d) {
    return `<div class="cv cv-compacto">
      <header><h1>${esc(d.nome) || 'Seu nome'}</h1><p class="cv-contato">${d.cargo ? esc(d.cargo) + ' · ' : ''}${contatos(d).join(' · ')}</p></header>
      ${secao('Resumo', d.resumo ? `<p>${esc(d.resumo)}</p>` : '')}
      ${secao('Experiência', experiencias(d))}
      ${secao('Formação', formacao(d))}
      ${secao('Cursos', cursos(d))}
      ${secao('Competências', [habilidades(d) ? `<p><b>Habilidades:</b> ${habilidades(d)}</p>` : '', d.idiomas ? `<p><b>Idiomas:</b> ${esc(d.idiomas)}</p>` : ''].join(''))}
    </div>`;
  }

  function modelo() {
    const d = estado.dados;
    if (estado.modelo === 'moderno') return modeloModerno(d);
    if (estado.modelo === 'compacto') return modeloCompacto(d);
    return modeloClassico(d);
  }

  function atualizarPrevia() {
    const folha = document.getElementById('curriculo-folha');
    if (folha) folha.innerHTML = modelo();
  }

  // ---------- eventos ----------
  function ligarEventos() {
    raiz.addEventListener('change', ev => {
      const el = ev.target;
      if (el.classList && el.classList.contains('cv-arquivo')) importarArquivo(el.files && el.files[0], el);
    });

    raiz.addEventListener('input', ev => {
      const el = ev.target;
      if (el.dataset.campo) {
        estado.dados[el.dataset.campo] = el.value;
      } else if (el.dataset.lista) {
        const it = estado.dados[el.dataset.lista][Number(el.dataset.idx)];
        if (it) it[el.dataset.f] = el.value;
      } else return;
      atualizarPrevia();
      salvarDepois();
    });

    raiz.addEventListener('click', ev => {
      const b = ev.target.closest('[data-acao]');
      if (!b) return;
      const acao = b.dataset.acao;
      if (acao === 'modelo') { estado.modelo = b.dataset.valor; desenhar(); salvarDepois(); }
      else if (acao === 'add') { estado.dados[b.dataset.lista].push(JSON.parse(b.dataset.novo)); desenhar(); salvarDepois(); }
      else if (acao === 'rm') { estado.dados[b.dataset.lista].splice(Number(b.dataset.idx), 1); desenhar(); salvarDepois(); }
      else if (acao === 'pdf') baixarPdf();
    });
  }

  function baixarPdf() {
    const tituloOriginal = document.title;
    const nome = (estado.dados.nome || 'curriculo').trim().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, '_');
    document.title = 'Curriculo_' + (nome || 'curriculo');
    document.body.classList.add('cv-imprimindo');
    const fim = () => {
      document.body.classList.remove('cv-imprimindo');
      document.title = tituloOriginal;
      window.removeEventListener('afterprint', fim);
    };
    window.addEventListener('afterprint', fim);
    window.print();
  }


  // ---------- importar de PDF (tudo no navegador) ----------
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let pdfjsPronto = null;
  function carregarPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPronto) return pdfjsPronto;
    pdfjsPronto = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = PDFJS + 'pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => erro(new Error('pdf.js'));
      document.head.appendChild(s);
    });
    return pdfjsPronto;
  }

  async function textoDoPdf(arquivo) {
    const lib = await carregarPdfJs();
    const pdf = await lib.getDocument({ data: await arquivo.arrayBuffer() }).promise;
    let saida = '';
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      let y = null, linha = '';
      for (const it of tc.items) {
        const ny = Math.round(it.transform[5]);
        if (y !== null && Math.abs(ny - y) > 2) { saida += linha.trim() + '\n'; linha = ''; }
        linha += it.str + ' ';
        y = ny;
      }
      saida += linha.trim() + '\n';
    }
    return saida;
  }

  // Quebra um bloco (experiência ou formação) em entradas: cada linha com período começa uma nova.
  function entradas(linhas) {
    const RE = /((?:\d{2}\/)?\d{4}|[a-zç]{3,9}\.?\s+de\s+\d{4})\s*(?:-|–|—|a|até)\s*((?:\d{2}\/)?\d{4}|atual|atualmente|presente|hoje)/i;
    const saida = [];
    let anterior = '';
    for (const l of linhas) {
      const m = l.match(RE);
      if (m) {
        const titulo = l.replace(m[0], '').replace(/^[\s|·•\-–—]+|[\s|·•\-–—]+$/g, '').trim() || anterior;
        saida.push({ titulo, periodo: m[0].trim(), linhas: [] });
      } else if (saida.length) saida[saida.length - 1].linhas.push(l);
      anterior = l;
    }
    return saida;
  }

  // Interpreta o texto do PDF e devolve os campos encontrados (os que não achar ficam de fora).
  function interpretar(texto) {
    const linhas = texto.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const todo = linhas.join('\n');
    const d = {};
    const mail = todo.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/); if (mail) d.email = mail[0];
    const tel = todo.match(/\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/); if (tel) d.telefone = tel[0].trim();
    const li = todo.match(/linkedin\.com\/[^\s|,;]+/i); if (li) d.linkedin = li[0];
    const nomeL = linhas.find(l => l.length <= 60 && !/[@\d|•·]/.test(l) && l.split(' ').length <= 6);
    if (nomeL) {
      d.nome = nomeL;
      const seg = linhas[linhas.indexOf(nomeL) + 1];
      if (seg && seg.length <= 60 && !/[@\d|•·]/.test(seg)) d.cargo = seg;
    }
    const SEC = [
      ['resumo', /^(resumo|perfil|sobre( mim)?|objetivo)/i],
      ['experiencias', /^(experi[eê]ncia|est[aá]gio|hist[oó]rico profissional)/i],
      ['cursos', /^(cursos?|certifica[cç][oõ]es|extens[aã]o|forma[cç][aã]o complementar)/i],
      ['formacao', /^(forma[cç][aã]o|educa[cç][aã]o)/i],
      ['habilidades', /^(habilidades|compet[eê]ncias|conhecimentos|skills)/i],
      ['idiomas', /^idiomas?/i],
    ];
    const blocos = {};
    let atual = null;
    for (const l of linhas) {
      const h = l.length <= 40 ? SEC.find(([, re]) => re.test(l)) : null;
      if (h) { atual = h[0]; blocos[atual] = blocos[atual] || []; continue; }
      if (atual) blocos[atual].push(l);
    }
    if (blocos.resumo) d.resumo = blocos.resumo.join(' ');
    if (blocos.experiencias) d.experiencias = entradas(blocos.experiencias).map(e => {
      // "Cargo · Empresa" na mesma linha do período; senão, a empresa é a primeira linha depois.
      const partes = e.titulo.split(/\s*[·|•]\s*|\s+[-–—]\s+/);
      const noTitulo = partes.length > 1;
      return { cargo: partes[0], empresa: noTitulo ? partes.slice(1).join(' · ') : (e.linhas[0] || ''), periodo: e.periodo, descricao: (noTitulo ? e.linhas : e.linhas.slice(1)).join(' ') };
    });
    if (blocos.formacao) d.formacao = entradas(blocos.formacao).map(e => ({ curso: e.titulo, instituicao: e.linhas[0] || '', periodo: e.periodo }));
    if (blocos.cursos) d.cursos = blocos.cursos.filter(l => l.length > 3).map(l => ({ nome: l.replace(/\b(19|20)\d{2}\b/, '').replace(/[|·•\-–—]+\s*$/, '').trim(), instituicao: '', ano: (l.match(/\b(19|20)\d{2}\b/) || [''])[0] }));
    if (blocos.habilidades) d.habilidades = blocos.habilidades.join(' ').split(/[•·▪●,;|]|\s{2,}/).map(s => s.trim()).filter(Boolean).join(', ');
    if (blocos.idiomas) d.idiomas = blocos.idiomas.join(', ');
    return d;
  }

  // Só troca os campos que vieram preenchidos; o resto continua como estava.
  function mesclar(atual, novo) {
    const out = { ...atual };
    for (const k of Object.keys(novo)) {
      const v = novo[k];
      if (Array.isArray(v)) { if (v.length) out[k] = v; }
      else if (String(v || '').trim()) out[k] = v;
    }
    return out;
  }

  async function importarArquivo(arquivo, el) {
    if (!arquivo) return;
    statusMsg = 'Lendo o PDF…';
    desenhar();
    try {
      const texto = await textoDoPdf(arquivo);
      if (!texto.trim()) {
        statusMsg = 'Não achei texto nesse arquivo. Se for uma foto ou digitalização, o PDF não tem texto para ler. Tente o PDF original do currículo.';
      } else {
        estado.dados = mesclar(estado.dados, interpretar(texto));
        textoImportado = texto;
        statusMsg = 'Pronto! Confira os campos abaixo e ajuste o que precisar.';
        salvarDepois();
      }
    } catch (e) {
      statusMsg = 'Não consegui ler esse PDF. Tente de novo ou preencha os campos à mão.';
    }
    if (el) el.value = '';
    desenhar();
  }

  // ---------- estilos ----------
  const CSS = `
  .cv-topo { display:flex; justify-content:space-between; align-items:center; gap:.75rem; flex-wrap:wrap; margin-bottom:.5rem; }
  .cv-modelos { display:flex; gap:.4rem; flex-wrap:wrap; }
  .cv-modelo { background:var(--surface); border:1px solid var(--border); border-radius:99px; padding:.35rem .9rem; font-family:inherit; font-size:.74rem; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); cursor:pointer; }
  .cv-modelo.on { background:var(--gold); border-color:var(--gold); color:#fff; }
  .cv-pdf { background:var(--gold); color:#fff; border:none; border-radius:4px; padding:.55rem 1.1rem; font-family:inherit; font-size:.78rem; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; }
  .cv-pdf:hover { background:var(--gold-light); }
  .cv-acoes { display:flex; gap:.5rem; flex-wrap:wrap; }
  .cv-pdf-in { display:inline-block; cursor:pointer; }
  .cv-status { font-size:.84rem; color:var(--gold); margin:.2rem 0 .6rem; }
  .cv-texto { font-size:.8rem; margin:0 0 .8rem; }
  .cv-texto textarea { width:100%; font-family:inherit; font-size:.78rem; background:var(--bg); border:1px solid var(--border); border-radius:4px; padding:.5rem; }
  .cv-dica { font-size:.82rem; color:var(--muted); margin:.4rem 0 1rem; }
  .cv-grade { display:grid; grid-template-columns: minmax(280px, 1fr) minmax(300px, 1.1fr); gap:1.25rem; align-items:start; }
  @media (max-width: 900px) { .cv-grade { grid-template-columns: 1fr; } }
  .cv-form { display:flex; flex-direction:column; gap:1rem; }
  .cv-bloco { background:var(--surface); border:1px solid var(--border); border-radius:8px; padding:.9rem 1rem 1rem; }
  .cv-bloco legend { font-family:'Playfair Display', serif; font-size:1rem; padding:0 .4rem; }
  .cv-campo { display:flex; flex-direction:column; gap:.25rem; margin:.5rem 0; }
  .cv-campo span { font-size:.68rem; letter-spacing:.1em; text-transform:uppercase; color:var(--muted); }
  .cv-campo input, .cv-campo textarea { width:100%; background:var(--bg); border:1px solid var(--border); border-radius:4px; padding:.5rem .6rem; font-family:inherit; font-size:.88rem; color:var(--text); }
  .cv-item { border-top:1px dashed var(--border); padding-top:.4rem; margin-top:.4rem; }
  .cv-x { background:none; border:none; color:var(--danger); font-family:inherit; font-size:.74rem; cursor:pointer; padding:.2rem 0; }
  .cv-add { background:none; border:1px dashed var(--gold); color:var(--gold); border-radius:4px; padding:.4rem .8rem; font-family:inherit; font-size:.76rem; cursor:pointer; margin-top:.5rem; }
  .cv-previa { position:sticky; top:1rem; background:#e9e4e7; border-radius:8px; padding:1rem; overflow:auto; }
  .cv-folha { background:#fff; color:#222; width:100%; max-width:794px; margin:0 auto; min-height:1123px; box-shadow:0 4px 20px rgba(0,0,0,.15); padding:48px 52px; font-size:12.5px; line-height:1.5; }
  .cv h1 { margin:0; font-weight:700; }
  .cv h2 { margin:14px 0 6px; font-size:11px; letter-spacing:.14em; text-transform:uppercase; }
  .cv p { margin:2px 0; }
  .cv-cargo { color:#555; font-size:13px; }
  .cv-contato { color:#555; font-size:11.5px; }
  .cv-linha { display:flex; justify-content:space-between; gap:10px; }
  .cv-linha span { color:#666; white-space:nowrap; font-size:11.5px; }
  .cv-entrada { margin-bottom:8px; }
  /* Clássico */
  .cv-classico { font-family: Georgia, 'Times New Roman', serif; }
  .cv-classico header { text-align:center; border-bottom:1.5px solid #222; padding-bottom:10px; margin-bottom:6px; }
  .cv-classico h1 { font-size:26px; letter-spacing:.04em; }
  .cv-classico h2 { border-bottom:1px solid #bbb; padding-bottom:3px; }
  /* Moderno */
  .cv-moderno { display:grid; grid-template-columns: 34% 1fr; gap:0; margin:-48px -52px; min-height:1123px; font-family:'DM Sans', Arial, sans-serif; }
  .cv-moderno aside { background:#7a2a46; color:#fdf1f5; padding:48px 22px; }
  .cv-moderno aside h1 { font-size:21px; color:#fff; }
  .cv-moderno aside .cv-cargo { color:#f4c7d7; }
  .cv-moderno aside h3 { font-size:10px; letter-spacing:.14em; text-transform:uppercase; color:#f4c7d7; margin:16px 0 4px; }
  .cv-moderno aside p { font-size:11.5px; }
  .cv-moderno main { padding:48px 30px; }
  .cv-moderno h2 { color:#7a2a46; border-bottom:2px solid #f4c7d7; padding-bottom:3px; }
  /* Compacto */
  .cv-compacto { font-family:Arial, Helvetica, sans-serif; font-size:11.5px; line-height:1.4; }
  .cv-compacto header h1 { font-size:18px; }
  .cv-compacto h2 { margin:10px 0 4px; font-size:10.5px; color:#333; border-bottom:1px solid #ddd; padding-bottom:2px; }
  .cv-compacto .cv-entrada { margin-bottom:5px; }
  .cv-compacto .cv-linha span { font-size:10.5px; }
  .cv-compacto p { margin:1px 0; }
  @media print {
    body.cv-imprimindo * { visibility: hidden !important; }
    body.cv-imprimindo #curriculo-folha, body.cv-imprimindo #curriculo-folha * { visibility: visible !important; }
    body.cv-imprimindo #curriculo-folha { position: absolute; left: 0; top: 0; width: 100%; max-width: none; min-height: 0; margin: 0; padding: 14mm; box-shadow: none; }
    body.cv-imprimindo .cv-moderno { margin: -14mm; min-height: 297mm; }
    body.cv-imprimindo .cv-moderno aside { padding: 14mm 6mm; }
    body.cv-imprimindo .cv-moderno main { padding: 14mm 8mm; }
    @page { size: A4; margin: 0; }
  }`;

  function injetarCss() {
    if (document.getElementById('curriculo-css')) return;
    const s = document.createElement('style');
    s.id = 'curriculo-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function desenhar() {
    if (!raiz) return;
    raiz.innerHTML = `<div class="curriculo-wrap">${formulario()}</div>`;
  }

  window.Curriculos = {
    async render(container) {
      injetarCss();
      if (!raiz) { raiz = container; ligarEventos(); }
      estado = await carregar();
      desenhar();
    },
  };
})();
