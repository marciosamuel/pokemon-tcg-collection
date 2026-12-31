// What runs on the pages of Liga Pokémon the app shows or loads out of sight. It only reads them.

/**
 * Sends the text of the page to the app, more than once because the offers arrive after the page.
 * The language of an offer is a flag, not text, so with the text goes one entry per offer (each ends
 * at its "Comprar") with what its row carries besides text: titles, picture names, flag styles.
 * `data` is what the page itself lists of the card (see PageData), and `links` the cards a list shows.
 */
export const READ_PAGE = `(function () {
  function offers() {
    var out = [], cur = [], all = document.body.getElementsByTagName('*');
    var attrs = ['title', 'alt', 'aria-label', 'data-original-title', 'data-tooltip', 'data-lang', 'data-idioma', 'data-language'];
    for (var i = 0; i < all.length && out.length < 80; i++) {
      var el = all[i];
      if (!el.children.length) {
        var t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (/^Lojas Vendendo$/i.test(t)) { out = []; cur = []; continue; }
        if (t === 'Comprar' && el.getClientRects().length) { out.push(cur.join(' | ').slice(0, 400)); cur = []; continue; }
      }
      for (var j = 0; j < attrs.length; j++) {
        var v = el.getAttribute(attrs[j]);
        if (v) cur.push(v);
      }
      if (el.tagName === 'IMG') {
        var src = el.getAttribute('src') || el.getAttribute('data-src') || '';
        if (/flag|bandeira|idioma|lang/i.test(src) && src.indexOf('data:') !== 0) cur.push('img:' + src.split('?')[0].slice(-60));
      }
      var c = typeof el.className === 'string' ? el.className : '';
      if (/flag|idioma|lang|bandeira/i.test(c)) cur.push('class:' + c);
    }
    return out;
  }
  // A list the page declares ("var name = [...]"), read from its script when it is no global.
  function listed(name) {
    try { if (window[name] && typeof window[name] === 'object') return window[name]; } catch (e) {}
    for (var i = 0; i < document.scripts.length; i++) {
      var code = document.scripts[i].textContent || '';
      var from = code.search(new RegExp('\\\\b' + name + '\\\\s*=\\\\s*[\\\\[{]'));
      if (from < 0) continue;
      from = code.slice(from).search(/[\\[{]/) + from;
      var depth = 0, text = false;
      for (var j = from; j < code.length; j++) {
        var c = code[j];
        if (text) { if (c === '\\\\') j++; else if (c === '"') text = false; continue; }
        if (c === '"') text = true;
        else if (c === '[' || c === '{') depth++;
        else if ((c === ']' || c === '}') && !--depth) {
          try { return JSON.parse(code.slice(from, j + 1)); } catch (e) { return undefined; }
        }
      }
    }
    return undefined;
  }
  function data() {
    var eds = listed('cards_editions'), stock = listed('cards_stock');
    // More than one edition on a page: which one the prices are of is not told.
    if (!eds || eds.length !== 1 || !eds[0].price) return undefined;
    var names = {}, langs = {};
    (listed('dataExtras') || []).forEach(function (x) { names[x.id] = x.label; });
    (listed('dataLanguage') || []).forEach(function (x) { langs[x.id] = x.label; });
    return {
      code: eds[0].code, num: eds[0].num, price: eds[0].price, names: names, langs: langs,
      // Only what is written: an offer whose price the page draws as a picture goes without one.
      stock: Array.prototype.slice.call(stock || [], 0, 600).map(function (x) {
        return { q: +x.qualid, l: +x.idioma, x: String(x.extras), v: parseFloat(x.precoFinal || x.preco) || 0, g: x.is_graded ? 1 : 0, s: x.sellType === undefined ? 1 : +x.sellType };
      })
    };
  }
  function links() {
    var out = [], seen = {}, all = document.links;
    for (var i = 0; i < all.length && out.length < 60; i++) {
      var a = all[i];
      if (!/view=cards(\\/|%2F)card\\b/i.test(a.href) || seen[a.href]) continue;
      // The part of the page about this card alone: as far up as it names one numbering.
      var best = '';
      for (var el = a, up = 0; el && el !== document.body && up < 8; el = el.parentElement, up++) {
        var t = el.innerText || '';
        if ((t.match(/\\([^()\\n]*\\d+\\s*\\/\\s*[^()\\n]+\\)/g) || []).length > 1) break;
        best = t;
      }
      seen[a.href] = 1;
      out.push({ u: a.href, t: best.slice(0, 300) });
    }
    return out;
  }
  function send() {
    try {
      var text = document.body ? document.body.innerText : '';
      var rows = [];
      try { rows = offers(); } catch (e) {}
      var facts, cards;
      try { facts = data(); } catch (e) {}
      try { cards = facts ? undefined : links(); } catch (e) {}
      window.ReactNativeWebView.postMessage(JSON.stringify({ text: text.slice(0, 60000), url: location.href, offers: rows, data: facts, links: cards }));
    } catch (e) {}
  }
  send();
  setTimeout(send, 1500);
  setTimeout(send, 4000);
  setTimeout(send, 7000);
  setTimeout(send, 13000);
  setTimeout(send, 20000);
})();
true;`;

/**
 * What the reading still does not know of the page: the lists of offers its scripts carry, two rows of
 * offers and the filters, as they are written. Only asked for by "Copiar o texto da página", for the
 * person to paste in a report.
 */
export const READ_STRUCTURE = `(function () {
  var out = [];
  function add(name, value) { out.push('## ' + name + '\\n' + String(value).replace(/\\s+/g, ' ')); }
  try {
    var seen = {}, scripts = document.scripts;
    for (var i = 0; i < scripts.length && out.length < 12; i++) {
      var re = /(?:var|let|const)\\s+(\\w*(?:card|stock|estoque|preco|price|idioma|lang|quali|extra|edic|edit)\\w*)\\s*=\\s*([\\[{][\\s\\S]{0,900})/gi, m;
      while ((m = re.exec(scripts[i].textContent || '')) && out.length < 12) {
        if (seen[m[1]]) continue;
        seen[m[1]] = 1;
        add('script ' + m[1], m[2]);
      }
    }
    var leaves = document.body.getElementsByTagName('*'), rows = 0, filters = {};
    for (var j = 0; j < leaves.length; j++) {
      var el = leaves[j];
      if (el.children.length) continue;
      var t = (el.textContent || '').trim();
      if (t === 'Comprar' && rows < 2 && el.getClientRects().length) {
        var row = el;
        while (row.parentElement && !/#\\S+/.test(row.textContent || '')) row = row.parentElement;
        rows++;
        add('anuncio ' + rows, row.outerHTML.slice(0, 2500));
      }
      if (/^(Extras|Qualidades|Idiomas)$/.test(t) && !filters[t] && el.parentElement) {
        filters[t] = 1;
        var box = el.parentElement.parentElement || el.parentElement;
        add('filtro ' + t, box.outerHTML.slice(0, 1500));
      }
      if (/^ver mais$/i.test(t) && !filters.more && rows) { filters.more = 1; add('ver mais', (el.parentElement || el).outerHTML.slice(0, 600)); }
    }
  } catch (e) { add('erro', e); }
  window.ReactNativeWebView.postMessage(JSON.stringify({ structure: out.join('\\n').slice(0, 16000) }));
})();
true;`;
