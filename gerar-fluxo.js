// Gera fluxos/monitor.json a partir de src/monitor.js. Uso: node gerar-fluxo.js
const fs = require('fs');
const path = require('path');

const monitor = fs.readFileSync(path.join(__dirname, 'src', 'monitor.js'), 'utf8');

const listar = `${monitor}
const simular = $('Testar com queda simulada').isExecuted;
return CONFIG.produtos.map((produto) => ({ json: { ...produto, simular } }));`;

// a pagina baixada vem na mesma ordem da lista de produtos
const analisarNo = `${monitor}
const estado = $getWorkflowStaticData('global');
const produtos = $('Produtos').all().map((i) => i.json);
const resultados = $input.all().map((item, i) => ({
  produto: produtos[i],
  html: item.json.data,
  erro: item.json.error,
}));
const simular = produtos.some((p) => p.simular);
// o Telegram le a mensagem como HTML, entao & < > precisam ser protegidos
const html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
return analisar(estado, resultados, Date.now(), simular).map((texto) => ({ json: { texto: html(texto) } }));`;

const no = (name, type, typeVersion, position, parameters, extra = {}) =>
  ({ id: name, name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra });
const ligar = (destino) => ({ main: [[{ node: destino, type: 'main', index: 0 }]] });

const fluxo = {
  name: 'Monitor de precos',
  nodes: [
    no('A cada 6 horas', 'scheduleTrigger', 1.2, [0, 0], { rule: { interval: [{ field: 'hours', hoursInterval: 6 }] } }),
    no('Testar com queda simulada', 'manualTrigger', 1, [0, 200], {}),
    no('Produtos', 'code', 2, [240, 100], { jsCode: listar }),
    no('Baixar pagina', 'httpRequest', 4.2, [480, 100], {
      url: '={{ $json.url }}',
      options: { timeout: 20000, response: { response: { responseFormat: 'text', outputPropertyName: 'data' } } },
    }, { onError: 'continueRegularOutput', retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 }),
    no('Analisar precos', 'code', 2, [720, 100], { jsCode: analisarNo }),
    // preencha o Chat ID no n8n depois de importar; ele nao fica no repositorio
    no('Enviar alerta', 'telegram', 1.2, [960, 100], {
      chatId: '',
      text: '={{ $json.texto }}',
      additionalFields: { appendAttribution: false, disable_web_page_preview: true, parse_mode: 'HTML' },
    }),
  ],
  connections: {
    'A cada 6 horas': ligar('Produtos'),
    'Testar com queda simulada': ligar('Produtos'),
    Produtos: ligar('Baixar pagina'),
    'Baixar pagina': ligar('Analisar precos'),
    'Analisar precos': ligar('Enviar alerta'),
  },
  settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo' },
  active: false,
};

fs.mkdirSync(path.join(__dirname, 'fluxos'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'fluxos', 'monitor.json'), JSON.stringify(fluxo, null, 2) + '\n');
console.log('Gerado: fluxos/monitor.json');
