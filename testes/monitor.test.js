// Roda o codigo que esta dentro do fluxo gerado. Uso: node --test
const test = require('node:test');
const assert = require('node:assert');
const fluxo = require('../fluxos/monitor.json');

const codigo = (nome) => fluxo.nodes.find((n) => n.name === nome).parameters.jsCode;
const pagina = (preco) => `<h1>Livro</h1><p class="price_color">£${preco}</p>`;

function criar() {
  const estado = {};
  const produtos = (simular = false) => new Function('$', codigo('Produtos'))(
    () => ({ isExecuted: simular }),
  ).map((i) => i.json);
  // paginas: um item por produto, como sai do no HTTP Request
  const rodar = (paginas, simular = false) => {
    const lista = produtos(simular);
    return new Function('$getWorkflowStaticData', '$input', '$', codigo('Analisar precos'))(
      () => estado,
      { all: () => paginas.map((json) => ({ json })) },
      () => ({ all: () => lista.map((json) => ({ json })) }),
    ).map((i) => i.json.texto);
  };
  return { estado, rodar };
}

const precos = (a, b, c) => [a, b, c].map((p) => ({ data: pagina(p) }));

test('primeira leitura grava historico e nao avisa', () => {
  const m = criar();
  assert.deepEqual(m.rodar(precos('51.77', '53.74', '50.10')), []);
  assert.equal(Object.keys(m.estado.historico).length, 3);
});

test('avisa queda acima do minimo e ignora queda pequena', () => {
  const m = criar();
  m.rodar(precos('51.77', '53.74', '50.10'));
  const avisos = m.rodar(precos('47.00', '53.00', '50.10'));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /A Light in the Attic caiu 9%: de £51.77 para £47.00/);
});

test('avisa uma vez quando chega ao preco desejado', () => {
  const m = criar();
  m.rodar(precos('51.77', '53.74', '50.10'));
  assert.ok(m.rodar(precos('51.77', '49.90', '50.10')).some((a) => /Tipping the Velvet chegou ao preço desejado/.test(a)));
  assert.deepEqual(m.rodar(precos('51.77', '49.90', '50.10')), []);
});

test('falha avisa uma vez e depois avisa a volta', () => {
  const m = criar();
  m.rodar(precos('51.77', '53.74', '50.10'));
  const erro = [{ error: { message: 'timeout' } }, { data: pagina('53.74') }, { data: '<html>mudou</html>' }];
  assert.equal(m.rodar(erro).filter((a) => /Não consegui ler/.test(a)).length, 2);
  assert.deepEqual(m.rodar(erro), []);
  assert.match(m.rodar(precos('51.77', '53.74', '50.10')).join('\n'), /voltou a responder/);
});

test('simulacao avisa sem gravar nada', () => {
  const m = criar();
  m.rodar(precos('51.77', '53.74', '50.10'));
  const antes = JSON.stringify(m.estado);
  const avisos = m.rodar(precos('51.77', '53.74', '50.10'), true);
  assert.match(avisos[0], /Teste com queda simulada/);
  assert.match(avisos[1], /A Light in the Attic caiu 17%/);
  assert.equal(JSON.stringify(m.estado), antes);
});

test('historico fica limitado', () => {
  const m = criar();
  for (let i = 0; i < 60; i++) m.rodar(precos('51.77', '53.74', '50.10'));
  assert.equal(Object.values(m.estado.historico)[0].length, 50);
});

test('protege caracteres especiais para o Telegram', () => {
  const estado = {};
  const produto = { nome: 'Livro <A & B>', url: 'https://exemplo.test/x_1', precoDesejado: 1 };
  const rodar = (preco) => new Function('$getWorkflowStaticData', '$input', '$', codigo('Analisar precos'))(
    () => estado,
    { all: () => [{ json: { data: pagina(preco) } }] },
    () => ({ all: () => [{ json: produto }] }),
  ).map((x) => x.json.texto);
  rodar('20.00');
  const [aviso] = rodar('10.00');
  assert.match(aviso, /Livro &lt;A &amp; B&gt; caiu 50%/);
});
