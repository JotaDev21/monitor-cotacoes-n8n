// Busca as cotacoes de verdade e roda a analise, sem n8n nem Telegram.
// Uso: node rodar-local.js            (resumo com as cotacoes atuais)
//      node rodar-local.js --simular  (finge uma alta de 5% no primeiro ativo)
const fs = require('fs');
const path = require('path');

const codigo = fs.readFileSync(path.join(__dirname, 'src', 'monitor.js'), 'utf8');
const { montarRequisicoes, analisar } = new Function(`${codigo}; return { montarRequisicoes, analisar };`)();

(async () => {
  const respostas = [];
  for (const { fonte, url } of montarRequisicoes()) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      respostas.push({ fonte, texto: await r.text() });
    } catch (e) {
      respostas.push({ fonte, erro: e.message });
      console.log(`Falha em ${fonte}: ${e.message}`);
    }
  }
  const simular = process.argv.includes('--simular');
  const estado = {};
  const avisos = analisar(estado, respostas, Date.now(), simular ? { simular } : { resumo: true });
  console.log(avisos.length ? avisos.join('\n\n') : 'Nenhum aviso nesta leitura.');
})();
