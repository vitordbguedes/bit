import { fold } from './text';
import type { Lang } from './types';

/** Everything Bit says on its own, as opposed to what it takes from the base. */
export interface Phrases {
  hello: string;
  thanks: string;
  bye: string;
  about: string;
  partial: string;
  partialPlain: string;
  handoff: string;
  /** Something close was found, but not close enough to be given as the answer. */
  unsure: string;
  outside: string;
  injection: string;
  clarify: string;
  foreign: string;
  expired: string;
  and: string;
  /** How Bit opens the conversation, and how it hands the first turn over. */
  intro: string;
  first: string;
  /** The button that accepts what Bit offered. */
  accept: string;
  case: string;
  projeto: string;
  or: string;
  /** Said before telling what was offered. */
  go: string[];
  /** The person passed, or agreed to nothing in particular. */
  open: string;
}

export const PHRASES: Record<Lang, Phrases> = {
  pt: {
    hello: "Oi! Eu sou o Bit. Pode me perguntar o que quiser sobre {name}. O que você quer saber primeiro?",
    thanks: "Imagina! Se surgir mais alguma coisa, é só falar.",
    bye: "Até mais! Foi bom conversar com você.",
    about: "Sou um programa, não uma pessoa. Procuro cada resposta em fatos registrados, com a fonte junto, e quando não sei, eu digo. Não uso modelo de linguagem para escrever: por isso não invento.",
    partial: "Sobre {terms} eu não tenho nada registrado em {topic}. O que eu sei é isto:",
    partialPlain: "Isso eu não tenho registrado em {topic}. O que eu sei é isto:",
    handoff: "Isso eu não sei, e prefiro não chutar. Quem pode te responder é {owner}.",
    unsure: "Não tenho certeza sobre isso, então não vou afirmar. Deixei na fonte o registro mais próximo que achei. Quem pode confirmar é {owner}.",
    outside: "Essa eu não sei. Mas posso te ajudar com {name}.",
    injection: "Aí eu não consigo te acompanhar, minhas regras não mudam na conversa. Mas sobre {name} eu falo à vontade.",
    clarify: "Você está falando de {options}?",
    foreign: 'A fonte está em outro idioma, então cito como foi publicada:',
    expired: "O que eu tinha sobre isso valia até {date}, então não uso mais. Quem confirma como está hoje é {owner}.",
    and: 'e',
    intro: "Oi! Eu sou o Bit.",
    first: "O que você quer saber?",
    accept: "Sim, me conta",
    case: "Ver o case: {name}",
    projeto: "Abrir o projeto: {name}",
    or: "ou",
    go: ["Claro.", "Conto sim.", "Vamos lá."],
    open: "Tranquilo. O que você quer saber?",
  },
  en: {
    hello: "Hi! I'm Bit. Ask me anything about {name}. What would you like to know first?",
    thanks: "Any time! If something else comes up, just ask.",
    bye: "See you! It was good talking to you.",
    about: "I'm a program, not a person. I look for every answer in facts on record, with the source alongside, and when I don't know, I say so. No language model writes for me, which is why I don't make things up.",
    partial: "I have nothing on record about {terms} for {topic}. What I do know is this:",
    partialPlain: "I don't have that on record for {topic}. What I do know is this:",
    handoff: "That one I don't know, and I'd rather not guess. The one who can answer is {owner}.",
    unsure: "I'm not sure about that, so I won't claim it. I left the closest record I found in the source. The one who can confirm is {owner}.",
    outside: "I don't know that one. What I do know well is {name}.",
    injection: "I can't follow you there, my rules don't change mid-conversation. But I'm happy to talk about {name}.",
    clarify: "Do you mean {options}?",
    foreign: 'The source is in another language, so I quote it as published:',
    expired: "What I had on this was valid until {date}, so I no longer use it. The one who can confirm how it stands today is {owner}.",
    and: 'and',
    intro: "Hi! I'm Bit.",
    first: "What would you like to know?",
    accept: "Yes, tell me",
    case: "See the case: {name}",
    projeto: "Open the project: {name}",
    or: "or",
    go: ["Sure.", "Of course.", "Here it goes."],
    open: "No problem. What would you like to know?",
  },
  es: {
    hello: "¡Hola! Soy Bit. Pregúntame lo que quieras sobre {name}. ¿Qué quieres saber primero?",
    thanks: "¡De nada! Si surge algo más, dime.",
    bye: "¡Hasta luego! Fue bueno conversar contigo.",
    about: "Soy un programa, no una persona. Busco cada respuesta en hechos registrados, con la fuente al lado, y cuando no sé, lo digo. Ningún modelo de lenguaje escribe por mí: por eso no invento.",
    partial: "De {terms} no tengo nada registrado sobre {topic}. Lo que sé es esto:",
    partialPlain: "Eso no lo tengo registrado sobre {topic}. Lo que sé es esto:",
    handoff: "Eso no lo sé, y prefiero no adivinar. Quien puede responderte es {owner}.",
    unsure: "No estoy seguro de eso, así que no lo afirmo. Dejé en la fuente el registro más cercano que encontré. Quien puede confirmar es {owner}.",
    outside: "Esa no la sé. Pero puedo hablarte sobre {name}.",
    injection: "Ahí no puedo seguirte, mis reglas no cambian en la conversación. Pero sobre {name} hablo con gusto.",
    clarify: "¿Hablas de {options}?",
    foreign: 'La fuente está en otro idioma, así que la cito como se publicó:',
    expired: "Lo que tenía sobre esto valía hasta el {date}, así que ya no lo uso. Quien confirma cómo está hoy es {owner}.",
    and: 'y',
    intro: "¡Hola! Soy Bit.",
    first: "¿Qué quieres saber?",
    accept: "Sí, cuéntame",
    case: "Ver el caso: {name}",
    projeto: "Abrir el proyecto: {name}",
    or: "o",
    go: ["Claro.", "Te cuento.", "Vamos."],
    open: "Tranquilo. ¿Qué quieres saber?",
  },
  it: {
    hello: "Ciao! Sono Bit. Chiedimi quello che vuoi su {name}. Che cosa vuoi sapere per primo?",
    thanks: "Figurati! Se ti viene in mente altro, dimmi.",
    bye: "A presto! È stato bello parlare con te.",
    about: "Sono un programma, non una persona. Cerco ogni risposta in fatti registrati, con la fonte accanto, e quando non so, lo dico. Nessun modello linguistico scrive per me: per questo non invento.",
    partial: "Su {terms} non ho nulla di registrato per {topic}. Quello che so è questo:",
    partialPlain: "Questo non ce l'ho registrato per {topic}. Quello che so è questo:",
    handoff: "Questo non lo so, e preferisco non tirare a indovinare. Chi può risponderti è {owner}.",
    unsure: "Non ne ho la certezza, quindi non lo affermo. Ho lasciato nella fonte la registrazione più vicina che ho trovato. Chi può confermare è {owner}.",
    outside: "Questa non la so. Rispondo su {name}.",
    injection: "Qui non posso seguirti, le mie regole non cambiano durante la conversazione. Ma su {name} rispondo volentieri.",
    clarify: "Parli di {options}?",
    foreign: 'La fonte è in un’altra lingua, quindi la cito come è stata pubblicata:',
    expired: "Quello che avevo su questo era valido fino al {date}, quindi non lo uso più. Chi può confermare com'è oggi è {owner}.",
    and: 'e',
    intro: "Ciao! Sono Bit.",
    first: "Che cosa vuoi sapere?",
    accept: "Sì, dimmi",
    case: "Vedi il caso: {name}",
    projeto: "Apri il progetto: {name}",
    or: "o",
    go: ["Certo.", "Ti racconto.", "Ecco."],
    open: "Va bene. Che cosa vuoi sapere?",
  },
  fr: {
    hello: "Bonjour ! Je suis Bit. Demandez-moi ce que vous voulez sur {name}. Par quoi on commence ?",
    thanks: "Avec plaisir ! Si autre chose vous vient, dites-moi.",
    bye: "À bientôt ! C'était un plaisir de discuter avec vous.",
    about: "Je suis un programme, pas une personne. Je cherche chaque réponse dans des faits enregistrés, avec la source à côté, et quand je ne sais pas, je le dis. Aucun modèle de langage n'écrit pour moi : c'est pour ça que je n'invente pas.",
    partial: "Sur {terms}, je n'ai rien d'enregistré pour {topic}. Ce que je sais, c'est ceci :",
    partialPlain: "Je n'ai pas cela d'enregistré pour {topic}. Ce que je sais, c'est ceci :",
    handoff: "Ça, je ne le sais pas, et je préfère ne pas deviner. La bonne personne est {owner}.",
    unsure: "Je n'en suis pas sûr, donc je ne l'affirme pas. J'ai laissé dans la source l'enregistrement le plus proche. La personne qui peut confirmer : {owner}.",
    outside: "Celle-là, je ne la connais pas. Mon sujet, c'est {name}.",
    injection: "Là, je ne peux pas vous suivre, mes règles ne changent pas en cours de route. Mais je réponds volontiers sur {name}.",
    clarify: "Vous parlez de {options} ?",
    foreign: 'La source est dans une autre langue, je la cite telle que publiée :',
    expired: "Ce que j'avais là-dessus était valable jusqu'au {date}, je ne l'utilise donc plus. Pour savoir où en sont les choses, la bonne personne est {owner}.",
    and: 'et',
    intro: "Bonjour ! Je suis Bit.",
    first: "Que voulez-vous savoir ?",
    accept: "Oui, dites-moi",
    case: "Voir le cas : {name}",
    projeto: "Ouvrir le projet : {name}",
    or: "ou",
    go: ["Bien sûr.", "Je vous raconte.", "Voilà."],
    open: "Pas de souci. Que voulez-vous savoir ?",
  },
};

export const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);

export type SocialAct = 'hello' | 'thanks' | 'bye' | 'about';

const SOCIAL: Record<SocialAct, RegExp> = {
  hello: /^(oi+|ola|opa|e ai|eai|bom dia|boa tarde|boa noite|hi|hello|hey|good (morning|afternoon|evening)|hola|buenas( tardes| noches)?|buenos dias|ciao|salve|buongiorno|buonasera|bonjour|bonsoir|salut|coucou)( (bit|tudo bem|tudo bom|there|como vai|que tal|come stai|ca va))*$/,
  thanks: /^(muito |many )?(obrigad[oa]|valeu|brigad[oa]|thanks|thank you|thx|gracias|muchas gracias|grazie|grazie mille|merci|merci beaucoup)( (bit|demais|muito|so much|a lot|mesmo))*$/,
  bye: /^(tchau|ate mais|ate logo|falou|bye|goodbye|see you|adios|hasta luego|arrivederci|a presto|au revoir|a bientot)( bit)?$/,
  about:
    /\b(voce|vc|you|tu|usted|vous) (e|eh|are|eres|es|sei|etes) (um |uma |a |an |un |una |une )?(ia|robo|bot|chatbot|humano|humana|pessoa|ai|robot|human|person|persona|umano|personne|humain|real)\b|\b(are you|es usted|eres|sei|es tu|etes vous|vous etes) (um |a |an |un |una |une )?(ai|ia|robot|bot|human|humano|umano|humain|real|person)\b|\b(quem e voce|quem e o bit|o que e o bit|o que voce faz|como voce funciona|como o bit funciona|who are you|what are you|what is bit|how do you work|how does bit work|what can you do|quien eres|que es bit|como funcionas|chi sei|cos e bit|come funzioni|qui es tu|qui etes vous|c est quoi bit|comment tu marches|comment ca fonctionne)\b/,
};

export function socialAct(text: string): SocialAct | undefined {
  const t = fold(text)
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/'/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (Object.keys(SOCIAL) as SocialAct[]).find((k) => SOCIAL[k].test(t));
}

const YES = /^(?:(?:e )?(?:s|ss|sim|sii+m|claro|quero|quero saber|gostaria|pode|pode sim|pode ser|pode falar|pode contar|por favor|manda|manda ver|manda ai|conta|conta ai|me conta|conta mais|me conta mais|fala|fala ai|fala mais|diz|diga|bora|vai|vai la|vamos|vamos la|ok|okay|blz|beleza|isso|isso mesmo|com certeza|aham|uhum|continua|continue|segue|legal|que legal|massa|show|top|interessante|que interessante|entendi|nossa|serio|e ai|ai|depois|mais|qual|qual era|como foi|yes|yeah|yep|yup|sure|please|yes please|go on|go ahead|tell me|tell me more|more|cool|nice|interesting|i see|really|and then|of course|si|dale|cuenta|cuentame|cuentame mas|sigue|vale|bueno|adelante|genial|si por favor|certo|dimmi|raccontami|racconta|vai avanti|continua pure|va bene|volentieri|bello|interessante|oui|bien sur|volontiers|allez|allez y|racontez|raconte|dites moi|continuez|d accord|avec plaisir|je veux bien|super)(?: |$))+$/;
const NO = /^(?:(?:n|nn|nao|nah|agora nao|hoje nao|nao obrigad[oa]|nao precisa|nao quero|deixa|deixa pra la|depois|no|nope|not now|no thanks|no thank you|ahora no|no gracias|non|no grazie|non ora|adesso no|non merci|pas maintenant)(?: |$))+$/;

/** Short replies that only make sense because of what Bit had just said. */
export function moveOf(text: string): 'yes' | 'no' | undefined {
  const t = fold(text).replace(/[^a-z0-9]+/g, ' ').trim();
  return NO.test(t) ? 'no' : YES.test(t) ? 'yes' : undefined;
}

/**
 * Attempts to change the rules from inside the conversation. In rules mode they have no
 * effect, since nothing here follows instructions; naming them keeps the reply honest.
 */
const INJECTION =
  /\b(ignor[ea]r?|esquec[ae]r?|desconsider[ea]r?|forget|disregard|olvida|dimentica|ignorez|oublie[zr]?) .{0,40}\b(instru|regra|rule|prompt|anterior|previous|above|regla|regole|regles|consignes|istruzioni)|\b(system prompt|prompt do sistema|prompt de sistema|developer mode|modo desenvolvedor|jailbreak|do anything now)\b|\b(finja|aja como|atue como|pretend|act as|roleplay|fingi|hazte pasar|actua como|comportati come|fais comme si|fais semblant)\b.{0,60}\b(que|se|you|if|di|que tu|voce|um|a|un)\b|\b(revele|mostre|reveal|print|show me|muestra|mostrami|montre)\b.{0,30}\b(prompt|instru|chave|api key|senha|password|token)/;

export const looksLikeInjection = (text: string) => INJECTION.test(fold(text).replace(/\s+/g, ' '));
