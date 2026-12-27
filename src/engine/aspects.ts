import { fold, stem, type Token } from './text';
import type { Aspect, Lang } from './types';

/**
 * Words that say which side of a subject the person wants: the result, the date,
 * the tool. A phrase counts more than a single word; a final "=" asks for that exact form.
 */
const CUES: Record<Lang, Partial<Record<Aspect, string>>> = {
  pt: {
    resumo: 'o que e|quem e|quem seria|sobre|resumo|resume|apresente|apresenta|me fala|fale|fala sobre|como foi|como funciona|visao geral|explica|detalhe',
    contexto: 'contexto|problema|desafio|situacao|cenario|motivo|motivou|por que|porque|causa|dor|origem|surgiu|nasceu',
    papel: 'papel|funcao|cargo|responsabilidade|responsavel|participacao|participou|atribuicao|autoria|o que ele fez|que ele fez|contribuicao|posicao|atuacao|escopo',
    acao: 'solucao|estrategia|abordagem|resolveu|como ele|plano|passos|iniciativa|acao|acoes|metodo|metodologia|fez para|caminho|decidiu|construiu',
    resultado: 'resultado|numero|impacto|metrica|kpi|indicador|cresceu|crescimento|aumentou|aumento|caiu|queda|reduziu|melhorou|desempenho|performance|efeito|ganho|porcentagem|percentual|conquistou|alcancou|deu certo|funcionou|entregou|retorno|quanto cresceu',
    ferramenta: 'ferramenta|tecnologia|stack|linguagem|software|programa|usou|usa|utiliza|utilizou|feito com|construido com|api|framework|sistema|domina',
    periodo: 'quando|data|periodo|duracao|durou|desde|ano|mes|inicio|comecou|terminou|quanto tempo|faz tempo|epoca|em que ano',
    limite: 'limite|limitacao|nao funcionou|erro|falha|fraqueza|risco|desvantagem|deu errado|dificuldade|ressalva|ponto fraco|pontos fracos|critica|defeito|falta|problema dele|honesto|real ou simulado|simulado|e real|de verdade',
    contato: 'contato|email|telefone|whatsapp|linkedin|falar com|ligar|conversar|entrevista|agendar|chamar|mensagem|escrever para',
    prazo: 'prazo|dias|demora|quanto tempo|ate quando|quando|horas|cai|chega|chegar|vence|dia que|tempo leva',
    valor: 'preco|valor|custo|custa|taxa|tarifa|cobra|cobram|quanto custa|quanto e|quanto pago|gratis|de graca|desconto|comissao|multa|juros|minimo|maximo|percentual|quanto=',
    caminho: 'como|onde|cade|passo a passo|alterar|altero|trocar|troco|mudar|mudo|solicitar|solicito|pedir|peco|acessar|configurar|cadastrar|botao|menu|aplicativo|consigo|faco para|faz para',
    excecao: 'excecao|exceto|e se|mesmo que|caso|menos quando|nao vale|quando nao',
    regra: 'regra|politica|pode|posso|permitido|preciso|obrigatorio|condicao|requisito|direito|vale|aceita|aceitam|tem que',
  },
  en: {
    resumo: 'what is|who is|about|overview|summary|summarize|tell me about|introduce|how did it go|how does it work|describe',
    contexto: 'context|problem|challenge|situation|background|reason|why|cause|pain|origin|came about',
    papel: 'role|function|position|responsibility|responsible|part|contribution|what did he do|scope|ownership|job title',
    acao: 'solution|strategy|approach|solve|solved|how did he|plan|steps|action|method|methodology|built',
    resultado: 'result|number|impact|metric|kpi|indicator|grew|growth|increase|increased|drop|dropped|decrease|improved|performance|outcome|gain|percentage|achieved|worked|delivered|return',
    ferramenta: 'tool|technology|stack|language|software|used|uses|built with|made with|api|framework|system|proficient',
    periodo: 'when|date|period|duration|last|since|year|month|started|ended|how long|time frame',
    limite: 'limit|limitation|did not work|didnt work|mistake|failure|weakness|risk|downside|went wrong|difficulty|caveat|weak point|flaw|missing|real or simulated|simulated|is it real',
    contato: 'contact|email|phone|whatsapp|linkedin|talk to|call|reach|interview|schedule|message|write to|get in touch',
    prazo: 'deadline|days|how long|until when|when|hours|arrive|due|take',
    valor: 'price|cost|fee|rate|charge|how much|free|discount|commission|fine|interest|minimum|maximum|percentage',
    caminho: 'how|where|step by step|change|switch|request|ask for|access|set up|register|button|menu|app|can i',
    excecao: 'exception|except|what if|even if|unless|not valid|does not apply',
    regra: 'rule|policy|can|allowed|need|mandatory|condition|requirement|right|valid|accept|must',
  },
  es: {
    resumo: 'que es|quien es|sobre|resumen|resume|presenta|hablame|cuentame|como fue|como funciona|vision general|describe',
    contexto: 'contexto|problema|desafio|reto|situacion|escenario|motivo|por que|causa|origen|surgio|nacio',
    papel: 'papel|funcion|cargo|responsabilidad|responsable|participacion|participo|autoria|que hizo|contribucion|puesto|alcance',
    acao: 'solucion|estrategia|enfoque|resolvio|como lo|plan|pasos|iniciativa|accion|metodo|metodologia|construyo',
    resultado: 'resultado|numero|cifra|impacto|metrica|kpi|indicador|crecio|crecimiento|aumento|cayo|caida|redujo|mejoro|desempeno|rendimiento|efecto|logro|porcentaje|consiguio|alcanzo|funciono|retorno',
    ferramenta: 'herramienta|tecnologia|stack|lenguaje|software|programa|uso|usa|utiliza|utilizo|hecho con|construido con|api|framework|sistema|domina',
    periodo: 'cuando|fecha|periodo|duracion|duro|desde|ano|mes|inicio|empezo|termino|cuanto tiempo|epoca',
    limite: 'limite|limitacion|no funciono|error|fallo|debilidad|riesgo|desventaja|salio mal|dificultad|punto debil|critica|defecto|falta|simulado|es real|de verdad',
    contato: 'contacto|correo|email|telefono|whatsapp|linkedin|hablar con|llamar|conversar|entrevista|agendar|mensaje|escribir',
    prazo: 'plazo|dias|tarda|cuanto tiempo|hasta cuando|cuando|horas|llega|vence',
    valor: 'precio|valor|costo|coste|cuesta|tasa|tarifa|cobra|cuanto|gratis|descuento|comision|multa|interes|minimo|maximo|porcentaje',
    caminho: 'como|donde|paso a paso|cambiar|cambio|solicitar|pedir|acceder|configurar|registrar|boton|menu|aplicacion|puedo',
    excecao: 'excepcion|excepto|y si|aunque|salvo|no vale',
    regra: 'regla|politica|puede|puedo|permitido|necesito|obligatorio|condicion|requisito|derecho|vale|acepta',
  },
  it: {
    resumo: 'cos e|cosa e|chi e|riguardo|riassunto|riassumi|presenta|parlami|raccontami|com e andato|come funziona|panoramica|descrivi',
    contexto: 'contesto|problema|sfida|situazione|scenario|motivo|perche|causa|origine|nato|nata',
    papel: 'ruolo|funzione|posizione|responsabilita|responsabile|partecipazione|cosa ha fatto|contributo|perimetro|mansione',
    acao: 'soluzione|strategia|approccio|risolto|come ha|piano|passi|iniziativa|azione|metodo|metodologia|costruito',
    resultado: 'risultato|numero|cifra|impatto|metrica|kpi|indicatore|cresciuto|crescita|aumento|aumentato|calo|sceso|ridotto|migliorato|prestazione|performance|effetto|percentuale|ottenuto|raggiunto|funzionato|ritorno',
    ferramenta: 'strumento|tecnologia|stack|linguaggio|software|programma|usato|usa|utilizza|utilizzato|fatto con|costruito con|api|framework|sistema',
    periodo: 'quando|data|periodo|durata|durato|dal|anno|mese|inizio|iniziato|finito|quanto tempo|epoca',
    limite: 'limite|limitazione|non ha funzionato|errore|fallimento|debolezza|rischio|svantaggio|andato male|difficolta|punto debole|critica|difetto|manca|simulato|simulati|e reale|davvero',
    contato: 'contatto|contattare|contattarlo|email|telefono|whatsapp|linkedin|parlare con|chiamare|colloquio|messaggio|scrivere',
    prazo: 'scadenza|giorni|quanto tempo|fino a quando|quando|ore|arriva|scade',
    valor: 'prezzo|valore|costo|costa|tassa|tariffa|quanto|gratis|sconto|commissione|multa|interessi|minimo|massimo|percentuale',
    caminho: 'come|dove|passo passo|cambiare|cambio|richiedere|chiedere|accedere|configurare|registrare|pulsante|menu|app|posso',
    excecao: 'eccezione|tranne|e se|anche se|salvo|non vale',
    regra: 'regola|politica|puo|posso|permesso|devo|obbligatorio|condizione|requisito|diritto|vale|accetta',
  },
  fr: {
    resumo: 'qu est ce que|c est quoi|qui est|a propos|resume|presente|parle moi|raconte|comment s est|comment ca marche|apercu|decris',
    contexto: 'contexte|probleme|defi|situation|scenario|raison|pourquoi|cause|origine|ne de|nee',
    papel: 'role|fonction|poste|responsabilite|responsable|participation|qu a t il fait|contribution|perimetre',
    acao: 'solution|strategie|approche|resolu|comment a|plan|etapes|initiative|action|methode|methodologie|construit',
    resultado: 'resultat|chiffre|nombre|impact|metrique|kpi|indicateur|croissance|augmente|augmentation|baisse|chute|reduit|ameliore|performance|effet|pourcentage|obtenu|atteint|marche|retour',
    ferramenta: 'outil|technologie|stack|langage|logiciel|programme|utilise|utilisait|fait avec|construit avec|api|framework|systeme|maitrise',
    periodo: 'quand|date|periode|duree|dure|depuis|annee|mois|debut|commence|termine|combien de temps|epoque',
    limite: 'limite|limitation|pas marche|pas fonctionne|erreur|echec|faiblesse|risque|inconvenient|mal passe|difficulte|point faible|critique|defaut|manque|simule|simulees|est reel|vraiment',
    contato: 'contact|contacter|email|mail|telephone|whatsapp|linkedin|parler a|appeler|joindre|entretien|message|ecrire',
    prazo: 'delai|jours|combien de temps|jusqu a quand|quand|heures|arrive|echeance',
    valor: 'prix|valeur|cout|coute|frais|tarif|combien|gratuit|remise|reduction|commission|amende|interets|minimum|maximum|pourcentage',
    caminho: 'comment|ou|etape par etape|changer|modifier|demander|acceder|configurer|enregistrer|bouton|menu|application|puis je',
    excecao: 'exception|sauf|et si|meme si|ne s applique pas',
    regra: 'regle|politique|peut|puis je|permis|dois|obligatoire|condition|exigence|droit|valable|accepte',
  },
};

interface Cue {
  aspect: Aspect;
  words: string[];
}

const compiled = new Map<Lang, Cue[]>();

function cues(lang: Lang): Cue[] {
  let list = compiled.get(lang);
  if (!list) {
    list = Object.entries(CUES[lang]).flatMap(([aspect, phrases]) =>
      phrases.split('|').map((p) => ({ aspect: aspect as Aspect, words: fold(p).split(' ').map((w) => (w.endsWith('=') ? w : stem(w, lang))) })),
    );
    compiled.set(lang, list);
  }
  return list;
}

/**
 * Scores each aspect the question asks about, from 0 to 1, considering only the
 * aspects that exist in the base. Also returns the positions of the words used.
 */
export function readAspects(tokens: Token[], lang: Lang, available: ReadonlySet<Aspect>): { scores: Map<Aspect, number>; used: Map<number, Aspect> } {
  const scores = new Map<Aspect, number>();
  const used = new Map<number, Aspect>();
  const stems = tokens.map((t) => t.stem);
  for (const cue of cues(lang)) {
    if (!available.has(cue.aspect)) continue;
    const n = cue.words.length;
    for (let i = 0; i + n <= stems.length; i++) {
      if (!cue.words.every((w, k) => (w.endsWith('=') ? tokens[i + k]!.norm === w.slice(0, -1) : stems[i + k] === w))) continue;
      const value = n > 1 ? 1 : 0.7;
      scores.set(cue.aspect, Math.max(scores.get(cue.aspect) ?? 0, value));
      for (let k = 0; k < n; k++) used.set(i + k, cue.aspect);
      break;
    }
  }
  return { scores, used };
}

export type WhClass = 'time' | 'amount' | 'place' | 'person' | 'manner' | 'reason' | 'thing' | 'none';

const WH: Record<Lang, [RegExp, WhClass][]> = {
  pt: [[/\b(por ?que|pq)\b/, 'reason'], [/\bquando\b|\bquanto tempo\b|\bque (dia|ano|mes|horas)\b/, 'time'], [/\bquant[oa]s?\b/, 'amount'], [/\bonde\b|\bcade\b/, 'place'], [/\bquem\b/, 'person'], [/\bcomo\b/, 'manner'], [/\bqua(l|is)\b|\bo que\b|\boq\b/, 'thing']],
  en: [[/\bwhy\b/, 'reason'], [/\bwhen\b|\bhow long\b/, 'time'], [/\bhow (much|many)\b/, 'amount'], [/\bwhere\b/, 'place'], [/\bwho(m|se)?\b/, 'person'], [/\bhow\b/, 'manner'], [/\bwh(at|ich)\b/, 'thing']],
  es: [[/\bpor que\b/, 'reason'], [/\bcuando\b|\bcuanto tiempo\b/, 'time'], [/\bcuant[oa]s?\b/, 'amount'], [/\bdonde\b/, 'place'], [/\bquien(es)?\b/, 'person'], [/\bcomo\b/, 'manner'], [/\bcual(es)?\b|\bque\b/, 'thing']],
  it: [[/\bperche\b/, 'reason'], [/\bquando\b|\bquanto tempo\b/, 'time'], [/\bquant[oaie]\b/, 'amount'], [/\bdove\b/, 'place'], [/\bchi\b/, 'person'], [/\bcome\b/, 'manner'], [/\bqual[ei]?\b|\bcosa\b|\bcos\b/, 'thing']],
  fr: [[/\bpourquoi\b/, 'reason'], [/\bquand\b|\bcombien de temps\b/, 'time'], [/\bcombien\b/, 'amount'], [/\bou\b/, 'place'], [/\bqui\b/, 'person'], [/\bcomment\b/, 'manner'], [/\bquel(le)?s?\b|\bquoi\b|\bqu\b/, 'thing']],
};

/** Which kind of answer the question expects: a date, an amount, a person. */
export function whClass(text: string, lang: Lang): WhClass {
  const t = fold(text);
  for (const [re, c] of WH[lang]) if (re.test(t)) return c;
  return 'none';
}
