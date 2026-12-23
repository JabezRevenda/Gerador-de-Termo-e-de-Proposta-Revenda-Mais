// Teste do login (api/sessao.js), dos usuários (api/usuarios.js) e das permissões, com a tabela em memória.
// Rodar: node testes/sessao.test.js
import assert from 'node:assert/strict';
process.env.SESSAO_SEGREDO = 'segredo-de-teste';
const { POST: sessao, registro: regSessao } = await import('../api/sessao.js');
const { POST: usuarios, registro: regUsuarios } = await import('../api/usuarios.js');
const { blob } = await import('../api/_comum.js');
blob.get = async function () { return null; };   // o time do Painel de gestão, que a lista de usuários consulta
const { banco, exigir, hashCodigo, hashSenha, confereSenha, senhaFraca } = await import('../api/_sessao.js');
const { criarToken, lerToken } = await import('../api/_token.js');
const { normalizar, efetivas, pode } = await import('../api/_permissoes.js');
const { bancoEmMemoria } = await import('./falsos.js');

const eventos = [];
regSessao.depois = regUsuarios.depois = function () {};
regSessao.registrar = regUsuarios.registrar = async function (req, quem, f, acao) { eventos.push(f + ': ' + acao); };
const linhas = bancoEmMemoria(banco);

const cookieDe = function (r) { const m = String(r.headers.get('set-cookie') || '').match(/rm_sessao=([^;]*)/); return m ? m[1] : null; };
async function chamar(fn, corpo, cookie) {
  const r = await fn(new Request('https://hub.test/api/x', { method: 'POST', body: JSON.stringify(corpo), headers: cookie ? { cookie: 'rm_sessao=' + cookie } : {} }));
  return { status: r.status, json: await r.json(), cookie: cookieDe(r), setCookie: r.headers.get('set-cookie') || '' };
}

// Token: assinatura confere, mexer nos dados ou vencer invalida
const tk = await criarToken({ u: 'x', v: 1, e: Date.now() + 60000, n: Date.now() });
assert.equal((await lerToken(tk)).u, 'x');
assert.equal(await lerToken(tk.replace(/^./, 'A')), null);
assert.equal(await lerToken(tk + 'x'), null);
assert.equal(await lerToken(await criarToken({ u: 'x', v: 1, e: Date.now() - 1 })), null);
assert.equal(await lerToken('lixo'), null);

// Senha: hash com sal (dois hashes diferentes), confere e recusa
const h = await hashSenha('Senha123');
assert.notEqual(h, await hashSenha('Senha123'));
assert.ok(await confereSenha('Senha123', h));
assert.ok(!(await confereSenha('senha123', h)));
assert.ok(!(await confereSenha('Senha123', null)));
assert.ok(senhaFraca('curta1'));
assert.ok(senhaFraca('semnumeros'));
assert.ok(senhaFraca('jabez12345', 'jabez@x.com'));
assert.equal(senhaFraca('Revenda2026', 'ana@x.com'), '');

// Permissões: nível traz os de baixo; administrador tem tudo
assert.deepEqual(normalizar(['distribuidor.distribuir', 'nao-existe']), ['distribuidor', 'distribuidor.editar', 'distribuidor.distribuir']);
assert.deepEqual(normalizar(['processos.editar']), ['processos', 'processos.editar']);
assert.ok(pode({ papel: 'admin', permissoes: [] }, 'usuarios'));
assert.ok(!pode({ papel: 'gestor', permissoes: ['hub.crm'] }, 'usuarios', 'custos'));
assert.ok(efetivas({ papel: 'sdr', permissoes: ['distribuidor.gestao'] }).includes('distribuidor.editar'));

// Primeiro administrador: o SQL cria a linha com o hash do código do link (supabase/usuarios.sql)
const codigoAdmin = 'a'.repeat(64);
await banco.criar({ email: 'gerente@revendamais.com.br', nome: 'Jabez', papel: 'admin', convite_hash: hashCodigo(codigoAdmin), convite_expira: new Date(Date.now() + 864e5).toISOString() });
let r = await chamar(sessao, { acao: 'entrar', email: 'gerente@revendamais.com.br', senha: 'qualquer1' });
assert.equal(r.status, 401);   // ainda sem senha
r = await chamar(sessao, { acao: 'convite', codigo: codigoAdmin });
assert.deepEqual(r.json, { nome: 'Jabez', email: 'gerente@revendamais.com.br', primeiro: true });
assert.equal((await chamar(sessao, { acao: 'convite', codigo: 'b'.repeat(64) })).status, 410);
assert.equal((await chamar(sessao, { acao: 'criarSenha', codigo: codigoAdmin, senha: 'fraca' })).status, 400);
r = await chamar(sessao, { acao: 'criarSenha', codigo: codigoAdmin, senha: 'Revenda2026' });
assert.equal(r.status, 200);
assert.ok(r.setCookie.includes('HttpOnly') && r.setCookie.includes('Secure') && r.setCookie.includes('SameSite=Lax'));
let admin = r.cookie;
assert.equal(r.json.usuario.admin, true);
assert.equal((await chamar(sessao, { acao: 'convite', codigo: codigoAdmin })).status, 410);   // o link vale uma vez

// eu: sem cookie 401 (e apaga o cookie); com cookie, a pessoa
r = await chamar(sessao, { acao: 'eu' });
assert.equal(r.status, 401); assert.ok(r.setCookie.includes('Max-Age=0'));
r = await chamar(sessao, { acao: 'eu' }, admin);
assert.equal(r.json.usuario.email, 'gerente@revendamais.com.br');
assert.ok(!('senha_hash' in r.json.usuario));

// Entrar: senha errada 5 vezes bloqueia por 15 minutos, mesmo acertando depois
r = await chamar(sessao, { acao: 'entrar', email: 'GERENTE@revendamais.com.br ', senha: 'Revenda2026' });
assert.equal(r.status, 200); assert.ok(r.cookie);
assert.equal((await chamar(sessao, { acao: 'entrar', email: 'ninguem@x.com', senha: 'Revenda2026' })).json.erro, 'E-mail ou senha incorretos.');

// Administrador cria um consultor: volta o código do link, sem senha ainda
r = await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Ana Souza', email: 'ana@revendamais.com.br', papel: 'consultor', permissoes: ['hub.crm', 'hub.controle', 'processos'] } }, admin);
assert.equal(r.status, 200);
const ana = r.json.usuario;
assert.match(r.json.codigo, /^[0-9a-f]{64}$/);
assert.equal(ana.temSenha, false); assert.ok(ana.linkAte);
assert.deepEqual(ana.permissoes, ['hub.crm', 'hub.controle', 'processos']);
assert.equal((await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Outra', email: 'ana@revendamais.com.br', papel: 'sdr' } }, admin)).status, 409);
r = await chamar(sessao, { acao: 'criarSenha', codigo: r.json.codigo, senha: 'AnaSenha99' });
let anaCookie = r.cookie;
assert.equal(r.json.usuario.nome, 'Ana Souza');

// A consultora não abre a lista de usuários nem passa em exigir() de outra permissão
assert.equal((await chamar(usuarios, { acao: 'listar' }, anaCookie)).status, 403);
const pedido = function (c) { return new Request('https://hub.test/api/x', { method: 'POST', headers: { cookie: 'rm_sessao=' + c } }); };
assert.equal((await exigir(pedido(anaCookie), {}, 'custos')).status, 403);
const corpo = { _quem: { nome: 'Falso', email: 'falso@x.com' } };
assert.equal((await exigir(pedido(anaCookie), corpo, 'hub.crm', 'custos')).email, 'ana@revendamais.com.br');
assert.deepEqual(corpo._quem, { nome: 'Ana Souza', email: 'ana@revendamais.com.br' });   // o registro usa quem está logado
assert.equal((await exigir(new Request('https://hub.test/api/x'), {})).status, 401);

// Bloqueio por tentativas erradas
for (let i = 0; i < 5; i++) assert.equal((await chamar(sessao, { acao: 'entrar', email: 'ana@revendamais.com.br', senha: 'errada123' })).status, 401);
assert.equal((await chamar(sessao, { acao: 'entrar', email: 'ana@revendamais.com.br', senha: 'AnaSenha99' })).status, 429);
// Novo link de acesso desbloqueia e troca a senha ("esqueci a senha")
r = await chamar(usuarios, { acao: 'link', id: ana.id }, admin);
assert.equal(r.status, 200);
assert.equal((await chamar(sessao, { acao: 'convite', codigo: r.json.codigo })).json.primeiro, false);
await chamar(sessao, { acao: 'criarSenha', codigo: r.json.codigo, senha: 'NovaSenha77' });
assert.equal((await chamar(sessao, { acao: 'eu' }, anaCookie)).status, 401);   // a sessão antiga caiu
r = await chamar(sessao, { acao: 'entrar', email: 'ana@revendamais.com.br', senha: 'NovaSenha77' });
anaCookie = r.cookie;

// A própria pessoa muda nome e telefone; trocar a senha derruba os outros aparelhos e mantém este
r = await chamar(sessao, { acao: 'perfil', nome: '  Ana  Souza Lima ', fone: '(41) 99999-0000', email: 'hack@x.com' }, anaCookie);
assert.equal(r.json.usuario.nome, 'Ana Souza Lima'); assert.equal(r.json.usuario.email, 'ana@revendamais.com.br');
const outroAparelho = (await chamar(sessao, { acao: 'entrar', email: 'ana@revendamais.com.br', senha: 'NovaSenha77' })).cookie;
assert.equal((await chamar(sessao, { acao: 'senha', atual: 'errada', nova: 'Trocada123' }, anaCookie)).status, 400);
r = await chamar(sessao, { acao: 'senha', atual: 'NovaSenha77', nova: 'Trocada123' }, anaCookie);
assert.equal(r.status, 200); anaCookie = r.cookie;
assert.equal((await chamar(sessao, { acao: 'eu' }, anaCookie)).status, 200);
assert.equal((await chamar(sessao, { acao: 'eu' }, outroAparelho)).status, 401);

// Travas: ninguém tira o próprio acesso; sempre sobra um administrador; só administrador dá permissão de usuários
const jabez = (await chamar(sessao, { acao: 'eu' }, admin)).json.usuario;
assert.equal((await chamar(usuarios, { acao: 'salvar', usuario: { id: jabez.id, nome: 'Jabez', email: jabez.email, papel: 'gestor' } }, admin)).status, 400);
assert.equal((await chamar(usuarios, { acao: 'excluir', id: jabez.id }, admin)).status, 400);
r = await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Gestora', email: 'gestora@revendamais.com.br', papel: 'personalizado', permissoes: ['usuarios', 'custos'] } }, admin);
const gestora = r.json.usuario;
const gestoraCookie = (await chamar(sessao, { acao: 'criarSenha', codigo: r.json.codigo, senha: 'Painel2026' })).cookie;
assert.equal((await chamar(usuarios, { acao: 'listar' }, gestoraCookie)).json.usuarios.length, 3);
assert.equal((await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Xavier', email: 'x@revendamais.com.br', papel: 'admin' } }, gestoraCookie)).status, 403);
assert.equal((await chamar(usuarios, { acao: 'salvar', usuario: { id: jabez.id, nome: 'Jabez', email: jabez.email, papel: 'admin' } }, gestoraCookie)).status, 403);
assert.equal((await chamar(usuarios, { acao: 'link', id: jabez.id }, gestoraCookie)).status, 403);
// ...mas cuida dos outros: desativar derruba a sessão na hora
r = await chamar(usuarios, { acao: 'salvar', usuario: { id: ana.id, nome: 'Ana Souza Lima', email: ana.email, papel: 'consultor', permissoes: ana.permissoes, ativo: false } }, gestoraCookie);
assert.equal(r.status, 200); assert.equal(r.json.usuario.ativo, false);
assert.equal((await chamar(sessao, { acao: 'eu' }, anaCookie)).status, 401);
assert.equal((await chamar(sessao, { acao: 'entrar', email: 'ana@revendamais.com.br', senha: 'Trocada123' })).status, 403);
assert.equal((await chamar(usuarios, { acao: 'excluir', id: ana.id }, gestoraCookie)).status, 200);
assert.equal(linhas.size, 2);
// Promover a gestora a administradora; aí o Jabez já pode deixar de ser
await chamar(usuarios, { acao: 'salvar', usuario: { id: gestora.id, nome: 'Gestora', email: gestora.email, papel: 'admin' } }, admin);
assert.equal((await chamar(usuarios, { acao: 'salvar', usuario: { id: jabez.id, nome: 'Jabez', email: jabez.email, papel: 'gestor' } }, gestoraCookie)).status, 200);
assert.ok(eventos.some(function (e) { return e === 'usuarios: Alterou o usuário Jabez: papel de Administrador para Gestor'; }));
assert.ok(eventos.includes('login: Fez o primeiro acesso e criou a senha'));
// Consultor externo: papel fixo, nunca com o Distribuidor (mesmo com a caixa marcada)
r = await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Carla Externa', email: 'carla@revendamais.com.br', papel: 'externo', permissoes: ['hub.crm', 'processos', 'distribuidor', 'distribuidor.editar'] } }, gestoraCookie);   // a gestora já é administradora aqui
assert.equal(r.status, 200);
assert.equal(r.json.usuario.papel, 'externo');
assert.deepEqual(r.json.usuario.permissoes.filter(function (p) { return p.startsWith('distribuidor'); }), []);
// Painel de gestão: só administrador e gestor (ou um Personalizado escolhido a dedo); consultor e SDR nunca, mesmo marcando
for (const [papel, fica] of [['consultor', false], ['externo', false], ['sdr', false], ['gestor', true], ['personalizado', true]]) {
  r = await chamar(usuarios, { acao: 'salvar', usuario: { nome: 'Pessoa ' + papel, email: papel + '.gestao@revendamais.com.br', papel: papel, permissoes: ['processos', 'gestao'] } }, gestoraCookie);
  assert.equal(r.json.usuario.permissoes.includes('gestao'), fica, papel);
}
/* ---------- Comercial interno ou externo: não depende do papel e não é acesso ---------- */
const lista = async function () { const x = await chamar(usuarios, { acao: 'listar' }, gestoraCookie); return Object.fromEntries(x.json.usuarios.map(function (u) { return [u.email, u]; })); };
blob.get = async function () { return { statusCode: 200, stream: new Response(JSON.stringify({ pessoas: [{ id: 'g', email: 'gestora@revendamais.com.br', grupo: 'externo', situacao: 'ativo' }] })).body, blob: { etag: 'e' } }; };
let us = await lista();
assert.equal(us['carla@revendamais.com.br'].comercial, 'externo');   // sem escolha, vale o papel
assert.equal(us['gestora@revendamais.com.br'].comercial, 'externo');  // posta no time pelo painel, antes de existir a escolha
// A página sabe pela sessão se a pessoa tem calculadora de metas ("Minha calculadora" no menu e no início)
const minha = async function () { return (await chamar(sessao, { acao: 'eu' }, gestoraCookie)).json.usuario.comercial; };
assert.equal(await minha(), 'externo');   // sem a marca em Usuários, vale o time do painel
const doPainel = blob.get;
blob.get = async function () { throw new Error('fora do ar'); };
assert.equal(await minha(), '');          // sem o painel, a sessão continua abrindo
blob.get = doPainel;
// O próprio administrador se marca, sem mudar o papel nem o acesso
const minhas = us['gestora@revendamais.com.br'].permissoes.length;
r = await chamar(usuarios, { acao: 'comercial', id: gestora.id, comercial: 'interno' }, gestoraCookie);
assert.equal(r.status, 200); assert.equal(r.json.usuario.comercial, 'interno'); assert.equal(r.json.usuario.papel, 'admin'); assert.equal(r.json.usuario.permissoes.length, minhas);
r = await chamar(usuarios, { acao: 'salvar', usuario: { id: gestora.id, nome: 'Gestora', email: gestora.email, papel: 'admin', comercial: 'externo' } }, gestoraCookie);
assert.equal(r.status, 200); assert.equal(r.json.usuario.comercial, 'externo');
assert.equal((await chamar(usuarios, { acao: 'comercial', id: gestora.id, comercial: 'chefe' }, gestoraCookie)).status, 400);
await chamar(usuarios, { acao: 'comercial', id: gestora.id, comercial: 'nao' }, gestoraCookie);
assert.equal(await minha(), '');          // "não é comercial" escolhido em Usuários ganha do time do painel
// A marca não vira permissão, e salvar sem dizer nada (tela antiga aberta) não apaga a escolha
const carla = us['carla@revendamais.com.br'];
r = await chamar(usuarios, { acao: 'comercial', id: carla.id, comercial: 'nao' }, gestoraCookie);
assert.equal(r.json.usuario.comercial, ''); assert.deepEqual(r.json.usuario.permissoes, carla.permissoes); assert.deepEqual(r.json.usuario.permissoesSalvas, carla.permissoesSalvas);
r = await chamar(usuarios, { acao: 'salvar', usuario: { id: carla.id, nome: 'Carla Externa', email: carla.email, papel: 'personalizado', permissoes: ['hub.crm', 'comercial.interno', 'inventada'] } }, gestoraCookie);
assert.equal(r.json.usuario.comercial, ''); assert.deepEqual(r.json.usuario.permissoes, ['hub.crm']);
assert.ok(eventos.some(function (e) { return e === 'usuarios: Alterou o usuário Carla Externa: comercial: não é comercial'; }));

console.log('ok: sessao e usuarios');
