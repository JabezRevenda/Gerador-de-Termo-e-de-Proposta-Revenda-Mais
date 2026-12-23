// O menu lateral (comum.js) e o cabeçalho conferem com as telas: todo item tem permissão, abre uma ferramenta da entrada e, no Hub, um grupo que existe.
// Rodar: node testes/menu.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TODAS } from '../api/_permissoes.js';

const ler = function (f) { return fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'); };
const comum = ler('comum.js'), entrada = ler('index.html'), hub = ler('hub.html');
const tirar = function (texto, de, ate) { const i = texto.indexOf(de); assert.ok(i !== -1, 'não achei ' + de); return texto.slice(i + de.length - 1, texto.indexOf(ate, i) + ate.length - 1); };

const HUB = (0, eval)('(' + comum.match(/const HUB = (\[[^\]]*\])/)[1] + ')');
const PRECISA = new Function('HUB', 'return ' + tirar(comum, 'const PRECISA = {', '};'))(HUB);
const MENU = new Function('ICO_CONTA', 'return ' + tirar(comum, 'const MENU = [', '\n  ];') .replace(/;\s*$/, ''))('');
const APPS = new Function('return ' + tirar(entrada, 'const APPS = [', '\n];'))();
const GRUPOS = new Function('return ' + tirar(hub, 'const GRUPOS = {', '\n};'))();

const itens = MENU.flatMap(function (g) { return g.itens; }), ids = itens.map(function (i) { return i.id; });
assert.equal(new Set(ids).size, ids.length);
assert.deepEqual(MENU.map(function (g) { return g.nome || ''; }), ['', 'Vender', 'Dia a dia', 'Gestão']);
const existem = new Set(TODAS);
itens.filter(function (i) { return i.id !== 'inicio'; }).forEach(function (i) {
  assert.ok(PRECISA[i.id], i.id + ' sem permissão em PRECISA: apareceria para todo mundo');
  PRECISA[i.id].forEach(function (p) { assert.ok(existem.has(p), p + ' não existe em api/_permissoes.js'); });
  if (!i.fora) assert.ok(APPS.some(function (a) { return a.id === i.id.split('/')[0]; }), i.id + ' não abre na entrada');
});
// Só quem pode vê a gestão: cada item pede a permissão dele
['gestao', 'usuarios', 'acessos', 'custos'].forEach(function (id) { assert.deepEqual(PRECISA[id], [id]); });
// As telas do Hub no menu são os grupos dele, com a mesma permissão
const doHub = ids.filter(function (id) { return id.startsWith('hub/'); }).map(function (id) { return id.slice(4); });
assert.deepEqual(doHub.slice().sort(), Object.keys(GRUPOS).sort());
doHub.forEach(function (g) { assert.deepEqual(PRECISA['hub/' + g], [].concat(GRUPOS[g].precisa)); });
// Toda ferramenta da entrada tem como ser aberta pelo menu
APPS.forEach(function (a) { assert.ok(ids.some(function (id) { return id.split('/')[0] === a.id; }), a.id + ' fora do menu'); });
// O topo antigo não voltou em nenhuma página
['index.html', 'hub.html', 'processos.html', 'distribuidor.html', 'gestao.html', 'usuarios.html', 'acessos.html', 'custos.html'].forEach(function (f) { assert.ok(!/data-rm-(topo|apps)/.test(ler(f)), f); });
// A régua: todas usam o cabeçalho comum, com o mesmo nome do menu, e ninguém anima a tela do seu jeito
const nome = function (id) { return itens.find(function (i) { return i.id === id; }).nome; };
['gestao', 'usuarios', 'acessos', 'custos', 'distribuidor', 'processos'].forEach(function (f) {
  const m = ler(f + '.html').match(/class="rm-cab-t"[^>]*>([^<]+)</);
  assert.ok(m, f + ' sem o cabeçalho comum'); assert.equal(m[1], nome(f), f);
});
Object.keys(GRUPOS).forEach(function (g) { if (g !== 'controle') assert.equal(GRUPOS[g].titulo, nome('hub/' + g)); });
['index', 'hub', 'gestao', 'usuarios', 'acessos', 'custos'].forEach(function (f) { assert.ok(!/@keyframes (subir|fadeUp)/.test(ler(f + '.html')), f + ' com entrada própria: use RM.entrar'); });

console.log('ok: menu');
