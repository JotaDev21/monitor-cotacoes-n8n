// Baixa as paginas de verdade e roda a analise, sem n8n nem Telegram.
// Uso: node rodar-local.js            (leitura normal)
//      node rodar-local.js --simular  (finge uma queda no primeiro produto)
const fs = require('fs');
const path = require('path');

const codigo = fs.readFileSync(path.join(__dirname, 'src', 'monitor.js'), 'utf8');
const { CONFIG, analisar } = new Function(`${codigo}; return { CONFIG, analisar };`)();

(async () => {
  const resultados = [];
  for (const produto of CONFIG.produtos) {
    try {
      const r = await fetch(produto.url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      resultados.push({ produto, html: await r.text() });
    } catch (e) {
      resultados.push({ produto, erro: e.message });
    }
  }
  const estado = {};
  const simular = process.argv.includes('--simular');
  const avisos = analisar(estado, resultados, Date.now(), simular);
  for (const [url, lista] of Object.entries(estado.historico || {})) console.log(lista[0].preco, url);
  console.log(avisos.length ? '\n' + avisos.join('\n\n') : '\nNenhum aviso nesta leitura.');
})();
