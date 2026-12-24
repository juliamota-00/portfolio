// Idioma das páginas públicas. O português é o texto da página; o inglês fica ao lado, no atributo data-en
// (e data-en-alt / data-en-aria para textos de imagem). Link direto para o inglês: ?lang=en
(function () {
  var guardar = function (l) { try { localStorage.setItem('jm-lang', l); } catch (e) {} };
  var ler = function () { try { return localStorage.getItem('jm-lang'); } catch (e) { return null; } };
  var html = document.documentElement, desc = document.querySelector('meta[name=description]');
  var pt = { titulo: document.title, desc: desc ? desc.content : '' };
  var els = [].slice.call(document.querySelectorAll('[data-en]')).map(function (el) { return { el: el, pt: el.innerHTML, en: el.dataset.en }; });
  var attrs = [];
  [['data-en-alt', 'alt'], ['data-en-aria', 'aria-label']].forEach(function (p) {
    document.querySelectorAll('[' + p[0] + ']').forEach(function (el) { attrs.push({ el: el, nome: p[1], pt: el.getAttribute(p[1]), en: el.getAttribute(p[0]) }); });
  });
  function aplicar(l) {
    var en = l === 'en';
    html.lang = en ? 'en' : 'pt-BR';
    els.forEach(function (x) { x.el.innerHTML = en ? x.en : x.pt; });
    attrs.forEach(function (x) { x.el.setAttribute(x.nome, en ? x.en : x.pt); });
    document.title = en ? html.dataset.titleEn : pt.titulo;
    if (desc) desc.content = en ? html.dataset.descEn : pt.desc;
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === l)); });
    document.dispatchEvent(new CustomEvent('idioma'));
  }
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      guardar(b.dataset.lang); aplicar(b.dataset.lang);
      history.replaceState(null, '', location.pathname + (b.dataset.lang === 'en' ? '?lang=en' : '') + location.hash);
    });
  });
  var q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'pt') guardar(q);
  if ((q || ler()) === 'en') aplicar('en');

  // Notícias da reforma: <ul class="news" data-noticias="quantidade">
  var ul = document.querySelector('[data-noticias]');
  if (!ul) return;
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lista = null, atualizado = null, falhou = false;
  function quando(iso, en) {
    var d = new Date(iso), h = (Date.now() - d) / 36e5;
    if (h < 1) return en ? 'just now' : 'agora há pouco';
    if (h < 24) return en ? Math.round(h) + 'h ago' : 'há ' + Math.round(h) + ' h';
    if (h < 48) return en ? 'yesterday' : 'ontem';
    return d.toLocaleDateString(en ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short' });
  }
  function desenhar() {
    var en = html.lang === 'en', at = document.getElementById('atual'), vazio = document.getElementById('vazio');
    if (falhou) {
      if (vazio) { vazio.hidden = false; ul.hidden = true; if (at) at.textContent = ''; } else ul.closest('section').hidden = true;
      return;
    }
    if (!lista) return;
    if (at) at.textContent = (en ? 'Updated ' : 'Atualizado ') + new Date(atualizado).toLocaleString(en ? 'en-US' : 'pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    ul.innerHTML = lista.slice(0, +ul.dataset.noticias).map(function (n) {
      return '<li><a href="' + esc(n.link) + '" target="_blank" rel="noopener"><div class="m">' + esc(n.fonte || 'Notícia') + ' · ' + quando(n.data, en) + '</div><div class="t">' + esc(n.titulo) + '</div></a></li>';
    }).join('');
  }
  document.addEventListener('idioma', desenhar);
  fetch('/api/noticias').then(function (r) { return r.json(); }).then(function (j) {
    lista = j.noticias || []; atualizado = j.atualizado; falhou = !lista.length; desenhar();
  }).catch(function () { falhou = true; desenhar(); });
})();
