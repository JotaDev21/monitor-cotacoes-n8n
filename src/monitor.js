// Regras do monitor. Este arquivo e copiado para dentro do fluxo do n8n
// pelo gerar-fluxo.js e tambem e usado pela demo no navegador.
// Cotacoes de APIs publicas e gratuitas, sem cadastro:
//   cripto: CoinGecko · moedas: AwesomeAPI · acoes da B3: brapi.dev
const CONFIG = {
  variacaoMinimaPct: 3, // avisa quando sobe ou cai pelo menos isso desde a ultima leitura
  historicoMaximo: 200, // leituras guardadas por ativo
  // Sem token, a brapi so libera PETR4, VALE3, ITUB4 e MGLU3. Com um token
  // gratuito de brapi.dev qualquer acao da B3 funciona.
  brapiToken: '',
  // acima / abaixo: avisa uma vez quando o preco cruza esse valor (opcional)
  ativos: [
    { tipo: 'cripto', codigo: 'bitcoin', nome: 'Bitcoin', acima: 300000, abaixo: 250000 },
    { tipo: 'cripto', codigo: 'ethereum', nome: 'Ethereum' },
    { tipo: 'cripto', codigo: 'solana', nome: 'Solana' },
    { tipo: 'moeda', codigo: 'USD-BRL', nome: 'Dólar', acima: 6, abaixo: 5.5 },
    { tipo: 'moeda', codigo: 'EUR-BRL', nome: 'Euro' },
    { tipo: 'acao', codigo: 'PETR4', nome: 'Petrobras PN', acima: 45 },
    { tipo: 'acao', codigo: 'VALE3', nome: 'Vale ON' },
    { tipo: 'acao', codigo: 'ITUB4', nome: 'Itaú PN' },
  ],
};

const FONTES = {
  cripto: {
    url: (cods) => `https://api.coingecko.com/api/v3/simple/price?ids=${cods.join(',')}&vs_currencies=brl&include_24hr_change=true`,
    ler: (j, cod) => j[cod] && { preco: j[cod].brl, dia: j[cod].brl_24h_change },
  },
  moeda: {
    url: (cods) => `https://economia.awesomeapi.com.br/json/last/${cods.join(',')}`,
    ler: (j, cod) => {
      const c = j[cod.replace('-', '')];
      return c && { preco: Number(c.bid), dia: Number(c.pctChange) };
    },
  },
  acao: {
    url: (cods, token) => `https://brapi.dev/api/quote/${cods.join(',')}${token ? '?token=' + token : ''}`,
    ler: (j, cod) => {
      const r = (j.results || []).find((x) => x.symbol === cod);
      return r && { preco: r.regularMarketPrice, dia: r.regularMarketChangePercent };
    },
  },
};

// Uma requisicao por fonte, com todos os ativos dela.
function montarRequisicoes(config = CONFIG) {
  return Object.keys(FONTES)
    .map((fonte) => ({ fonte, cods: config.ativos.filter((a) => a.tipo === fonte).map((a) => a.codigo) }))
    .filter((r) => r.cods.length)
    .map(({ fonte, cods }) => ({ fonte, url: FONTES[fonte].url(cods, config.brapiToken) }));
}

const casas = (a) => (a.tipo === 'moeda' ? 4 : 2);
const reais = (v, a) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: casas(a), maximumFractionDigits: casas(a) });
const pct = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';

// respostas: [{ fonte, texto, erro }], uma por fonte.
// opcoes.simular: finge que o primeiro ativo estava 5% mais barato, sem gravar nada.
// opcoes.resumo: em vez de alertas, devolve uma mensagem com todas as cotacoes.
function analisar(estado, respostas, agora, opcoes = {}, config = CONFIG) {
  const { simular = false, resumo = false } = opcoes;
  estado.historico = estado.historico || {};
  estado.falhas = estado.falhas || {};
  estado.alvos = estado.alvos || {};
  const grava = !simular && !resumo;
  const avisos = [];
  const linhas = [];

  const json = {};
  for (const { fonte, texto, erro } of respostas) {
    try {
      if (erro) throw new Error('falhou');
      json[fonte] = typeof texto === 'string' ? JSON.parse(texto) : texto;
    } catch (e) {
      json[fonte] = null;
    }
  }

  config.ativos.forEach((ativo, i) => {
    const chave = `${ativo.tipo}:${ativo.codigo}`;
    let leitura = null;
    try {
      leitura = json[ativo.tipo] && FONTES[ativo.tipo].ler(json[ativo.tipo], ativo.codigo);
    } catch (e) {
      leitura = null;
    }
    const preco = leitura ? Number(leitura.preco) : NaN;

    if (!Number.isFinite(preco) || preco <= 0) {
      // avisa so na primeira falha seguida, para nao repetir a cada execucao
      if (grava && !estado.falhas[chave]) avisos.push(`⚠️ Não consegui ler a cotação de ${ativo.nome}. Tento de novo na próxima verificação.`);
      if (grava) estado.falhas[chave] = (estado.falhas[chave] || 0) + 1;
      if (resumo) linhas.push(`${ativo.nome}: sem cotação agora`);
      return;
    }
    if (grava && estado.falhas[chave]) {
      avisos.push(`✅ ${ativo.nome} voltou a responder: ${reais(preco, ativo)}.`);
      delete estado.falhas[chave];
    }
    if (resumo) {
      const dia = Number(leitura.dia);
      const sinal = dia > 0 ? '+' : dia < 0 ? '−' : '';
      linhas.push(`${ativo.nome}: ${reais(preco, ativo)}${Number.isFinite(dia) ? ` (${sinal}${pct(Math.abs(dia))} em 24h)` : ''}`);
      return;
    }

    const lista = estado.historico[chave] || [];
    let anterior = lista.length ? lista[lista.length - 1].preco : null;
    if (simular && i === 0) anterior = preco / 1.05;

    if (anterior !== null) {
      const variacao = ((preco - anterior) / anterior) * 100;
      if (Math.abs(variacao) >= config.variacaoMinimaPct) {
        const [icone, verbo] = variacao > 0 ? ['📈', 'subiu'] : ['📉', 'caiu'];
        avisos.push(`${icone} ${ativo.nome} ${verbo} ${pct(Math.abs(variacao))} desde a última leitura: de ${reais(anterior, ativo)} para ${reais(preco, ativo)}.`);
      }
    }

    // alvos: avisa ao cruzar, uma vez; volta a valer quando o preco sai da faixa
    const alvo = estado.alvos[chave] || {};
    if (anterior !== null && ativo.acima !== undefined && preco >= ativo.acima && !alvo.acima) {
      avisos.push(`🎯 ${ativo.nome} passou de ${reais(ativo.acima, ativo)}: agora ${reais(preco, ativo)}.`);
    }
    if (anterior !== null && ativo.abaixo !== undefined && preco <= ativo.abaixo && !alvo.abaixo) {
      avisos.push(`🎯 ${ativo.nome} ficou abaixo de ${reais(ativo.abaixo, ativo)}: agora ${reais(preco, ativo)}.`);
    }
    if (grava) {
      estado.alvos[chave] = {
        acima: ativo.acima !== undefined && preco >= ativo.acima,
        abaixo: ativo.abaixo !== undefined && preco <= ativo.abaixo,
      };
      lista.push({ em: agora, preco });
      estado.historico[chave] = lista.slice(-config.historicoMaximo);
    }
  });

  if (resumo) return [`📊 Resumo das cotações\n\n${linhas.join('\n')}`];
  if (simular && avisos.length) avisos.unshift('🧪 Teste com variação simulada (nenhum dado foi gravado)');
  return avisos;
}
