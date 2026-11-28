// A ficha aparece enquanto a IA escreve: iaJsonParcial (ia-pedido.js) lê o JSON pela metade.
// Rodar: node testes/ia-parcial.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const c = {};
vm.createContext(c);
vm.runInContext(fs.readFileSync(new URL('../precos.js', import.meta.url), 'utf8') + '\n' +
  fs.readFileSync(new URL('../ia-pedido.js', import.meta.url), 'utf8') + ';this.p = iaJsonParcial;', c);

const final = { proposta: { cliente: 'Prime "Veículos"', desconto: 12.5, modalidades: { mensal: true, anual: false } },
  lead: { empresa: 'Prime', contato: 'Paulo\\Ana' }, crm: { dor: 'Perde lead\nno fim de semana', vazio: '' },
  pontos_em_aberto: ['a', 'b, c'], feedback: { nota: 7, spin: {}, lista: [] } };
const json = JSON.stringify(final, null, 1);

// Qualquer pedaço vira um objeto válido (ou null bem no começo), e nunca inventa valor
for (let i = 0; i <= json.length; i++) {
  const r = c.p(json.slice(0, i));
  if (i > 2) assert.ok(r, 'parou em ' + JSON.stringify(json.slice(0, i)));
  if (!r) continue;
  const v = (r.proposta || {}).cliente;
  if (v !== undefined) assert.ok(final.proposta.cliente.startsWith(v));   // texto pela metade, nunca outro
  if ((r.proposta || {}).desconto !== undefined) assert.equal(r.proposta.desconto, 12.5);   // número só inteiro
}
assert.equal(JSON.stringify(c.p(json)), JSON.stringify(final));
assert.equal(c.p('{"crm":{"dor":"Perde lead\\nno').crm.dor, 'Perde lead\nno');
assert.equal(c.p('{"crm":{"dor":"Perde\\').crm.dor, 'Perde');   // barra do escape ainda sozinha
assert.equal(JSON.stringify(c.p('{"crm":{"do')), '{"crm":{}}');      // chave pela metade fica de fora
console.log('ok: ia parcial');
