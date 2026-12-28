import type { Lang, Outcome } from '../engine/types';

export interface Copy {
  title: string;
  lede: string;
  navAsk: string;
  navMethod: string;
  navMeasure: string;
  navPaste: string;
  lang: string;
  base: string;
  send: string;
  placeholder: string;
  loading: string;
  loadError: string;
  source: string;
  passage: string;
  inspector: string;
  close: string;
  reset: string;
  suggestions: string;
  channels: string;
  emptySource: string;
  methodTitle: string;
  method: string[];
  measureTitle: string;
  measureLead: string;
  measureNote: string;
  measure: {
    n: string;
    accuracy: string;
    answered: string;
    risk: string;
    invention: string;
    threshold: string;
    method: string;
  };
  pasteTitle: string;
  pasteLead: string;
  pasteName: string;
  pasteGo: string;
  credit: string;
  by: string;
  copyright: string;
  portfolio: string;
  model: {
    label: string;
    legend: string;
    example: string;
    yours: string;
    confidence: string;
    threshold: string;
    facts: (n: number) => string;
  };
  outcomes: Record<Outcome, string>;
  kinds: Record<string, string>;
}

export const COPY: Record<Lang, Copy> = {
  pt: {
    title: 'Bit',
    lede: 'Responde só com o que está registrado. A fonte fica ao lado de cada frase. Quando a base não cobre a pergunta, o Bit diz isso.',
    navAsk: 'Perguntar',
    navMethod: 'Como decide',
    navMeasure: 'Medida',
    navPaste: 'Seu texto',
    lang: 'Idioma',
    base: 'Base',
    send: 'Enviar',
    placeholder: 'Escreva a pergunta',
    loading: 'Carregando a base e as tabelas de palavras.',
    loadError: 'Não consegui carregar a base. Recarregue a página.',
    source: 'Fonte',
    passage: 'Trecho publicado',
    inspector: 'Conta da resposta',
    close: 'Fechar',
    reset: 'Recomeçar',
    suggestions: 'Também dá para perguntar',
    channels: 'Quem responde',
    emptySource: 'Toque numa frase para ver o trecho que a sustenta.',
    methodTitle: 'Como o Bit decide',
    method: [
      'O motor é determinístico. A mesma pergunta, na mesma base, devolve a mesma resposta.',
      'Ele lê o idioma, separa o assunto do pedido e busca o fato que cobre a pergunta.',
      'A confiança sai de um modelo pequeno, treinado nas perguntas de desenvolvimento. O limiar 0,6 veio do custo de errar contra o custo de passar para uma pessoa.',
      'Nesta versão nenhum modelo de linguagem escreve. Cada frase já existia na base, ou é uma frase fixa do próprio Bit.',
      'Há cinco saídas: responde, responde em parte, pergunta de volta, passa para uma pessoa, ou recusa.',
    ],
    measureTitle: 'O que a medida mostrou',
    measureLead: '303 perguntas reservadas, que o treino não viu. Os números abaixo saem de eval/report.json.',
    measureNote: 'A tabela de métodos usa só as 249 perguntas simples, uma de cada vez. Por isso a acurácia dela não é a mesma do resumo.',
    measure: { n: 'perguntas', accuracy: 'acurácia', answered: 'respondidas', risk: 'risco', invention: 'invenção', threshold: 'limiar', method: 'método' },
    pasteTitle: 'Perguntar sobre o seu texto',
    pasteLead: 'Cole um regulamento, um FAQ ou notas de reunião. O Bit cita o trecho. Não inventa o que o texto não diz.',
    pasteName: 'Nome da base',
    pasteGo: 'Usar este texto',
    credit: 'Tabelas de palavras derivadas do ConceptNet Numberbatch 19.08, licença CC BY-SA 4.0.',
    by: 'por',
    copyright: '© 2026 Vitor Guedes · Bit, projeto autoral. Todos os direitos reservados.',
    portfolio: 'Portfólio',
    model: {
      label: 'Maquete da base de fatos. Cada quarteirão é um tema e cada coluna é um fato publicado.',
      legend:
        'A maquete é a própria base: cada quarteirão é um tema, cada coluna é um fato publicado. Quando chega uma pergunta, as colunas que o motor considerou sobem até a nota que ele deu a cada uma. As que sustentam a resposta acendem em azul, e a altura delas é a confiança da resposta. Abaixo do limiar de 0,6, o Bit não dá a resposta como certa: responde em parte, pergunta de volta ou passa para uma pessoa. Enquanto você não pergunta, a maquete percorre as perguntas de exemplo da base. A posição dos quarteirões no tabuleiro só organiza o desenho.',
      example: 'Pergunta de exemplo da base',
      yours: 'Sua pergunta',
      confidence: 'confiança',
      threshold: 'limiar',
      facts: (n) => (n === 1 ? '1 fato' : `${n} fatos`),
    },
    outcomes: {
      answer: 'Respondeu',
      partial: 'Respondeu em parte',
      clarify: 'Perguntou de volta',
      handoff: 'Passou para uma pessoa',
      decline: 'Recusou',
      social: 'Cumprimento',
    },
    kinds: { real: 'Base real', ficticia: 'Base fictícia', visitante: 'Texto colado' },
  },
  en: {
    title: 'Bit',
    lede: 'Answers only with what is on record. The source sits next to each sentence. When the base does not cover the question, Bit says so.',
    navAsk: 'Ask',
    navMethod: 'How it decides',
    navMeasure: 'Measurement',
    navPaste: 'Your text',
    lang: 'Language',
    base: 'Base',
    send: 'Send',
    placeholder: 'Write the question',
    loading: 'Loading the base and the word tables.',
    loadError: 'The base did not load. Reload the page.',
    source: 'Source',
    passage: 'Published passage',
    inspector: 'How the answer was made',
    close: 'Close',
    reset: 'Start over',
    suggestions: 'You can also ask',
    channels: 'Who answers',
    emptySource: 'Tap a sentence to see the passage that supports it.',
    methodTitle: 'How Bit decides',
    method: [
      'The engine is deterministic. The same question, on the same base, returns the same answer.',
      'It reads the language, separates the subject from the request, and looks for the fact that covers the question.',
      'Confidence comes from a small model trained on the development questions. The 0.6 threshold came from the cost of a wrong answer against the cost of handing off to a person.',
      'In this version no language model writes. Every sentence already existed in the base, or is a fixed sentence of Bit itself.',
      'There are five exits: answer, partial answer, ask back, hand off to a person, or decline.',
    ],
    measureTitle: 'What the measurement showed',
    measureLead: '303 reserved questions, never used in training. The numbers below come from eval/report.json.',
    measureNote: 'The method table uses only the 249 single questions, one at a time. That is why its accuracy is not the same as the summary.',
    measure: { n: 'questions', accuracy: 'accuracy', answered: 'answered', risk: 'risk', invention: 'invention', threshold: 'threshold', method: 'method' },
    pasteTitle: 'Ask about your own text',
    pasteLead: 'Paste a policy, a FAQ or meeting notes. Bit quotes the passage. It does not invent what the text does not say.',
    pasteName: 'Base name',
    pasteGo: 'Use this text',
    credit: 'Word tables derived from ConceptNet Numberbatch 19.08, license CC BY-SA 4.0.',
    by: 'by',
    copyright: '© 2026 Vitor Guedes · Bit, an original project. All rights reserved.',
    portfolio: 'Portfolio',
    model: {
      label: 'Scale model of the facts base. Each block is a topic and each column is a published fact.',
      legend:
        'The model is the base itself: each block is a topic, each column a published fact. When a question arrives, the columns the engine considered rise to the score it gave each one. The ones that support the answer light up in blue, and their height is the confidence of the answer. Below the 0.6 threshold, Bit does not treat the answer as settled: it answers in part, asks back or hands off to a person. Until you ask, the model goes through the example questions of the base. Where a block sits on the board only organizes the drawing.',
      example: 'Example question from the base',
      yours: 'Your question',
      confidence: 'confidence',
      threshold: 'threshold',
      facts: (n) => (n === 1 ? '1 fact' : `${n} facts`),
    },
    outcomes: {
      answer: 'Answered',
      partial: 'Partial answer',
      clarify: 'Asked back',
      handoff: 'Handed to a person',
      decline: 'Declined',
      social: 'Greeting',
    },
    kinds: { real: 'Real base', ficticia: 'Fictional base', visitante: 'Pasted text' },
  },
  es: {
    title: 'Bit',
    lede: 'Responde solo con lo que está registrado. La fuente queda al lado de cada frase. Cuando la base no cubre la pregunta, Bit lo dice.',
    navAsk: 'Preguntar',
    navMethod: 'Cómo decide',
    navMeasure: 'Medida',
    navPaste: 'Tu texto',
    lang: 'Idioma',
    base: 'Base',
    send: 'Enviar',
    placeholder: 'Escribe la pregunta',
    loading: 'Cargando la base y las tablas de palabras.',
    loadError: 'No pude cargar la base. Recarga la página.',
    source: 'Fuente',
    passage: 'Fragmento publicado',
    inspector: 'Cuenta de la respuesta',
    close: 'Cerrar',
    reset: 'Empezar de nuevo',
    suggestions: 'También puedes preguntar',
    channels: 'Quién responde',
    emptySource: 'Toca una frase para ver el fragmento que la sostiene.',
    methodTitle: 'Cómo decide Bit',
    method: [
      'El motor es determinista. La misma pregunta, en la misma base, devuelve la misma respuesta.',
      'Lee el idioma, separa el asunto del pedido y busca el hecho que cubre la pregunta.',
      'La confianza sale de un modelo pequeño, entrenado con las preguntas de desarrollo. El umbral 0,6 salió del costo de errar frente al costo de pasar a una persona.',
      'En esta versión no escribe ningún modelo de lenguaje. Cada frase ya existía en la base, o es una frase fija del propio Bit.',
      'Hay cinco salidas: responde, responde en parte, pregunta de vuelta, pasa a una persona o rechaza.',
    ],
    measureTitle: 'Lo que mostró la medida',
    measureLead: '303 preguntas reservadas, que el entrenamiento no vio. Los números salen de eval/report.json.',
    measureNote: 'La tabla de métodos usa solo las 249 preguntas simples, una por vez. Por eso su exactitud no es la misma del resumen.',
    measure: { n: 'preguntas', accuracy: 'exactitud', answered: 'respondidas', risk: 'riesgo', invention: 'invención', threshold: 'umbral', method: 'método' },
    pasteTitle: 'Preguntar sobre tu texto',
    pasteLead: 'Pega un reglamento, un FAQ o notas de reunión. Bit cita el fragmento. No inventa lo que el texto no dice.',
    pasteName: 'Nombre de la base',
    pasteGo: 'Usar este texto',
    credit: 'Tablas de palabras derivadas de ConceptNet Numberbatch 19.08, licencia CC BY-SA 4.0.',
    by: 'de',
    copyright: '© 2026 Vitor Guedes · Bit, proyecto de autoría propia. Todos los derechos reservados.',
    portfolio: 'Portafolio',
    model: {
      label: 'Maqueta de la base de hechos. Cada manzana es un tema y cada columna es un hecho publicado.',
      legend:
        'La maqueta es la propia base: cada manzana es un tema, cada columna un hecho publicado. Cuando llega una pregunta, las columnas que el motor consideró suben hasta la nota que les dio. Las que sostienen la respuesta se encienden en azul, y su altura es la confianza de la respuesta. Por debajo del umbral de 0,6, Bit no da la respuesta por segura: responde en parte, pregunta de vuelta o pasa a una persona. Mientras no preguntes, la maqueta recorre las preguntas de ejemplo de la base. El lugar de cada manzana en el tablero solo ordena el dibujo.',
      example: 'Pregunta de ejemplo de la base',
      yours: 'Tu pregunta',
      confidence: 'confianza',
      threshold: 'umbral',
      facts: (n) => (n === 1 ? '1 hecho' : `${n} hechos`),
    },
    outcomes: {
      answer: 'Respondió',
      partial: 'Respondió en parte',
      clarify: 'Preguntó de vuelta',
      handoff: 'Pasó a una persona',
      decline: 'Rechazó',
      social: 'Saludo',
    },
    kinds: { real: 'Base real', ficticia: 'Base ficticia', visitante: 'Texto pegado' },
  },
  it: {
    title: 'Bit',
    lede: 'Risponde solo con ciò che è registrato. La fonte sta accanto a ogni frase. Quando la base non copre la domanda, Bit lo dice.',
    navAsk: 'Chiedere',
    navMethod: 'Come decide',
    navMeasure: 'Misura',
    navPaste: 'Il tuo testo',
    lang: 'Lingua',
    base: 'Base',
    send: 'Invia',
    placeholder: 'Scrivi la domanda',
    loading: 'Carico la base e le tabelle di parole.',
    loadError: 'Non sono riuscito a caricare la base. Ricarica la pagina.',
    source: 'Fonte',
    passage: 'Brano pubblicato',
    inspector: 'Conto della risposta',
    close: 'Chiudi',
    reset: 'Ricomincia',
    suggestions: 'Puoi anche chiedere',
    channels: 'Chi risponde',
    emptySource: 'Tocca una frase per vedere il brano che la sostiene.',
    methodTitle: 'Come decide Bit',
    method: [
      'Il motore è deterministico. La stessa domanda, sulla stessa base, restituisce la stessa risposta.',
      'Legge la lingua, separa il tema dalla richiesta e cerca il fatto che copre la domanda.',
      'La confidenza esce da un modello piccolo, addestrato sulle domande di sviluppo. La soglia 0,6 è uscita dal costo di sbagliare contro il costo di passare a una persona.',
      'In questa versione non scrive nessun modello linguistico. Ogni frase esisteva già nella base, oppure è una frase fissa di Bit.',
      'Ci sono cinque uscite: risponde, risponde in parte, richiede, passa a una persona, oppure rifiuta.',
    ],
    measureTitle: 'Cosa ha mostrato la misura',
    measureLead: '303 domande riservate, mai usate nell addestramento. I numeri escono da eval/report.json.',
    measureNote: 'La tabella dei metodi usa solo le 249 domande semplici, una alla volta. Per questo la sua accuratezza non è quella del riepilogo.',
    measure: { n: 'domande', accuracy: 'accuratezza', answered: 'risposte', risk: 'rischio', invention: 'invenzione', threshold: 'soglia', method: 'metodo' },
    pasteTitle: 'Chiedere sul tuo testo',
    pasteLead: 'Incolla un regolamento, una FAQ o note di riunione. Bit cita il brano. Non inventa ciò che il testo non dice.',
    pasteName: 'Nome della base',
    pasteGo: 'Usa questo testo',
    credit: 'Tabelle di parole derivate da ConceptNet Numberbatch 19.08, licenza CC BY-SA 4.0.',
    by: 'di',
    copyright: '© 2026 Vitor Guedes · Bit, progetto originale. Tutti i diritti riservati.',
    portfolio: 'Portfolio',
    model: {
      label: 'Plastico della base di fatti. Ogni isolato è un tema e ogni colonna è un fatto pubblicato.',
      legend:
        'Il plastico è la base stessa: ogni isolato è un tema, ogni colonna un fatto pubblicato. Quando arriva una domanda, le colonne che il motore ha considerato salgono fino al punteggio che ha dato a ciascuna. Quelle che sostengono la risposta si accendono in blu, e la loro altezza è la confidenza della risposta. Sotto la soglia di 0,6, Bit non dà la risposta per certa: risponde in parte, richiede o passa a una persona. Finché non chiedi, il plastico scorre le domande di esempio della base. La posizione degli isolati sul tavolo serve solo a ordinare il disegno.',
      example: 'Domanda di esempio della base',
      yours: 'La tua domanda',
      confidence: 'confidenza',
      threshold: 'soglia',
      facts: (n) => (n === 1 ? '1 fatto' : `${n} fatti`),
    },
    outcomes: {
      answer: 'Ha risposto',
      partial: 'Ha risposto in parte',
      clarify: 'Ha richiesto',
      handoff: 'Ha passato a una persona',
      decline: 'Ha rifiutato',
      social: 'Saluto',
    },
    kinds: { real: 'Base reale', ficticia: 'Base fittizia', visitante: 'Testo incollato' },
  },
  fr: {
    title: 'Bit',
    lede: 'Répond uniquement avec ce qui est enregistré. La source reste à côté de chaque phrase. Quand la base ne couvre pas la question, Bit le dit.',
    navAsk: 'Demander',
    navMethod: 'Comment il décide',
    navMeasure: 'Mesure',
    navPaste: 'Votre texte',
    lang: 'Langue',
    base: 'Base',
    send: 'Envoyer',
    placeholder: 'Écrivez la question',
    loading: 'Chargement de la base et des tables de mots.',
    loadError: 'La base n a pas chargé. Rechargez la page.',
    source: 'Source',
    passage: 'Extrait publié',
    inspector: 'Compte de la réponse',
    close: 'Fermer',
    reset: 'Recommencer',
    suggestions: 'Vous pouvez aussi demander',
    channels: 'Qui répond',
    emptySource: 'Touchez une phrase pour voir l extrait qui la soutient.',
    methodTitle: 'Comment Bit décide',
    method: [
      'Le moteur est déterministe. La même question, sur la même base, rend la même réponse.',
      'Il lit la langue, sépare le sujet de la demande et cherche le fait qui couvre la question.',
      'La confiance vient d un petit modèle entraîné sur les questions de développement. Le seuil 0,6 vient du coût d une erreur face au coût d un passage à une personne.',
      'Dans cette version, aucun modèle de langage n écrit. Chaque phrase existait déjà dans la base, ou est une phrase fixe de Bit.',
      'Il y a cinq sorties : répondre, répondre en partie, redemander, passer à une personne, ou refuser.',
    ],
    measureTitle: 'Ce que la mesure a montré',
    measureLead: '303 questions réservées, jamais vues à l entraînement. Les chiffres viennent de eval/report.json.',
    measureNote: 'Le tableau des méthodes utilise seulement les 249 questions simples, une à la fois. C est pourquoi son exactitude n est pas celle du résumé.',
    measure: { n: 'questions', accuracy: 'exactitude', answered: 'répondues', risk: 'risque', invention: 'invention', threshold: 'seuil', method: 'méthode' },
    pasteTitle: 'Demander sur votre texte',
    pasteLead: 'Collez un règlement, une FAQ ou des notes de réunion. Bit cite l extrait. Il n invente pas ce que le texte ne dit pas.',
    pasteName: 'Nom de la base',
    pasteGo: 'Utiliser ce texte',
    credit: 'Tables de mots dérivées de ConceptNet Numberbatch 19.08, licence CC BY-SA 4.0.',
    by: 'par',
    copyright: '© 2026 Vitor Guedes · Bit, projet original. Tous droits réservés.',
    portfolio: 'Portfolio',
    model: {
      label: 'Maquette de la base de faits. Chaque îlot est un thème et chaque colonne est un fait publié.',
      legend:
        'La maquette est la base elle-même : chaque îlot est un thème, chaque colonne un fait publié. Quand une question arrive, les colonnes que le moteur a considérées montent jusqu’à la note qu’il a donnée à chacune. Celles qui soutiennent la réponse s’allument en bleu, et leur hauteur est la confiance de la réponse. Sous le seuil de 0,6, Bit ne tient pas la réponse pour acquise : il répond en partie, redemande ou passe à une personne. Tant que vous ne demandez rien, la maquette parcourt les questions d’exemple de la base. La place des îlots sur le plateau sert seulement à ordonner le dessin.',
      example: 'Question d’exemple de la base',
      yours: 'Votre question',
      confidence: 'confiance',
      threshold: 'seuil',
      facts: (n) => (n === 1 ? '1 fait' : `${n} faits`),
    },
    outcomes: {
      answer: 'A répondu',
      partial: 'A répondu en partie',
      clarify: 'A redemandé',
      handoff: 'A passé à une personne',
      decline: 'A refusé',
      social: 'Salutation',
    },
    kinds: { real: 'Base réelle', ficticia: 'Base fictive', visitante: 'Texte collé' },
  },
};

export const LANG_LABEL: Record<Lang, string> = { pt: 'PT', en: 'EN', es: 'ES', it: 'IT', fr: 'FR' };
