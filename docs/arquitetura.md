# Arquitetura

Tudo roda no navegador. Não há servidor, chave nem envio de dados.

```mermaid
flowchart LR
  P[Pergunta] --> L[Leitura<br/>idioma, palavras, assunto]
  B[(Base de fatos<br/>com origem e validade)] --> I[Índice]
  T[(Tabelas de palavras<br/>sentido em 5 línguas)] --> I
  L --> R[Busca<br/>nota para cada fato]
  I --> R
  R --> D{Decisão<br/>certeza e regras do dono}
  D -->|acima do mínimo| A[Resposta com os trechos]
  D -->|abaixo| N[Registro mais próximo<br/>e uma pessoa]
  D -->|ambígua| C[Pergunta de volta]
```

## Partes

| Pasta | O que tem |
| --- | --- |
| `src/engine/` | O motor, sem dependência de tela. `read` lê, `rank` dá nota, `decide` calcula a certeza, `engine` escolhe a saída |
| `src/site/` | A página: painel, cena em 3D, simulador e evidência |
| `src/embed.tsx` | A janela para outros sites |
| `bases/` | Os fatos. `vitor/portfolio.json` vem do portfólio; `vitor/leitura.json` só acrescenta exemplos de pergunta e redação curta |
| `eval/` | Perguntas rotuladas, textos colados e o relatório |
| `scripts/` | Compila bases, ajusta pesos e mede |
| `semantic/` | Como as tabelas de palavras foram geradas |

## Um fato

Cada fato tem identificador, assunto, texto publicado, estado (medido, declarado, simulado, protótipo ou fictício), origem, período e, se for o caso, data de validade. Um fato vencido não entra em resposta.

## Três modelos pequenos

São regressões logísticas com os pesos visíveis em `src/engine/model*.json`: o completo, o que funciona só com palavras (enquanto as tabelas de 1,3 MB por língua não chegam) e o de texto colado, que não tem exemplos escritos pelo dono.

## A cena em 3D

`src/site/scene/work.ts` transforma o registro da resposta no que a cena desenha: peso das palavras, nota dos fatos, certeza e mínimo. Nada é inventado para a imagem. O Three.js só é baixado quando a leitura chega perto, e a página funciona sem WebGL.
