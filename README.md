# Monitor de preços com alerta no Telegram

Automação em n8n que verifica preços de produtos a cada 6 horas, guarda o histórico e avisa no Telegram quando o preço cai. Projeto demonstrativo.

Os produtos vêm de [books.toscrape.com](https://books.toscrape.com), um site feito para praticar coleta de dados. Como os preços dele não mudam, há um gatilho de teste que **simula** uma queda, identificado assim na mensagem.

| Parte | Situação |
|---|---|
| Leitura de preços no site real | Testada (`node rodar-local.js`) |
| Regras de alerta, falhas e histórico | Cobertas por testes automatizados |
| Fluxo no n8n Cloud com envio pelo Telegram | Testado com a queda simulada; publicado com verificação a cada 6 horas |

## Demonstração

### Simulação no navegador

Abra `demo/index.html`, mude um preço e clique em **Verificar agora**. Usa as mesmas regras de `src/monitor.js`, sem n8n, Telegram ou acesso à internet.

![Simulação: quedas de preço, preço desejado, falha e recuperação](docs/demo.gif)

[Ver em vídeo (MP4)](docs/demo.mp4) · [Vídeo de apresentação, 27s (MP4)](docs/video-apresentacao.mp4)

### Fluxo real

Alerta recebido no Telegram ao rodar o teste com queda simulada:

![Alerta de queda de preço no Telegram](docs/alerta-telegram.png)

Fluxo no editor do n8n:

![Fluxo do monitor no n8n](docs/fluxo-n8n.png)

## O que faz

- Baixa a página de cada produto, com 3 tentativas e limite de 20 segundos
- Avisa quando o preço cai pelo menos 5% desde a última leitura
- Avisa uma vez quando o preço chega ao valor desejado
- Avisa quando não consegue ler um preço e quando volta a conseguir, sem repetir o mesmo aviso
- Guarda as últimas 50 leituras de cada produto
- Envia as mensagens em HTML, protegendo caracteres especiais

```mermaid
flowchart LR
  A[A cada 6 horas] --> P[Produtos]
  T[Testar com queda simulada] --> P
  P --> B[Baixar página] --> R[Analisar preços] --> E[Enviar alerta no Telegram]
```

## Como rodar

1. Importe `fluxos/monitor.json` no n8n
2. Crie um bot no @BotFather e cadastre o token como credencial no nó **Enviar alerta**
3. Envie uma mensagem ao seu bot e preencha o **Chat ID** no mesmo nó
4. Clique em **Execute workflow** a partir de **Testar com queda simulada** para receber um alerta de teste
5. Publique (ative) o fluxo para as verificações automáticas

Para testar só a leitura dos preços, sem n8n:

```powershell
node rodar-local.js
node rodar-local.js --simular
```

## Desenvolvimento

As regras ficam em `src/monitor.js`, com a lista de produtos e os preços desejados no começo. Depois de alterar:

```powershell
node gerar-fluxo.js
node --test
```

## Limitações desta versão

- O histórico fica nos dados internos do fluxo, que o n8n só guarda nas execuções automáticas
- A leitura do preço depende do HTML do site; outro site exige outra regra de extração
- Para lojas reais, confira antes os termos de uso e o `robots.txt`

## Próximos passos

- [ ] Histórico em banco de dados ou planilha, com gráfico
- [ ] Cadastrar produtos pelo próprio Telegram
