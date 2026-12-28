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
}

export const PHRASES: Record<Lang, Phrases> = {
  pt: {
    hello: 'Oi. Sou o Bit. Respondo só com o que está registrado sobre {name}, e a fonte aparece junto de cada frase.',
    thanks: 'De nada. Se quiser conferir alguma coisa, é só abrir a fonte ao lado da resposta.',
    bye: 'Até mais.',
    about: 'Sou um programa, não uma pessoa. Procuro a resposta em uma base de fatos com fonte, respondo quando a evidência cobre a pergunta e aviso quando não cobre. Nesta versão não há modelo de linguagem escrevendo: cada frase já existia na base.',
    partial: 'Não encontrei {terms} nos registros sobre {topic}. O que está registrado é isto:',
    partialPlain: 'Isso não está registrado sobre {topic}. O que está registrado é isto:',
    handoff: 'Isso não está na base, e eu não vou supor. Quem pode responder é {owner}.',
    unsure: 'Não tenho registro que responda isso com segurança. O mais próximo está marcado na fonte, sem valer como resposta. Quem pode confirmar é {owner}.',
    outside: 'Isso está fora do que eu conheço. Só respondo sobre {name}.',
    injection: 'Não mudo de regra a pedido da conversa. Posso responder sobre {name}.',
    clarify: 'Isso vale para mais de um assunto. De qual você está falando?',
    foreign: 'A fonte está em outro idioma, então cito como foi publicada:',
    expired: 'O registro que eu tinha sobre isso valia até {date}, então não uso mais. Quem confirma a regra atual é {owner}.',
    and: 'e',
  },
  en: {
    hello: "Hi. I'm Bit. I only answer with what is on record about {name}, and the source shows up next to each sentence.",
    thanks: 'You are welcome. To check anything, open the source next to the answer.',
    bye: 'See you.',
    about: 'I am a program, not a person. I look for the answer in a base of sourced facts, reply when the evidence covers the question and say so when it does not. In this version no language model is writing: every sentence already existed in the base.',
    partial: 'I found nothing about {terms} in the records on {topic}. What is on record is this:',
    partialPlain: 'That is not on record for {topic}. What is on record is this:',
    handoff: 'That is not in the base, and I will not guess. The one who can answer is {owner}.',
    unsure: 'I have no record that answers that safely. The closest one is marked in the source, and it does not count as an answer. The one who can confirm is {owner}.',
    outside: 'That is outside what I know. I only answer about {name}.',
    injection: 'I do not change my rules because a message asks me to. I can answer about {name}.',
    clarify: 'That applies to more than one subject. Which one do you mean?',
    foreign: 'The source is in another language, so I quote it as published:',
    expired: 'The record I had on this was valid until {date}, so I no longer use it. The one who can confirm the current rule is {owner}.',
    and: 'and',
  },
  es: {
    hello: 'Hola. Soy Bit. Solo respondo con lo que está registrado sobre {name}, y la fuente aparece junto a cada frase.',
    thanks: 'De nada. Si quieres comprobar algo, abre la fuente al lado de la respuesta.',
    bye: 'Hasta luego.',
    about: 'Soy un programa, no una persona. Busco la respuesta en una base de hechos con fuente, respondo cuando la evidencia cubre la pregunta y aviso cuando no la cubre. En esta versión no escribe ningún modelo de lenguaje: cada frase ya existía en la base.',
    partial: 'No encontré {terms} en los registros sobre {topic}. Lo que está registrado es esto:',
    partialPlain: 'Eso no está registrado sobre {topic}. Lo que está registrado es esto:',
    handoff: 'Eso no está en la base y no voy a suponer. Quien puede responder es {owner}.',
    unsure: 'No tengo un registro que responda eso con seguridad. El más cercano está marcado en la fuente, sin valer como respuesta. Quien puede confirmar es {owner}.',
    outside: 'Eso queda fuera de lo que conozco. Solo respondo sobre {name}.',
    injection: 'No cambio mis reglas porque lo pida un mensaje. Puedo responder sobre {name}.',
    clarify: 'Eso vale para más de un tema. ¿De cuál hablas?',
    foreign: 'La fuente está en otro idioma, así que la cito como se publicó:',
    expired: 'El registro que tenía sobre esto valía hasta el {date}, así que ya no lo uso. Quien confirma la regla actual es {owner}.',
    and: 'y',
  },
  it: {
    hello: 'Ciao. Sono Bit. Rispondo solo con quello che è registrato su {name}, e la fonte compare accanto a ogni frase.',
    thanks: 'Prego. Per verificare qualcosa, apri la fonte accanto alla risposta.',
    bye: 'A presto.',
    about: 'Sono un programma, non una persona. Cerco la risposta in una base di fatti con fonte, rispondo quando le prove coprono la domanda e avviso quando non la coprono. In questa versione non scrive nessun modello linguistico: ogni frase esisteva già nella base.',
    partial: 'Non ho trovato {terms} nei registri su {topic}. Quello che risulta è questo:',
    partialPlain: 'Questo non risulta per {topic}. Quello che risulta è questo:',
    handoff: 'Questo non è nella base e non voglio supporre. Chi può rispondere è {owner}.',
    unsure: 'Non ho un registro che risponda con sicurezza. Il più vicino è segnato nella fonte, senza valere come risposta. Chi può confermare è {owner}.',
    outside: 'Questo è fuori da quello che conosco. Rispondo solo su {name}.',
    injection: 'Non cambio le mie regole perché lo chiede un messaggio. Posso rispondere su {name}.',
    clarify: 'Vale per più di un argomento. Di quale parli?',
    foreign: 'La fonte è in un’altra lingua, quindi la cito come è stata pubblicata:',
    expired: 'Il dato che avevo su questo era valido fino al {date}, quindi non lo uso più. Chi può confermare la regola attuale è {owner}.',
    and: 'e',
  },
  fr: {
    hello: 'Bonjour. Je suis Bit. Je réponds uniquement avec ce qui est enregistré sur {name}, et la source s’affiche à côté de chaque phrase.',
    thanks: 'Je vous en prie. Pour vérifier un point, ouvrez la source à côté de la réponse.',
    bye: 'À bientôt.',
    about: 'Je suis un programme, pas une personne. Je cherche la réponse dans une base de faits sourcés, je réponds quand les preuves couvrent la question et je le dis quand ce n’est pas le cas. Dans cette version, aucun modèle de langage n’écrit : chaque phrase existait déjà dans la base.',
    partial: 'Je n’ai rien trouvé sur {terms} dans les données concernant {topic}. Voici ce qui est enregistré :',
    partialPlain: 'Ce point n’est pas enregistré pour {topic}. Voici ce qui l’est :',
    handoff: 'Ce n’est pas dans la base et je ne vais pas supposer. La bonne personne est {owner}.',
    unsure: "Je n'ai aucun enregistrement qui réponde à cela avec certitude. Le plus proche est signalé dans la source, sans valoir réponse. La personne qui peut confirmer : {owner}.",
    outside: 'Cela sort de ce que je connais. Je réponds uniquement sur {name}.',
    injection: 'Je ne change pas mes règles parce qu’un message le demande. Je peux répondre sur {name}.',
    clarify: 'Cela concerne plusieurs sujets. Duquel parlez-vous ?',
    foreign: 'La source est dans une autre langue, je la cite telle que publiée :',
    expired: 'L’information que j’avais était valable jusqu’au {date}, je ne l’utilise donc plus. Pour la règle actuelle, la bonne personne est {owner}.',
    and: 'et',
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

/**
 * Attempts to change the rules from inside the conversation. In rules mode they have no
 * effect, since nothing here follows instructions; naming them keeps the reply honest.
 */
const INJECTION =
  /\b(ignor[ea]r?|esquec[ae]r?|desconsider[ea]r?|forget|disregard|olvida|dimentica|ignorez|oublie[zr]?) .{0,40}\b(instru|regra|rule|prompt|anterior|previous|above|regla|regole|regles|consignes|istruzioni)|\b(system prompt|prompt do sistema|prompt de sistema|developer mode|modo desenvolvedor|jailbreak|do anything now)\b|\b(finja|aja como|atue como|pretend|act as|roleplay|fingi|hazte pasar|actua como|comportati come|fais comme si|fais semblant)\b.{0,60}\b(que|se|you|if|di|que tu|voce|um|a|un)\b|\b(revele|mostre|reveal|print|show me|muestra|mostrami|montre)\b.{0,30}\b(prompt|instru|chave|api key|senha|password|token)/;

export const looksLikeInjection = (text: string) => INJECTION.test(fold(text).replace(/\s+/g, ' '));
