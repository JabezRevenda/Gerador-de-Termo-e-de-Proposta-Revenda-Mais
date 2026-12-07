// Teste do api/controle.js com um Blob falso em memória. Rodar: node testes/controle.test.js
import assert from 'node:assert/strict';
import { POST, blob } from '../api/controle.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';

const mem = new Map();
let n = 0;
blob.get = async function (caminho) {
  const v = mem.get(caminho);
  return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null;
};
blob.put = async function (caminho, corpo, op) {
  const v = mem.get(caminho);
  if (v && !op.allowOverwrite) throw new Error('já existe');
  if (op.ifMatch && v.etag !== op.ifMatch) { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; throw e; }
  const etag = 'e' + (++n);
  mem.set(caminho, { corpo: corpo, etag: etag });
  return { etag: etag };
};
blob.list = async function (op) {
  return { blobs: [...mem.keys()].filter(function (k) { return k.startsWith(op.prefix); }).map(function (k) { return { pathname: k }; }), hasMore: false };
};
blob.del = async function (caminho) { mem.delete(caminho); };

async function chamar(corpo) {
  const r = await POST(new Request('http://x/api/controle', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
}

// Ninguém logado: 401. Sem o Controle nem o CRM: 403
logar(sessoes, null);
assert.equal((await chamar({ acao: 'ler', email: 'joao@revendamais.com.br' })).status, 401);
logar(sessoes, { nome: 'João Silva', email: 'joao@revendamais.com.br', papel: 'personalizado', permissoes: ['processos'] });
assert.equal((await chamar({ acao: 'ler' })).status, 403);
logar(sessoes, { nome: 'João Silva', email: 'joao@revendamais.com.br', papel: 'consultor', permissoes: ['hub.crm'] });

// Primeiro acesso: cria o arquivo na hora (para o Teams achar o vendedor). O e-mail é o de quem está logado
let r = await chamar({ acao: 'ler', email: 'outra.pessoa@revendamais.com.br', nome: 'Outro' });
assert.equal(r.status, 200); assert.deepEqual(r.json.dados, { meses: {} }); assert.ok(r.json.etag); assert.equal(r.json.nome, 'João Silva');
const arq = 'controle/joao-revendamais-com-br.json';
assert.equal(JSON.parse(mem.get(arq).corpo).email, 'joao@revendamais.com.br');
const e0 = r.json.etag;

r = await chamar({ acao: 'salvar', email: 'joao@revendamais.com.br', nome: 'João Silva', etag: e0, dados: { meses: {}, a: 1 } });
assert.equal(r.status, 200); const e1 = r.json.etag;
r = await chamar({ acao: 'ler', email: ' JOAO@revendamais.com.br ' });   // caixa e espaços não importam; outro aparelho vê igual
assert.equal(r.json.dados.a, 1); assert.equal(r.json.etag, e1); assert.equal(r.json.nome, 'João Silva');

// A Vercel devolve a versão com aspas ao ler e sem ao gravar: é a mesma versão, não é conflito
r = await chamar({ acao: 'salvar', email: 'joao@revendamais.com.br', etag: '"' + e1 + '"', dados: { meses: {}, a: 2 } });
assert.equal(r.status, 200);
r = await chamar({ acao: 'salvar', email: 'joao@revendamais.com.br', etag: e0, dados: { a: 3 } });   // versão velha
assert.equal(r.status, 409);

assert.equal(mem.has('controle/outra-pessoa-revendamais-com-br.json'), false);   // o e-mail do pedido não vale nada
assert.equal((await chamar({ acao: 'salvar', email: 'ana@x.com', dados: [] })).status, 400);

// Quem já usava nome + PIN (com o e-mail guardado) leva os dados para o acesso por e-mail
mem.set('controle/carla-dias.json', { corpo: JSON.stringify({ nome: 'Carla Dias', email: 'carla@revendamais.com.br', sal: 's', hash: 'h',
  dados: { meses: { '2026-11': { lojas: [{ loja: 'Prime' }] } }, reunioes: [{ id: 'r1' }] } }), etag: 'x' });
logar(sessoes, { nome: 'Carla', email: 'carla@revendamais.com.br' });
r = await chamar({ acao: 'ler' });
assert.equal(r.json.dados.meses['2026-11'].lojas[0].loja, 'Prime'); assert.equal(r.json.dados.reunioes.length, 1); assert.equal(r.json.nome, 'Carla Dias');
assert.equal(mem.has('controle/carla-dias.json'), false);   // o antigo some, para não ficar duplicado
assert.equal(mem.get('controle/carla-revendamais-com-br.json').corpo.includes('hash'), false);   // e o PIN antigo não vem junto
console.log('ok: api/controle');
