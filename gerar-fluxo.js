// Gera fluxos/monitor.json a partir de src/monitor.js. Uso: node gerar-fluxo.js
const fs = require('fs');
const path = require('path');

const monitor = fs.readFileSync(path.join(__dirname, 'src', 'monitor.js'), 'utf8');

const listar = `${monitor}
const simular = $('Testar com variação simulada').isExecuted;
const resumo = $('Resumo das 18h').isExecuted;
return montarRequisicoes().map((r) => ({ json: { ...r, simular, resumo } }));`;

// a resposta de cada API vem na mesma ordem das requisicoes
const analisarNo = `${monitor}
const estado = $getWorkflowStaticData('global');
const requisicoes = $('Ativos').all().map((i) => i.json);
const respostas = $input.all().map((item, i) => ({
  fonte: requisicoes[i].fonte,
  texto: item.json.data,
  erro: item.json.error,
}));
const { simular, resumo } = requisicoes[0] || {};
// o Telegram le a mensagem como HTML, entao & < > precisam ser protegidos
const html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
return analisar(estado, respostas, Date.now(), { simular, resumo }).map((texto) => ({ json: { texto: html(texto) } }));`;

const no = (name, type, typeVersion, position, parameters, extra = {}) =>
  ({ id: name, name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra });
const ligar = (destino) => ({ main: [[{ node: destino, type: 'main', index: 0 }]] });

const fluxo = {
  name: 'Monitor de cotacoes',
  nodes: [
    no('A cada hora', 'scheduleTrigger', 1.2, [0, -100], { rule: { interval: [{ field: 'hours', hoursInterval: 1 }] } }),
    no('Resumo das 18h', 'scheduleTrigger', 1.2, [0, 100], { rule: { interval: [{ field: 'days', triggerAtHour: 18 }] } }),
    no('Testar com variação simulada', 'manualTrigger', 1, [0, 300], {}),
    no('Ativos', 'code', 2, [240, 100], { jsCode: listar }),
    no('Buscar cotações', 'httpRequest', 4.2, [480, 100], {
      url: '={{ $json.url }}',
      options: { timeout: 20000, response: { response: { responseFormat: 'text', outputPropertyName: 'data' } } },
    }, { onError: 'continueRegularOutput', retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 }),
    no('Analisar cotações', 'code', 2, [720, 100], { jsCode: analisarNo }),
    // preencha o Chat ID no n8n depois de importar; ele nao fica no repositorio
    no('Enviar alerta', 'telegram', 1.2, [960, 100], {
      chatId: '',
      text: '={{ $json.texto }}',
      additionalFields: { appendAttribution: false, disable_web_page_preview: true, parse_mode: 'HTML' },
    }),
  ],
  connections: {
    'A cada hora': ligar('Ativos'),
    'Resumo das 18h': ligar('Ativos'),
    'Testar com variação simulada': ligar('Ativos'),
    Ativos: ligar('Buscar cotações'),
    'Buscar cotações': ligar('Analisar cotações'),
    'Analisar cotações': ligar('Enviar alerta'),
  },
  settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo' },
  active: false,
};

fs.mkdirSync(path.join(__dirname, 'fluxos'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'fluxos', 'monitor.json'), JSON.stringify(fluxo, null, 2) + '\n');
console.log('Gerado: fluxos/monitor.json');
