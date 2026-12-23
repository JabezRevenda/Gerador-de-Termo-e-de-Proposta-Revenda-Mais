// Teste do middleware.js (páginas só com login). Rodar: node testes/middleware.test.js
import assert from 'node:assert/strict';
process.env.SESSAO_SEGREDO = 'segredo-de-teste';
const { default: middleware, config } = await import('../middleware.js');
const { criarToken } = await import('../api/_token.js');

const abrir = function (caminho, cookie) { return middleware(new Request('https://hub.test' + caminho, { headers: cookie ? { cookie: 'x=1; rm_sessao=' + cookie } : {} })); };
let r = await abrir('/hub');
assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://hub.test/entrar?volta=%2Fhub');
r = await abrir('/distribuidor.html?x=1');
assert.equal(r.headers.get('location'), 'https://hub.test/entrar?volta=%2Fdistribuidor%3Fx%3D1');
assert.equal((await abrir('/')).headers.get('location'), 'https://hub.test/entrar');
assert.equal((await abrir('/hub', 'falso.falso')).status, 302);
const vencido = await criarToken({ u: 'a', v: 1, e: Date.now() - 1000, n: 0 });
assert.equal((await abrir('/hub', vencido)).status, 302);
const bom = await criarToken({ u: 'a', v: 1, e: Date.now() + 60000, n: Date.now() });
r = await abrir('/hub', bom);
assert.equal(r.headers.get('x-middleware-next'), '1');   // segue para a página
assert.ok(config.matcher.includes('/usuarios') && config.matcher.includes('/hub.html') && config.matcher.includes('/gestao') && config.matcher.includes('/gestao.html') && !config.matcher.some(function (m) { return /entrar|api/.test(m); }));
assert.ok(config.matcher.includes('/cadencia-sdr.js'));   // as mensagens do SDR não ficam abertas
console.log('ok: middleware');
