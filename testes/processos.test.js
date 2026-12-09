// Teste do api/processos.js com um Blob falso em memória. Rodar: node testes/processos.test.js
import assert from 'node:assert/strict';
import { POST, GET, blob, push, registro, semTags } from '../api/processos.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';
logar(sessoes, { papel: 'gestor', permissoes: ['processos.editar'] });

const mem = new Map();
let n = 0;
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  const v = mem.get(c);
  if (v && !op.allowOverwrite) { const e = new Error('existe'); e.name = 'BlobPreconditionFailedError'; throw e; }
  if (op.ifMatch && (!v || v.etag !== op.ifMatch)) { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; throw e; }
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) }); return { etag: 'e' + n };
};
blob.del = async function (c) { mem.delete(c); };
async function chamar(corpo) {
  const r = await POST(new Request('http://x/api/processos', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
}

assert.deepEqual((await chamar({ acao: 'ler' })).json, { itens: {} });
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:intro', valor: 'Olá, time' })).status, 200);
await chamar({ acao: 'salvar', chave: 'cfg:dir', valor: '[]' });
// Duas pessoas salvando chaves diferentes ao mesmo tempo: as duas ficam
await Promise.all([chamar({ acao: 'salvar', chave: 'a', valor: '1' }), chamar({ acao: 'salvar', chave: 'b', valor: '2' })]);
let itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(itens['txt:intro'], 'Olá, time'); assert.equal(itens.a, '1'); assert.equal(itens.b, '2');

// Print grande vai para arquivo à parte e volta como endereço
const print = 'data:image/png;base64,' + Buffer.alloc(60000, 7).toString('base64');
const r = await chamar({ acao: 'salvar', chave: 'shot-1', valor: print });
assert.match(r.json.valor, /^\/api\/processos\?arquivo=shot-1&v=\d+$/);
itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(itens['shot-1'], r.json.valor);
const img = await GET(new Request('http://x' + r.json.valor));
assert.equal(img.headers.get('content-type'), 'image/png'); assert.equal((await img.arrayBuffer()).byteLength, 60000);
// Remover o print apaga o arquivo
await chamar({ acao: 'salvar', chave: 'shot-1', valor: '' });
assert.equal((await chamar({ acao: 'ler' })).json.itens['shot-1'], '');
assert.equal([...mem.keys()].some(function (k) { return k.startsWith('processos/arquivos/'); }), false);
assert.equal((await GET(new Request('http://x/api/processos?arquivo=nada'))).status, 404);

// Quem edita: abas, páginas, simulados e imagens dos textos
const sim = JSON.stringify({ defs: { pol: { t: 'Política', ic: '📋', d: '', qs: [{ q: 'Qual?', o: ['A', 'B'], c: 1, e: '' }] } }, ord: [], del: [] });
assert.equal((await chamar({ acao: 'salvar', chave: 'cfg:sim', valor: sim })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'cfg:abas:t1', valor: '{"ext":[{"id":"a1","t":"Notas"}]}' })).status, 200);
const foto = 'data:image/jpeg;base64,' + Buffer.alloc(60000, 3).toString('base64');
const ri = await chamar({ acao: 'salvar', chave: 'img:x1', valor: foto });
assert.match(ri.json.valor, /^\/api\/processos\?arquivo=img%3Ax1&v=\d+$/);   // imagem grande do texto vai para arquivo à parte
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:t1.aba.a1', valor: '<p>Oi</p><img data-img="img:x1" alt="">' })).status, 200);
itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(JSON.parse(itens['cfg:sim']).defs.pol.qs[0].c, 1);
assert.equal(itens['img:x1'], ri.json.valor);

assert.equal((await chamar({ acao: 'salvar', chave: '', valor: 'x' })).status, 400);
assert.equal((await chamar({ acao: 'apagar' })).status, 400);

// Quem só vê: grava o próprio progresso e resultado de simulado, mais nada
logar(sessoes, { email: 'Bia@RevendaMais.com.br'.toLowerCase(), papel: 'consultor', permissoes: ['processos'] });
assert.equal((await chamar({ acao: 'salvar', chave: 'vistos:bia-revendamais-com-br', valor: '{"a":1}' })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'vistos:ana-revendamais-com-br', valor: '{}' })).status, 403);
assert.equal((await chamar({ acao: 'salvar', chave: 'res:abc', valor: '{"n":"Bia"}' })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'res:abc', valor: '' })).status, 403);   // apagar resultado é de quem edita
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:intro', valor: 'mudei' })).status, 403);
for (const chave of ['cfg:sim', 'cfg:onbq', 'cfg:abas:t1', 'cfg:nav', 'img:x2']) assert.equal((await chamar({ acao: 'salvar', chave, valor: '{}' })).status, 403, chave);
assert.equal((await chamar({ acao: 'ler' })).json.itens['txt:intro'], 'Olá, time');
logar(sessoes, { papel: 'sdr', permissoes: ['distribuidor'] });
assert.equal((await chamar({ acao: 'ler' })).status, 403);
assert.equal((await GET(new Request('http://x/api/processos?arquivo=a'))).status, 403);

// Diretriz nova: quem edita publica e avisa todo mundo; cada um vê a janela até marcar "não quero ver novamente"
const avisos = [], registros = [];
push.avisarTodos = async function (aviso, site, exceto, para) { avisos.push({ aviso: aviso, exceto: exceto, para: para }); return 3; };
registro.depois = function (p) { return p; };
registro.registrar = async function (req, quem, ferramenta, acoes) { registros.push(ferramenta + ': ' + [].concat(acoes).join(' | ')); };
const gestora = { nome: 'Ana Souza', email: 'ana@revendamais.com.br', papel: 'gestor', permissoes: ['processos.editar'] };
logar(sessoes, gestora);
const dec = [{ id: 'c-velha', data: '2026-11-01', area: 'CRM', tipo: 'Comunicado', t: 'Antiga', x: '<p>Velha</p>', r: [] },
  { id: 'c-renave', data: '2026-12-09', area: 'Renave', tipo: 'Nova diretriz', t: 'Novo valor do Renave', x: '<p>Texto padrão</p>', r: ['R$ 30 por placa'] }];
await chamar({ acao: 'salvar', chave: 'cfg:dec', valor: JSON.stringify(dec) });
await chamar({ acao: 'salvar', chave: 'txt:dec.c-renave.x', valor: '<p>A partir de <b>hoje</b> &amp; sempre.</p><img data-img="img:x1" alt="">' });
await chamar({ acao: 'salvar', chave: 'txt:dec.c-renave.t', valor: 'Renave: novo valor &amp; regra' });
// Ninguém vê o que não foi publicado
assert.deepEqual((await chamar({ acao: 'novidades' })).json.itens, []);
assert.equal((await chamar({ acao: 'publicar', id: 'nao-existe' })).status, 404);
const pub = await chamar({ acao: 'publicar', id: 'c-renave' });
assert.equal(pub.status, 200); assert.equal(pub.json.aparelhos, 3);
assert.deepEqual(avisos, [{ aviso: { titulo: 'Nova diretriz da diretoria', corpo: 'Renave: novo valor & regra Toque para ler.', tag: 'rm-dec-c-renave', url: '/', tipo: 'diretriz' }, exceto: 'ana@revendamais.com.br', para: 'todos' }]);
assert.match(registros.pop(), /^processos: Publicou a diretriz "Renave: novo valor & regra" e avisou a equipe \(3 aparelhos\)$/);
// Publicar de novo não avisa de novo
assert.equal((await chamar({ acao: 'publicar', id: 'c-renave' })).json.ja, true);
assert.equal(avisos.length, 1);
// Quem publicou não recebe a janela
assert.deepEqual((await chamar({ acao: 'novidades' })).json.itens, []);
// Quem só usa o Distribuidor (sem o Processos) vê a janela; a imagem guardada à parte (do Processos) sai do texto
const sdr = { nome: 'Caio', email: 'caio@revendamais.com.br', papel: 'sdr', permissoes: ['distribuidor'] };
logar(sessoes, sdr);
let nov = (await chamar({ acao: 'novidades' })).json.itens;
assert.equal(nov.length, 1);
assert.deepEqual(Object.assign({}, nov[0], { em: 'x' }), { id: 'c-renave', data: '2026-12-09', tipo: 'Nova diretriz', area: 'Renave', para: 'todos', titulo: 'Renave: novo valor & regra',
  texto: '<p>A partir de <b>hoje</b> &amp; sempre.</p>', resumo: ['R$ 30 por placa'], em: 'x', por: 'Ana Souza' });
assert.equal((await chamar({ acao: 'publicar', id: 'c-renave' })).status, 403);            // publicar é de quem edita
assert.equal((await chamar({ acao: 'salvar', chave: 'declidas:caio-revendamais-com-br', valor: '[]' })).status, 403);   // sem o Processos, nem o próprio
// Quem tem o Processos vê a imagem do texto (o arquivo à parte)
logar(sessoes, { nome: 'Bia', email: 'bia@revendamais.com.br', papel: 'consultor', permissoes: ['processos'] });
assert.match((await chamar({ acao: 'novidades' })).json.itens[0].texto, /<img src="\/api\/processos\?arquivo=img%3Ax1&v=\d+" alt="">$/);
// "Não quero ver novamente" é por pessoa e fica no registro de acessos
logar(sessoes, sdr);
registros.length = 0;
assert.equal((await chamar({ acao: 'nao-ver', ids: [] })).status, 400);
assert.equal((await chamar({ acao: 'nao-ver', ids: ['c-renave'] })).status, 200);
assert.equal(registros.pop(), 'processos: Leu a diretriz "Renave: novo valor & regra"');
assert.deepEqual((await chamar({ acao: 'novidades' })).json.itens, []);
assert.equal((await chamar({ acao: 'nao-ver', ids: ['c-renave'] })).status, 200);   // de novo: nada muda, nada registra
assert.equal(registros.length, 0);
logar(sessoes, { nome: 'Bia', email: 'bia@revendamais.com.br', papel: 'consultor', permissoes: ['processos'] });
assert.equal((await chamar({ acao: 'novidades' })).json.itens.length, 1);
// Ninguém grava à mão o que o site controla (nem quem edita)
logar(sessoes, gestora);
assert.equal((await chamar({ acao: 'salvar', chave: 'dec:avisadas', valor: '{}' })).status, 403);
assert.equal((await chamar({ acao: 'salvar', chave: 'declidas:ana-revendamais-com-br', valor: '[]' })).status, 403);
// Diretriz removida da lista sai da janela de todo mundo
await chamar({ acao: 'salvar', chave: 'cfg:dec', valor: JSON.stringify(dec.slice(0, 1)) });
logar(sessoes, { nome: 'Bia', email: 'bia@revendamais.com.br', papel: 'consultor', permissoes: ['processos'] });
assert.deepEqual((await chamar({ acao: 'novidades' })).json.itens, []);
logar(sessoes, null);
assert.equal((await chamar({ acao: 'novidades' })).status, 401);
assert.equal(semTags('<b>A</b>&nbsp;&lt;B&gt;'), 'A <B>');
// Título digitado ao criar é texto (não HTML): sai inteiro, a página escapa
logar(sessoes, gestora);
await chamar({ acao: 'salvar', chave: 'cfg:dec', valor: JSON.stringify([{ id: 'c-x', data: '2026-12-09', tipo: 'Comunicado', area: 'Geral', t: 'Desconto <b>até</b> 10% & bônus', x: '<p>Oi</p>', r: [] }]) });
avisos.length = 0;
await chamar({ acao: 'publicar', id: 'c-x' });
assert.equal(avisos[0].aviso.corpo, 'Desconto <b>até</b> 10% & bônus Toque para ler.');
assert.equal(avisos[0].aviso.titulo, 'Novo comunicado da diretoria');
logar(sessoes, { nome: 'Bia', email: 'bia@revendamais.com.br', papel: 'consultor', permissoes: ['processos'] });
assert.equal((await chamar({ acao: 'novidades' })).json.itens[0].titulo, 'Desconto <b>até</b> 10% & bônus');

// Público da diretriz: só SDRs, só externos, só internos. A liderança (admin e gestor) vê tudo; quem não é do público, não.
const { publicoDe, alcanca } = await import('../api/_permissoes.js');
assert.deepEqual(['admin', 'gestor', 'consultor', 'externo', 'sdr', 'personalizado'].map(function (p) { return publicoDe({ papel: p }); }), ['lideranca', 'lideranca', 'interno', 'externo', 'sdr', '']);
assert.ok(alcanca({ papel: 'personalizado' }, 'todos')); assert.ok(alcanca({ papel: 'externo' }, undefined)); assert.ok(alcanca({ papel: 'externo' }, 'qualquer'));
assert.ok(!alcanca({ papel: 'personalizado' }, 'sdr')); assert.ok(!alcanca({ papel: 'consultor' }, 'externo'));
logar(sessoes, gestora);
const porPublico = [['c-sdr', 'sdr'], ['c-ext', 'externo'], ['c-int', 'interno'], ['c-todos', undefined]].map(function (x) { return { id: x[0], data: '2026-12-09', tipo: 'Comunicado', area: 'Geral', t: 'Para ' + x[0], x: '<p>.</p>', r: [], para: x[1] }; });
await chamar({ acao: 'salvar', chave: 'cfg:dec', valor: JSON.stringify(porPublico) });
avisos.length = 0;
for (const x of porPublico) await chamar({ acao: 'publicar', id: x.id });
assert.deepEqual(avisos.map(function (a) { return a.para; }), ['sdr', 'externo', 'interno', 'todos']);
assert.match(registros.pop(), /^processos: Publicou a diretriz "Para c-todos" e avisou/);
assert.match(registros.pop(), /^processos: Publicou a diretriz "Para c-int" só para Consultores internos e avisou/);
const veem = async function (u) { logar(sessoes, Object.assign({ nome: 'X', email: u.papel + '@revendamais.com.br', permissoes: ['processos'] }, u)); return (await chamar({ acao: 'novidades' })).json.itens.map(function (x) { return x.id; }).sort().join(' '); };
assert.equal(await veem({ papel: 'sdr' }), 'c-sdr c-todos');
assert.equal(await veem({ papel: 'externo' }), 'c-ext c-todos');
assert.equal(await veem({ papel: 'consultor' }), 'c-int c-todos');
assert.equal(await veem({ papel: 'personalizado' }), 'c-todos');
assert.equal(await veem({ papel: 'admin' }), 'c-ext c-int c-sdr c-todos');
console.log('ok: api/processos');
