# Bit

Assistente que responde só com o que está registrado, mostra o trecho ao lado de cada frase e diz quando não sabe.

[Abrir o Bit](https://vitordbguedes.github.io/bit/)

## O que ele faz

- Lê a pergunta em português, inglês ou espanhol. A interface também abre nessas três línguas, com os botões PT, EN e ES no topo.
- Busca o fato na base, mede a confiança e escolhe uma saída: responde, responde em parte, pergunta de volta, passa para uma pessoa, ou recusa.
- Cita o trecho publicado. Não escreve frase nova.
- Nesta versão nenhum modelo de linguagem entra na resposta.
- No topo, uma maquete da base: cada tema é um quarteirão e cada fato, uma coluna. A cada pergunta, as colunas que o motor considerou sobem até a nota dele, e as que sustentam a resposta acendem na altura da confiança.

Há quatro bases: o trabalho de Vitor Guedes, tirado do portfólio, e três bases fictícias (Tamarim Entregas, Casa Murici, Cartão Aroeira). Também dá para colar um texto e perguntar sobre ele.

## Como decide

O motor é determinístico. O limiar de confiança é 0,6, escolhido pelo custo de errar contra o custo de passar a pergunta para uma pessoa.

Nas 303 perguntas reservadas, que o treino não viu:

| Medida | Resultado |
| --- | --- |
| Acerto | 82,5% |
| Perguntas respondidas quando havia resposta | 78,1% |
| Risco entre as respostas dadas | 11,6% |
| Invenção quando não havia o que dizer | 11,9% |

A busca por palavra-chave, nas perguntas simples, acerta 57,0%. O motor completo acerta 75,5% nesse mesmo recorte, com menos invenção. Os números saem de `eval/report.json`.

## Como rodar

Precisa do Node 22 ou mais novo.

```sh
npm install
npm run dev
npm run check
npm run avaliar
```

## Tabelas de palavras

As tabelas em `public/vectors/` vêm do ConceptNet Numberbatch 19.08, licença CC BY-SA 4.0. A fonte Instrument Serif da assinatura, em `public/fonts/`, tem licença SIL Open Font License 1.1. O código é MIT. Ver [NOTICE](NOTICE).

## Autoria

Projeto de Vitor Guedes. O motor, a decisão de produto e a validação são dele. Construído com assistência de modelo de linguagem.
