# Monitor de cotações com alerta no Telegram

Automação em n8n que acompanha criptomoedas, moedas e ações da B3, guarda o histórico e avisa no Telegram quando uma cotação se move de verdade. Projeto demonstrativo; não é recomendação de investimento.

As cotações vêm de APIs públicas e gratuitas, sem cadastro:

| Tipo | Fonte | Exemplos |
|---|---|---|
| Criptomoedas | [CoinGecko](https://www.coingecko.com/en/api) | Bitcoin, Ethereum, Solana |
| Moedas | [AwesomeAPI](https://docs.awesomeapi.com.br/api-de-moedas) | Dólar, Euro |
| Ações da B3 | [brapi.dev](https://brapi.dev) | PETR4, VALE3, ITUB4 |

| Parte | Situação |
|---|---|
| Leitura das três APIs | Testada com cotações reais (`node rodar-local.js`) |
| Regras de alerta, alvos, falhas, resumo e histórico | Cobertas por 10 testes automatizados |
| Painel ao vivo no navegador | Testado com dados reais |
| Fluxo no n8n Cloud com envio pelo Telegram | Testado: alerta simulado entregue no Telegram com a cotação real do Bitcoin |

## O que faz

- Consulta as cotações a cada hora, com uma requisição por fonte, 3 tentativas e limite de 20 segundos
- Avisa quando um ativo sobe ou cai pelo menos 3% desde a última leitura
- Avisa uma vez quando o preço cruza um alvo (acima ou abaixo de um valor), e volta a vigiar quando sai da faixa
- Manda um resumo de todas as cotações às 18h, com a variação de 24 horas
- Avisa quando não consegue ler uma cotação e quando ela volta, sem repetir o mesmo aviso
- Guarda as últimas 200 leituras de cada ativo
- Envia as mensagens em HTML, protegendo caracteres especiais

```mermaid
flowchart LR
  H[A cada hora] --> A[Ativos]
  R[Resumo das 18h] --> A
  T[Testar com variação simulada] --> A
  A --> B[Buscar cotações] --> N[Analisar cotações] --> E[Enviar alerta no Telegram]
```

Exemplos de mensagem:

```
📈 Bitcoin subiu 4,2% desde a última leitura: de R$ 288.742,00 para R$ 301.000,00.
🎯 Dólar ficou abaixo de R$ 5,5000: agora R$ 5,4870.
⚠️ Não consegui ler a cotação de Vale ON. Tento de novo na próxima verificação.
```

## Painel ao vivo

Abra `painel/index.html` no navegador. As criptomoedas atualizam a cada segundo por uma conexão direta com a Binance; dólar e euro a cada 30 segundos, que é o ritmo da AwesomeAPI; as ações a cada minuto, com o atraso de cerca de 15 minutos dos dados gratuitos da B3. Cada cartão mostra o gráfico recente, a variação de 24 horas e quanto falta para os alvos, e os alertas da sessão aparecem ao lado.

![Painel ao vivo com cripto, moedas e ações](docs/painel.png)

[Vídeo de apresentação, 40s (MP4)](docs/video-apresentacao.mp4)

O painel é para acompanhar na tela; os avisos no Telegram continuam com o n8n, a cada hora, porque cada verificação conta como uma execução no n8n Cloud.

## Simulação das regras

Abra `demo/index.html`, mude uma cotação e clique em **Verificar agora**. Usa as mesmas regras de `src/monitor.js`, sem n8n, Telegram ou acesso à internet.

![Simulação: alta, alvo, falha, recuperação e resumo](docs/demo.png)

## Fluxo no n8n

![Fluxo no n8n Cloud depois do teste com variação simulada](docs/n8n-fluxo.png)

## Como rodar

1. Importe `fluxos/monitor.json` no n8n
2. Crie um bot no @BotFather e cadastre o token como credencial no nó **Enviar alerta**
3. Envie uma mensagem ao seu bot e preencha o **Chat ID** no mesmo nó
4. Clique em **Execute workflow** a partir de **Testar com variação simulada** para receber um alerta de teste
5. Publique (ative) o fluxo para as verificações automáticas

Para testar só a leitura das cotações, sem n8n:

```powershell
node rodar-local.js            # resumo com as cotações atuais
node rodar-local.js --simular  # finge uma alta de 5% no primeiro ativo
```

## Configurar os ativos

A lista fica no começo de `src/monitor.js`:

```js
{ tipo: 'cripto', codigo: 'bitcoin', nome: 'Bitcoin', acima: 300000, abaixo: 250000 },
{ tipo: 'moeda', codigo: 'USD-BRL', nome: 'Dólar', abaixo: 5.5 },
{ tipo: 'acao', codigo: 'PETR4', nome: 'Petrobras PN', acima: 45 },
```

- `cripto`: o id da moeda no CoinGecko (`bitcoin`, `ethereum`, `solana`, `cardano`...)
- `moeda`: o par da AwesomeAPI (`USD-BRL`, `EUR-BRL`, `GBP-BRL`, `BTC-BRL`...)
- `acao`: o código na B3. Sem token, a brapi libera só PETR4, VALE3, ITUB4 e MGLU3; com um token gratuito de brapi.dev, qualquer ação. Coloque o token em `brapiToken` no nó **Ativos** do n8n, não no repositório
- `acima` / `abaixo`: alvos opcionais

Depois de alterar:

```powershell
node gerar-fluxo.js
node --test
```

## Limitações desta versão

- O histórico fica nos dados internos do fluxo, que o n8n só guarda nas execuções automáticas
- Ações só têm cotação nova no horário do pregão; fora dele o preço fica parado
- As APIs gratuitas têm limite de requisições; uma consulta por hora fica bem abaixo dele
- O token da brapi, se usado, fica no código do nó; num uso real, o ideal é uma credencial do n8n

## Próximos passos

- [ ] Histórico em banco de dados ou planilha, com gráfico
- [ ] Cadastrar ativos e alvos pelo próprio Telegram
