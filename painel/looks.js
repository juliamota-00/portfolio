// painel/looks.js
// Aba "Guarda-roupa": peças, looks, sugestões e o que falta para o mês presencial.
// Dados salvos no mesmo lugar dos outros dados do painel (data/users/<id>/guarda-roupa).
(function () {
  const CHAVE = 'guarda-roupa';
  const CATEGORIAS = ['Blusa', 'Calça', 'Saia', 'Vestido', 'Blazer', 'Sapato', 'Acessório', 'Casaco'];
  const OCASIOES = ['Trabalho', 'Fim de semana', 'Viagem', 'Coringa'];
  const ESTADOS = { usa: 'Usa', ajustar: 'Precisa ajustar', vender: 'Vender ou doar' };
  const NEUTRAS = ['preto', 'branco', 'bege', 'nude', 'marinho', 'cinza', 'marrom', 'off', 'creme', 'camel', 'vinho'];

  // Meta do mês presencial (5 dias por semana). Ajuste as quantidades se quiser.
  const META = [
    { categoria: 'Calça', qtd: 3, dica: 'alfaiataria: preta, cinza ou marinho, bege' },
    { categoria: 'Blusa', qtd: 4, dica: 'social branca + malhas lisas' },
    { categoria: 'Blazer', qtd: 1, dica: 'preto ou marinho' },
    { categoria: 'Sapato', qtd: 2, dica: 'nude médio e preto' },
  ];

  const DEMO = {
    pecas: [
      { id: 'd1', nome: 'Blusa social branca', cor: 'branca', categoria: 'Blusa', ocasiao: 'Trabalho', estado: 'usa', obs: '' },
      { id: 'd2', nome: 'Calça de alfaiataria', cor: 'preta', categoria: 'Calça', ocasiao: 'Trabalho', estado: 'usa', obs: '' },
      { id: 'd3', nome: 'Salto nude médio', cor: 'nude', categoria: 'Sapato', ocasiao: 'Trabalho', estado: 'usa', obs: '' },
    ],
    looks: [{ id: 'l1', nome: 'Look primeiro dia', pecas: ['d1', 'd2', 'd3'] }],
  };

  let estado = { pecas: [], looks: [] };
  let carregou = false;
  let editandoPeca = null;

  function vazio() { return { pecas: [], looks: [] }; }

  async function carregar() {
    if (window.DEMO) { carregou = true; return structuredClone(DEMO); }
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      const id = await user.id();
      const snap = await db.collection('data/users/' + id).doc(CHAVE).get();
      carregou = true;
      return snap.exists ? JSON.parse(JSON.stringify(snap.data())) : vazio();
    } catch (e) {
      carregou = false; // não salva nada se não conseguiu ler: evita apagar dados existentes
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
      alert('Não consegui salvar. Confira a internet e tente de novo.');
    }
  }

  // ---------- helpers ----------
  function h(tag, attrs, filhos) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else if (v !== false && v != null) n.setAttribute(k, v);
    });
    (filhos || []).forEach(f => n.append(f));
    return n;
  }
  const select = (opcoes, valor, id) => h('select', { id }, opcoes.map(o => h('option', { value: o, text: o, selected: o === valor })));
  const pecaPorId = id => estado.pecas.find(p => p.id === id);
  const ehNeutra = p => NEUTRAS.some(c => (p.cor || '').toLowerCase().includes(c));
  const emUso = p => p.estado !== 'vender';

  // ---------- ações ----------
  async function adicionarPeca(dados) {
    if (editandoPeca) {
      Object.assign(pecaPorId(editandoPeca), dados);
      editandoPeca = null;
    } else {
      estado.pecas.push({ id: Date.now().toString(36), ...dados });
    }
    await salvar();
    desenhar();
  }

  async function removerPeca(id) {
    if (!confirm('Remover esta peça? Os looks que a usam também perdem ela.')) return;
    estado.pecas = estado.pecas.filter(p => p.id !== id);
    estado.looks.forEach(l => { l.pecas = l.pecas.filter(x => x !== id); });
    await salvar();
    desenhar();
  }

  async function salvarLook(nome, ids) {
    if (!nome.trim() || ids.length === 0) return false;
    estado.looks.push({ id: Date.now().toString(36), nome: nome.trim(), pecas: ids });
    await salvar();
    return true;
  }

  async function removerLook(id) {
    if (!confirm('Remover este look?')) return;
    estado.looks = estado.looks.filter(l => l.id !== id);
    await salvar();
    desenhar();
  }

  // ---------- sugestões ----------
  function sugerirLooks() {
    const base = estado.pecas.filter(p => emUso(p) && (p.ocasiao === 'Trabalho' || p.ocasiao === 'Coringa'));
    const blusas = base.filter(p => p.categoria === 'Blusa');
    const pernas = base.filter(p => p.categoria === 'Calça' || p.categoria === 'Saia');
    const vestidos = base.filter(p => p.categoria === 'Vestido');
    const sapatos = base.filter(p => p.categoria === 'Sapato');
    const blazers = base.filter(p => p.categoria === 'Blazer');
    const combos = [];

    blusas.forEach(b => pernas.forEach(q => sapatos.forEach(s => {
      combos.push({ pecas: [b, q, s], pontos: [b, q, s].filter(ehNeutra).length });
    })));
    vestidos.forEach(v => sapatos.forEach(s => {
      combos.push({ pecas: [v, s], pontos: [v, s].filter(ehNeutra).length });
    }));

    // Blazer é um bom "fechamento" para dias de reunião: acrescenta quando existir
    combos.forEach(c => {
      if (blazers.length && c.pecas.some(p => p.categoria === 'Calça' || p.categoria === 'Saia')) {
        c.pecas = [...c.pecas, blazers[0]];
        c.pontos += ehNeutra(blazers[0]) ? 1 : 0;
      }
    });

    return combos.sort((a, b) => b.pontos - a.pontos).slice(0, 8);
  }

  // ---------- telas ----------
  function bloco(titulo, conteudo) {
    return h('section', { class: 'gr-bloco' }, [h('h3', { text: titulo }), ...conteudo]);
  }

  function blocoFaltando() {
    const linhas = META.map(m => {
      const tem = estado.pecas.filter(p => emUso(p) && p.categoria === m.categoria &&
        (p.ocasiao === 'Trabalho' || p.ocasiao === 'Coringa')).length;
      const falta = Math.max(0, m.qtd - tem);
      return h('div', { class: 'gr-linha' }, [
        h('b', { text: m.categoria }),
        h('span', { text: `${tem} de ${m.qtd}` + (falta ? ` · faltam ${falta}` : ' · ok') }),
        h('small', { text: m.dica }),
      ]);
    });
    return bloco('O que falta para o mês presencial', [
      h('p', { class: 'gr-nota', text: 'Conte só peças em bom estado para trabalho ou coringa.' }),
      ...linhas,
    ]);
  }

  function formPeca() {
    const atual = editandoPeca ? pecaPorId(editandoPeca) : { nome: '', cor: '', categoria: CATEGORIAS[0], ocasiao: OCASIOES[0], estado: 'usa', obs: '' };
    const nome = h('input', { id: 'gr-nome', placeholder: 'Ex.: calça de alfaiataria', value: atual.nome });
    const cor = h('input', { id: 'gr-cor', placeholder: 'Cor', value: atual.cor });
    const obs = h('input', { id: 'gr-obs', placeholder: 'Obs. (ex.: precisa bainha)', value: atual.obs || '' });
    const cat = select(CATEGORIAS, atual.categoria, 'gr-cat');
    const oc = select(OCASIOES, atual.ocasiao, 'gr-oc');
    const est = select(Object.keys(ESTADOS), atual.estado, 'gr-est');
    est.replaceChildren(...Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k, text: v, selected: k === atual.estado })));
    const salvarBtn = h('button', {
      type: 'button', text: editandoPeca ? 'Salvar alteração' : 'Adicionar peça',
      onclick: () => {
        const n = nome.value.trim();
        if (!n) return alert('Escreva o nome da peça.');
        adicionarPeca({ nome: n, cor: cor.value.trim(), categoria: cat.value, ocasiao: oc.value, estado: est.value, obs: obs.value.trim() });
      },
    });
    const botoes = [salvarBtn];
    if (editandoPeca) botoes.push(h('button', { type: 'button', class: 'gr-ghost', text: 'Cancelar', onclick: () => { editandoPeca = null; desenhar(); } }));
    return bloco(editandoPeca ? 'Editar peça' : 'Adicionar peça', [
      h('div', { class: 'gr-grid' }, [
        h('label', {}, [h('span', { text: 'Nome' }), nome]),
        h('label', {}, [h('span', { text: 'Cor' }), cor]),
        h('label', {}, [h('span', { text: 'Categoria' }), cat]),
        h('label', {}, [h('span', { text: 'Ocasião' }), oc]),
        h('label', {}, [h('span', { text: 'Estado' }), est]),
        h('label', {}, [h('span', { text: 'Observação' }), obs]),
      ]),
      h('div', { class: 'gr-acoes' }, botoes),
    ]);
  }

  function listaPecas() {
    if (!estado.pecas.length) return [h('p', { class: 'gr-nota', text: 'Nenhuma peça cadastrada ainda. Comece pelas que você mais usa.' })];
    return CATEGORIAS.map(cat => {
      const itens = estado.pecas.filter(p => p.categoria === cat);
      if (!itens.length) return null;
      return h('div', { class: 'gr-cat' }, [
        h('h4', { text: `${cat} (${itens.length})` }),
        ...itens.map(p => h('div', { class: 'gr-peca' + (p.estado === 'vender' ? ' fora' : '') }, [
          h('div', {}, [
            h('b', { text: p.nome }),
            h('small', { text: ` · ${p.cor || 'sem cor'} · ${p.ocasiao} · ${ESTADOS[p.estado]}${p.obs ? ' · ' + p.obs : ''}` }),
          ]),
          h('span', { class: 'gr-links' }, [
            h('button', { type: 'button', class: 'gr-ghost', text: 'Editar', onclick: () => { editandoPeca = p.id; desenhar(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }),
            h('button', { type: 'button', class: 'gr-ghost', text: 'Remover', onclick: () => removerPeca(p.id) }),
          ]),
        ])),
      ]);
    }).filter(Boolean);
  }

  function formLook() {
    const nome = h('input', { id: 'gr-look-nome', placeholder: 'Ex.: look reunião de segunda' });
    const filtro = select(['Todas'].concat(OCASIOES), 'Todas', 'gr-look-filtro');
    const marcadas = new Set();
    const lista = h('div', { class: 'gr-checks' });
    const desenharChecks = () => {
      lista.replaceChildren(...estado.pecas.filter(emUso)
        .filter(p => filtro.value === 'Todas' || p.ocasiao === filtro.value)
        .map(p => h('label', { class: 'gr-check' }, [
          h('input', { type: 'checkbox', checked: marcadas.has(p.id), onchange: e => (e.target.checked ? marcadas.add(p.id) : marcadas.delete(p.id)) }),
          ' ' + p.nome,
        ])));
      if (!lista.childElementCount) lista.append(h('small', { text: 'Cadastre peças para montar looks.' }));
    };
    filtro.addEventListener('change', desenharChecks);
    desenharChecks();
    return bloco('Criar look', [
      h('label', {}, [h('span', { text: 'Nome do look' }), nome]),
      h('label', {}, [h('span', { text: 'Mostrar peças de' }), filtro]),
      lista,
      h('div', { class: 'gr-acoes' }, [
        h('button', {
          type: 'button', text: 'Salvar look',
          onclick: async () => {
            const ok = await salvarLook(nome.value, [...marcadas]);
            if (!ok) return alert('Dê um nome ao look e escolha pelo menos uma peça.');
            desenhar();
          },
        }),
      ]),
    ]);
  }

  function listaLooks() {
    if (!estado.looks.length) return [h('p', { class: 'gr-nota', text: 'Nenhum look salvo ainda. Crie um acima ou salve uma sugestão.' })];
    return estado.looks.map(l => {
      const nomes = l.pecas.map(pecaPorId).filter(Boolean).map(p => p.nome);
      return h('div', { class: 'gr-look' }, [
        h('div', {}, [h('b', { text: l.nome }), h('small', { text: nomes.length ? ' · ' + nomes.join(' + ') : ' · peças removidas' })]),
        h('button', { type: 'button', class: 'gr-ghost', text: 'Remover', onclick: () => removerLook(l.id) }),
      ]);
    });
  }

  function blocoSugestoes() {
    const combos = sugerirLooks();
    if (!combos.length) {
      return bloco('Sugestões de combinação', [h('p', { class: 'gr-nota', text: 'Cadastre pelo menos uma blusa, uma calça ou saia e um sapato para ver sugestões.' })]);
    }
    return bloco('Sugestões de combinação', [
      h('p', { class: 'gr-nota', text: 'Ordenadas pelas cores neutras (mais fáceis de combinar). Salve as que gostar.' }),
      ...combos.map((c, i) => h('div', { class: 'gr-look' }, [
        h('div', {}, [h('b', { text: 'Sugestão ' + (i + 1) }), h('small', { text: ' · ' + c.pecas.map(p => p.nome).join(' + ') })]),
        h('button', {
          type: 'button', class: 'gr-ghost', text: 'Salvar',
          onclick: async () => { await salvarLook('Sugestão ' + (estado.looks.length + 1), c.pecas.map(p => p.id)); desenhar(); },
        }),
      ])),
    ]);
  }

  // ---------- desenho ----------
  let raiz = null;
  function desenhar() {
    if (!raiz) return;
    raiz.replaceChildren(
      h('div', { class: 'gr-topo' }, [
        h('h2', { text: 'Guarda-roupa' }),
        h('small', { text: `${estado.pecas.length} peças · ${estado.looks.length} looks salvos` + (window.DEMO ? ' · exemplo de demonstração' : '') }),
      ]),
      blocoFaltando(),
      formPeca(),
      bloco('Minhas peças', listaPecas()),
      formLook(),
      bloco('Meus looks', listaLooks()),
      blocoSugestoes(),
      h('style', { text: ESTILO }),
    );
  }

  const ESTILO = `
  .gr-topo{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem}
  .gr-topo h2{font-family:'Playfair Display',serif;font-weight:400;margin:0;font-size:1.4rem}
  .gr-bloco{background:var(--surface,#fff);border:1px solid var(--border,#f5c0d0);border-radius:8px;padding:1.1rem 1.25rem;margin-bottom:1.1rem}
  .gr-bloco h3{font-family:'Playfair Display',serif;font-weight:400;font-size:1.05rem;margin:0 0 .6rem}
  .gr-nota{font-size:.82rem;color:var(--muted,#8a4a6a);margin:.2rem 0 .6rem}
  .gr-linha{display:grid;grid-template-columns:6rem 11rem 1fr;gap:.5rem;padding:.4rem 0;border-bottom:1px solid var(--border,#f5c0d0);font-size:.9rem;align-items:baseline}
  .gr-linha:last-child{border-bottom:none}
  .gr-linha span{white-space:nowrap}
  .gr-linha small{color:var(--muted,#8a4a6a)}
  .gr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.6rem}
  .gr-bloco label{display:flex;flex-direction:column;gap:.25rem;font-size:.82rem}
  .gr-bloco label span{color:var(--muted,#8a4a6a);text-transform:uppercase;letter-spacing:.06em;font-size:.68rem}
  .gr-bloco input,.gr-bloco select{font:inherit;padding:.5rem .6rem;border:1px solid var(--border,#f5c0d0);border-radius:6px;background:var(--bg,#fff)}
  .gr-acoes{display:flex;gap:.5rem;margin-top:.8rem;flex-wrap:wrap}
  .gr-acoes button,.gr-bloco > button{background:var(--gold,#d4547a);color:#fff;border:none;border-radius:999px;padding:.5rem 1.1rem;font:inherit;font-size:.82rem;cursor:pointer}
  .gr-ghost{background:none!important;color:var(--muted,#8a4a6a)!important;border:1px solid var(--border,#f5c0d0)!important;border-radius:999px;padding:.3rem .8rem;font:inherit;font-size:.75rem;cursor:pointer}
  .gr-cat{margin-bottom:.7rem}
  .gr-cat h4{font-size:.75rem;letter-spacing:.1em;text-transform:uppercase;color:var(--gold,#d4547a);margin:.4rem 0}
  .gr-peca,.gr-look{display:flex;justify-content:space-between;align-items:center;gap:.6rem;padding:.45rem 0;border-bottom:1px solid var(--border,#f5c0d0);font-size:.88rem;flex-wrap:wrap}
  .gr-peca.fora{opacity:.5}
  .gr-peca small,.gr-look small{color:var(--muted,#8a4a6a)}
  .gr-links{display:flex;gap:.3rem}
  .gr-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:.3rem .8rem;margin-top:.6rem;font-size:.85rem}
  .gr-check{display:flex;align-items:center;gap:.4rem}
  `;

  window.GuardaRoupa = {
    async render(container) {
      raiz = container;
      estado = await carregar();
      desenhar();
    },
  };
})();
