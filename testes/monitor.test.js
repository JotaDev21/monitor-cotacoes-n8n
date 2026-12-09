// Roda o codigo que esta dentro do fluxo gerado. Uso: node --test
const test = require('node:test');
const assert = require('node:assert');
const fluxo = require('../fluxos/monitor.json');

const codigo = (nome) => fluxo.nodes.find((n) => n.name === nome).parameters.jsCode;

// respostas no formato de cada API, com os 8 ativos do CONFIG
function apis({ btc = 288000, usd = 5.6859, petr = 41.76, cripto = true, acoes = true } = {}) {
  return {
    cripto: cripto
      ? JSON.stringify({ bitcoin: { brl: btc, brl_24h_change: 1.2 }, ethereum: { brl: 8600, brl_24h_change: 0.5 }, solana: { brl: 354, brl_24h_change: -2 } })
      : '<html>Too Many Requests</html>',
    moeda: JSON.stringify({ USDBRL: { bid: String(usd), pctChange: '-0.4' }, EURBRL: { bid: '6.1839', pctChange: '0.1' } }),
    acao: acoes
      ? JSON.stringify({ results: [{ symbol: 'PETR4', regularMarketPrice: petr, regularMarketChangePercent: 2.9 }, { symbol: 'VALE3', regularMarketPrice: 58.39, regularMarketChangePercent: 0 }, { symbol: 'ITUB4', regularMarketPrice: 39.28, regularMarketChangePercent: 0.4 }] })
      : JSON.stringify({ error: true, message: 'limite' }),
  };
}

function criar() {
  const estado = {};
  const gatilho = (ativo) => (nome) => ({ isExecuted: nome === ativo });
  const requisicoes = (disparou) => new Function('$', codigo('Ativos'))(gatilho(disparou)).map((i) => i.json);
  // um item por API, como sai do no HTTP Request
  const rodar = (dados, disparou = 'A cada hora', erros = {}) => {
    const lista = requisicoes(disparou);
    const itens = lista.map((r) => (erros[r.fonte] ? { error: { message: 'timeout' } } : { data: dados[r.fonte] }));
    return new Function('$getWorkflowStaticData', '$input', '$', codigo('Analisar cotações'))(
      () => estado,
      { all: () => itens.map((json) => ({ json })) },
      () => ({ all: () => lista.map((json) => ({ json })) }),
    ).map((i) => i.json.texto);
  };
  return { estado, rodar, requisicoes };
}

test('uma requisicao por fonte, com todos os ativos dela', () => {
  const r = criar().requisicoes('A cada hora');
  assert.equal(r.length, 3);
  assert.match(r[0].url, /ids=bitcoin,ethereum,solana/);
  assert.match(r[1].url, /USD-BRL,EUR-BRL/);
  assert.match(r[2].url, /quote\/PETR4,VALE3,ITUB4$/);
});

test('primeira leitura grava historico e nao avisa', () => {
  const m = criar();
  assert.deepEqual(m.rodar(apis()), []);
  assert.equal(Object.keys(m.estado.historico).length, 8);
});

test('avisa alta e queda acima do minimo e ignora variacao pequena', () => {
  const m = criar();
  m.rodar(apis());
  const avisos = m.rodar(apis({ btc: 297000, petr: 40.1, usd: 5.70 }));
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /📈 Bitcoin subiu 3,1% desde a última leitura: de R\$ 288\.000,00 para R\$ 297\.000,00/);
  assert.match(avisos[1], /📉 Petrobras PN caiu 4,0%/);
});

test('alvo avisa uma vez ao cruzar e volta a valer depois de sair da faixa', () => {
  const m = criar();
  m.rodar(apis({ petr: 44 }));
  assert.ok(m.rodar(apis({ petr: 45.2 })).some((a) => /Petrobras PN passou de R\$ 45,00: agora R\$ 45,20/.test(a)));
  assert.deepEqual(m.rodar(apis({ petr: 45.3 })), []);
  m.rodar(apis({ petr: 44.5 }));
  assert.ok(m.rodar(apis({ petr: 45.1 })).some((a) => /passou de R\$ 45,00/.test(a)));
});

test('alvo abaixo usa 4 casas para moedas', () => {
  const m = criar();
  m.rodar(apis({ usd: 5.52 }));
  const avisos = m.rodar(apis({ usd: 5.4987 }));
  assert.ok(avisos.some((a) => /Dólar ficou abaixo de R\$ 5,5000: agora R\$ 5,4987/.test(a)));
});

test('falha avisa uma vez por ativo e depois avisa a volta', () => {
  const m = criar();
  m.rodar(apis());
  const falhas = m.rodar(apis({ cripto: false }), 'A cada hora');
  assert.equal(falhas.filter((a) => /Não consegui ler a cotação/.test(a)).length, 3);
  assert.deepEqual(m.rodar(apis(), 'A cada hora', { cripto: true }), []);
  assert.match(m.rodar(apis()).join('\n'), /Bitcoin voltou a responder/);
});

test('resposta de erro da API conta como falha', () => {
  const m = criar();
  m.rodar(apis());
  const avisos = m.rodar(apis({ acoes: false }));
  assert.equal(avisos.length, 3);
  assert.ok(avisos.every((a) => /Não consegui ler/.test(a)));
});

test('simulacao avisa sem gravar nada', () => {
  const m = criar();
  m.rodar(apis());
  const antes = JSON.stringify(m.estado);
  const avisos = m.rodar(apis(), 'Testar com variação simulada');
  assert.match(avisos[0], /Teste com variação simulada/);
  assert.match(avisos[1], /Bitcoin subiu 5,0%/);
  assert.equal(JSON.stringify(m.estado), antes);
});

test('resumo diario lista todas as cotacoes sem mexer no historico', () => {
  const m = criar();
  m.rodar(apis());
  const antes = JSON.stringify(m.estado);
  const [resumo] = m.rodar(apis({ acoes: false }), 'Resumo das 18h');
  assert.match(resumo, /Resumo das cotações/);
  assert.match(resumo, /Bitcoin: R\$ 288\.000,00 \(\+1,2% em 24h\)/);
  assert.match(resumo, /Solana: R\$ 354,00 \(−2,0% em 24h\)/);
  assert.match(resumo, /Petrobras PN: sem cotação agora/);
  assert.equal(JSON.stringify(m.estado), antes);
});

test('historico fica limitado', () => {
  const m = criar();
  for (let i = 0; i < 210; i++) m.rodar(apis());
  assert.equal(m.estado.historico['cripto:bitcoin'].length, 200);
});
