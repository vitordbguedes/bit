# Bit

Assistente que só responde com o que está na fonte, mostra o trecho ao lado de cada frase e avisa quando não sabe.

![O Bit respondendo, com o trecho da fonte marcado ao lado](docs/tela.webp)

## O problema

No atendimento, a resposta errada parece igual à certa. A pessoa age com base nela, reclama depois, e a empresa paga duas vezes: o prejuízo e o retrabalho. O Bit inverte a ordem: primeiro procura a prova, só depois decide se responde.

## O que faz

- Responde em português, inglês, espanhol, italiano e francês, a partir de uma base de fatos com origem.
- Escolhe uma saída para cada pergunta: responde, responde em parte, pergunta de volta, passa para uma pessoa ou recusa.
- Conversa: puxa o próximo assunto no fim da resposta e entende respostas curtas, como "sim", "conta mais" e "agora não".
- Sem certeza suficiente, mostra o registro mais próximo e diz que ele não vale como resposta.
- Sugere até três perguntas prontas e o case ou projeto que combina com a conversa.
- Lê um texto colado e passa a responder sobre ele, sem enviar nada para fora do navegador.
- Entra em outro site com um arquivo: `embed.js`.

São quatro bases: uma real, sobre o meu trabalho, publicada pelo meu portfólio, e três de empresas fictícias (Tamarim Entregas, Casa Murici e Cartão Aroeira).

## Como decide

O motor é determinístico e nenhum modelo de linguagem participa da resposta. Ele pesa as palavras da pergunta, dá nota a cada registro da base, junta doze sinais em uma certeza e compara com o mínimo de 0,6. O mínimo é uma decisão de negócio: depende de quanto custa errar e de quanto custa um atendimento humano. O site tem um simulador para isso.

Detalhes em [docs/arquitetura.md](docs/arquitetura.md) e nas [decisões](docs/decisoes/).

## Evidência

658 perguntas rotuladas. 331 serviram para ajustar o motor. Os números abaixo são das outras 327.

| Medida | Resultado | Intervalo de 95% |
| --- | --- | --- |
| Decisões certas | 83,2% | 78,9% a 87,5% |
| Perguntas com resposta na base que foram respondidas | 80,1% | 74,4% a 85,5% |
| Respostas dadas que estavam erradas | 8,2% | 4,4% a 12,3% |

Nas 272 perguntas simples, de cada 100 respostas dadas estavam erradas 46 na busca por palavra-chave, 32 na busca clássica (BM25) e 8 no Bit.

Em três textos que ele nunca tinha visto, com 42 perguntas: nenhuma resposta inventada nas 15 sem resposta. Das 27 respondíveis, acertou 12, apontou o trecho certo em mais 10 sem afirmar e deixou 5 sem ajuda.

Tudo sai de `eval/report.json`, gerado por `npm run relatorio`.

## Limites

- Perguntas reescritas com outras palavras: acerta 65%. Nas demais, prefere não responder.
- Perguntas que chegam perto do que a base tem, mas pedem outra coisa: ainda responde indevidamente em 20% dos casos do teste.
- As perguntas foram escritas para o projeto e não vieram de clientes. O conjunto de teste ficou fora do ajuste, mas foi medido mais de uma vez durante o desenvolvimento.
- Não calcula, não compara documentos e não cruza bases.

## Como rodar

Node 22 ou mais novo.

```sh
npm install
npm run dev        # site em modo de desenvolvimento
npm run check      # lint, tipos, testes, build e testes no navegador
npm run relatorio  # refaz a medição
```

`npm run check` falha se a qualidade cair abaixo do piso definido em `tests/quality.test.ts`.

## Usar em outro site

```html
<script src="https://vitordbguedes.github.io/bit/embed.js"></script>
<button onclick="BitEmbed.open({ lang: 'pt' })">Perguntar ao Bit</button>
```

Para uma página que já tem o próprio painel, `motor.js` entrega só a conversa, sem tela:

```js
const bit = await BitMotor.criar('pt');
bit.open();             // a abertura
await bit.ask('sim');   // { text, next, links, sources }
```

É assim que funciona o robozinho do meu portfólio.

A cor de destaque da janela vem de `--bit-accent`, definida na página que recebe a janela.

## Autoria

Projeto de Vitor Guedes. Construído com agentes de IA; a regra de negócio, a decisão de produto e a validação são minhas.

As tabelas de palavras vêm do ConceptNet Numberbatch 19.08 (CC BY-SA 4.0) e as fontes têm licença SIL OFL 1.1. Ver [NOTICE](NOTICE).

© 2026 Vitor Guedes. Todos os direitos reservados.
