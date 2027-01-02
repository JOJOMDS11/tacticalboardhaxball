/* Fallback: se /api/thor-livre der 404 (deploy atrasado), tenta a funcao direta. */
function fetchThorLivre(opts){return fetch('/api/thor-livre',opts).then(function(r){return r.status===404?fetch('/.netlify/functions/thor-livre',opts):r;});}
/* THOR mente free nas telas (jojos 02/01/2027): tira botao preset e
   coordenada da cara, poe botao da alternativa real + "Nenhuma dessas"
   abrindo comentario. Nao muda layout: reusa a classe do botao trocado. */
(function () {
  'use strict';
  var PRESET = ['concordo','discordo','concordo em parte','discordo, tá arriscada',
    'tinha caminho melhor','muda um passo só','parcialmente','não entendi',
    'bom','ruim','dúvida mesmo','as duas têm erro','não dá pra escolher'];
  function ehPreset(t) { return PRESET.indexOf(String(t || '').trim().toLowerCase()) >= 0; }
  function limparTexto(t) {
    return String(t || '')
      .replace(/\b[0-9a-f]{16,}\b/gi, '')
      .replace(/\(\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*\)/g, '')
      .replace(/\b(GK|VL|PV)\s+(azul\s+|vermelho\s+)?-?\d{2,}\b/g, '$1')
      .replace(/anotei( essa| esse| aqui)?[.!]?/gi, '')
      .replace(/lido no servidor pela posição e pelo desenho\.?\s*não é ia ao vivo\.?/gi, '')
      .replace(/[ \t]{2,}/g, ' ').trim();
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ehPreset: ehPreset, limparTexto: limparTexto };
    return;
  }
  if (window.__thorMenteFree) return;
  window.__thorMenteFree = true;

  function sistema() {
    var p = location.pathname;
    if (/avaliacao/.test(p)) return 'avaliacao';
    if (/bifurcacao/.test(p)) return 'bifurcacao';
    if (/cofre/.test(p)) return 'cofre';
    if (/modelos/.test(p)) return 'modelos';
    return 'latest';
  }
  function cenaDaTela() {
    var cena = { leitura: [] };
    try {
      var g = window.__thorCena || window.thorCena || null;
      if (g) return g;
      document.querySelectorAll('li, .passo, .jogada li').forEach(function (el) {
        var t = limparTexto(el.textContent);
        if (t && t.length < 160) cena.leitura.push(t);
      });
      cena.leitura = cena.leitura.slice(0, 6);
    } catch (e) { /* sem cena, a mente declara que nao leu */ }
    return cena;
  }
  function abrirComentario(ancora) {
    if (ancora.parentNode.querySelector('.thor-comentario-free')) return;
    var caixa = document.createElement('div');
    caixa.className = 'thor-comentario-free';
    caixa.innerHTML = '<textarea rows="3" style="width:100%;box-sizing:border-box" ' +
      'placeholder="Escreve do teu jeito o que tu viu nesta jogada"></textarea>' +
      '<button type="button">Enviar pro THOR</button><span class="thor-recibo"></span>';
    ancora.parentNode.appendChild(caixa);
    caixa.querySelector('button').addEventListener('click', function () {
      var texto = caixa.querySelector('textarea').value.trim();
      var recibo = caixa.querySelector('.thor-recibo');
      if (!texto) { recibo.textContent = ' Escreve alguma coisa antes.'; return; }
      fetchThorLivre( { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modo: 'comentario', sistema: sistema(), texto: texto, cena: cenaDaTela() }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          recibo.textContent = d && d.ok ? ' Chegou nele. Entra na absorção.' : ' Não chegou, tenta de novo.';
          document.dispatchEvent(new CustomEvent('thor-comentario', { detail: { texto: texto, sistema: sistema() } }));
        })
        .catch(function () { recibo.textContent = ' Não chegou, tenta de novo.'; });
    });
  }
  function trocarGrupo(presetBtn) {
    var pai = presetBtn.parentNode;
    if (!pai || pai.dataset.thorFree) return;
    pai.dataset.thorFree = '1';
    var classe = presetBtn.className;
    pai.querySelectorAll('button').forEach(function (b) {
      if (ehPreset(b.textContent)) b.style.display = 'none';
    });
    fetchThorLivre( { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ modo: sistema(), cena: cenaDaTela() }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        (d.botoes || []).forEach(function (op) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = classe; b.textContent = op.rotulo;
          b.addEventListener('click', function () {
            document.dispatchEvent(new CustomEvent('thor-escolha', { detail: op }));
          });
          pai.appendChild(b);
        });
        var nenhuma = document.createElement('button');
        nenhuma.type = 'button'; nenhuma.className = classe;
        nenhuma.textContent = 'Nenhuma dessas';
        nenhuma.addEventListener('click', function () { abrirComentario(nenhuma); });
        pai.appendChild(nenhuma);
      })
      .catch(function () {
        // Sem servidor, preset continua escondido e comentario abre igual.
        var nenhuma = document.createElement('button');
        nenhuma.type = 'button'; nenhuma.className = classe;
        nenhuma.textContent = 'Nenhuma dessas';
        nenhuma.addEventListener('click', function () { abrirComentario(nenhuma); });
        pai.appendChild(nenhuma);
      });
  }
  function varrer() {
    document.querySelectorAll('button').forEach(function (b) {
      if (ehPreset(b.textContent) && b.offsetParent !== null) trocarGrupo(b);
    });
    document.querySelectorAll('p, li, span, div').forEach(function (el) {
      if (el.children.length === 0 && /\b(GK|VL|PV)\s+\d{2,}\b|\b[0-9a-f]{24,}\b/i.test(el.textContent))
        el.textContent = limparTexto(el.textContent);
    });
  }
  var timer = null;
  new MutationObserver(function () {
    clearTimeout(timer); timer = setTimeout(varrer, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', varrer);
  else varrer();
})();
