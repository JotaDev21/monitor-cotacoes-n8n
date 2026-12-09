// Regras do monitor. Este arquivo e copiado para dentro do fluxo do n8n
// pelo gerar-fluxo.js. Os produtos vem de books.toscrape.com, um site feito
// para praticar coleta de dados.
const CONFIG = {
  quedaMinimaPct: 5, // avisa quando o preco cai pelo menos isso
  historicoMaximo: 50, // registros guardados por produto
  produtos: [
    { nome: 'A Light in the Attic', url: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html', precoDesejado: 45 },
    { nome: 'Tipping the Velvet', url: 'https://books.toscrape.com/catalogue/tipping-the-velvet_999/index.html', precoDesejado: 50 },
    { nome: 'Soumission', url: 'https://books.toscrape.com/catalogue/soumission_998/index.html', precoDesejado: 40 },
  ],
};

const moeda = (v) => '£' + v.toFixed(2);

function extrairPreco(html) {
  const m = String(html || '').match(/<p class="price_color">\s*[^\d<]*([\d.,]+)\s*<\/p>/);
  if (!m) return null;
  const preco = Number(m[1].replace(',', '.'));
  return Number.isFinite(preco) && preco > 0 ? preco : null;
}

// resultados: [{ produto, html, erro }]. Devolve os textos de aviso.
// simular: finge que o primeiro produto custava 20% a mais, sem gravar nada.
function analisar(estado, resultados, agora, simular = false) {
  estado.historico = estado.historico || {};
  estado.falhas = estado.falhas || {};
  const avisos = [];

  resultados.forEach(({ produto, html, erro }, i) => {
    const { nome, url, precoDesejado } = produto;
    const preco = erro ? null : extrairPreco(html);

    if (preco === null) {
      // avisa so na primeira falha seguida, para nao repetir a cada execucao
      if (!simular && !estado.falhas[url]) avisos.push(`⚠️ Não consegui ler o preço de ${nome}. Vou tentar de novo na próxima verificação.`);
      if (!simular) estado.falhas[url] = (estado.falhas[url] || 0) + 1;
      return;
    }
    if (!simular && estado.falhas[url]) {
      avisos.push(`✅ ${nome} voltou a responder: ${moeda(preco)}.`);
      delete estado.falhas[url];
    }

    const lista = estado.historico[url] || [];
    let anterior = lista.length ? lista[lista.length - 1].preco : null;
    if (simular && i === 0) anterior = Math.round(preco * 120) / 100;

    if (anterior !== null && preco < anterior) {
      const pct = ((anterior - preco) / anterior) * 100;
      if (pct >= CONFIG.quedaMinimaPct) {
        avisos.push(`📉 ${nome} caiu ${pct.toFixed(0)}%: de ${moeda(anterior)} para ${moeda(preco)}.\n${url}`);
      }
    }
    const jaEstavaAbaixo = anterior !== null && anterior <= precoDesejado;
    if (preco <= precoDesejado && !jaEstavaAbaixo) {
      avisos.push(`🎯 ${nome} chegou ao preço desejado: ${moeda(preco)} (meta ${moeda(precoDesejado)}).\n${url}`);
    }

    if (!simular) {
      lista.push({ em: agora, preco });
      estado.historico[url] = lista.slice(-CONFIG.historicoMaximo);
    }
  });

  if (simular && avisos.length) avisos.unshift('🧪 Teste com queda simulada (nenhum dado foi gravado)');
  return avisos;
}
