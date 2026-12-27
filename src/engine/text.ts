import { LANGS, type Lang } from './types';

/** Lowercase, no accents, no punctuation. Everything in the engine compares text in this form. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u00b4`]/g, "'")
    .replace(/\u00df/g, 'ss')
    .replace(/\u0153/g, 'oe')
    .replace(/\u00e6/g, 'ae');
}

export interface Token {
  /** As typed, for display. */
  raw: string;
  /** Folded form. */
  norm: string;
  stem: string;
  start: number;
  end: number;
  number?: number;
}

/** Chat shorthand, written out before anything else looks at the word. */
const SHORT: Partial<Record<Lang, Record<string, string>>> = {
  pt: {
    vc: 'voce', vcs: 'voces', cê: 'voce', ce: 'voce', q: 'que', oq: 'que', pq: 'porque', qdo: 'quando', qnd: 'quando', qto: 'quanto', qnt: 'quanto', ql: 'qual', qual: 'qual', qlqr: 'qualquer',
    tb: 'tambem', tbm: 'tambem', dps: 'depois', hj: 'hoje', msg: 'mensagem', cmg: 'comigo', ctt: 'contato', tel: 'telefone', cel: 'celular', pgto: 'pagamento', exp: 'experiencia', facul: 'faculdade',
    ta: 'esta', to: 'estou', tao: 'estao', kd: 'cade', mto: 'muito', mt: 'muito', n: 'nao', nn: 'nao', p: 'para', td: 'tudo', add: 'adicionar', fds: 'fim',
  },
  en: { u: 'you', ur: 'your', pls: 'please', msg: 'message', acct: 'account', govt: 'government', info: 'information', asap: 'now' },
  es: { q: 'que', xq: 'porque', pq: 'porque', tmb: 'tambien', tel: 'telefono' },
  it: { nn: 'non', cmq: 'comunque', xke: 'perche', tel: 'telefono' },
  fr: { c: 'ce', pk: 'pourquoi', bcp: 'beaucoup', tel: 'telephone', rdv: 'rendez-vous' },
};

/** Number and gender only: "tabelas" and "tabela" are the same name, "franca" and "frances" are not. */
export function singular(word: string, lang: Lang): string {
  if (word.length < 4) return word;
  if (lang === 'pt') return word.replace(/oes$/, 'ao').replace(/ais$/, 'al').replace(/([rz])es$/, '$1').replace(/ns$/, 'm').replace(/s$/, '');
  if (lang === 'es') return word.replace(/iones$/, 'ion').replace(/([rlndz])es$/, '$1').replace(/s$/, '');
  if (lang === 'it') return word.replace(/[aeio]$/, '');
  return word.replace(/ies$/, 'y').replace(/([sxz]|ch|sh)es$/, '$1').replace(/s$/, '');
}

const GLUE = /\b(e|t|x|wi)[-\u2011](?=[\p{L}])/giu;

/**
 * Splits text into words, keeping positions so that the interface can point at them.
 * Elisions (l'agence, dell'anno) are split; "e-mail" is kept as one word.
 */
export function tokenize(input: string, lang: Lang): Token[] {
  const text = input.normalize('NFC');
  const joined = text.replace(GLUE, (m, a: string) => a + '\u2060'.repeat(m.length - a.length));
  const out: Token[] = [];
  for (const m of joined.matchAll(/[\p{L}\p{N}\u2060]+(?:[.,][\p{N}]+)*(?:%|\u00ba|\u00aa)?/gu)) {
    const start = m.index;
    const end = start + m[0].length;
    const raw = text.slice(start, end);
    const typed = fold(m[0].replace(/\u2060/g, ''));
    const norm = SHORT[lang]?.[typed] ?? typed;
    if (!norm) continue;
    const number = parseNumber(norm, lang);
    out.push({ raw, norm, stem: number === undefined ? stem(norm, lang) : norm, start, end, ...(number === undefined ? {} : { number }) });
  }
  return out;
}

/** Reads "1.024", "206,2" and "60%" the way each language writes them. */
export function parseNumber(token: string, lang: Lang): number | undefined {
  const t = token.replace(/[%\u00ba\u00aa]$/, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(t)) return undefined;
  if (/^\d+$/.test(t)) return Number(t);
  const dot = lang === 'en';
  const group = dot ? ',' : '.';
  const decimal = dot ? '.' : ',';
  const grouped = new RegExp(`^\\d{1,3}(?:\\${group}\\d{3})+(?:\\${decimal}\\d+)?$`);
  if (grouped.test(t)) return Number(t.split(group).join('').replace(decimal, '.'));
  const parts = t.split(/[.,]/);
  if (parts.length === 2) return Number(parts.join('.'));
  return undefined;
}

const SUFFIXES: Record<Lang, string[]> = {
  pt: [
    'izacoes', 'izacao', 'amentos', 'imentos', 'amento', 'imento', 'adoras', 'adores', 'adora', 'ador',
    'issimo', 'issima', 'mente', 'idades', 'idade', 'acoes', 'icoes', 'acao', 'icao', 'ariam', 'eriam', 'iriam',
    'assem', 'essem', 'issem', 'aram', 'eram', 'iram', 'avam', 'ando', 'endo', 'indo', 'aria', 'eria', 'iria',
    'asse', 'esse', 'isse', 'arei', 'erei', 'irei', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida',
    'oes', 'aes', 'ais', 'eis', 'ava', 'iam', 'amos', 'emos', 'imos', 'ou', 'ei', 'eu', 'iu', 'ar', 'er', 'ir',
    'am', 'em', 'ao', 'ns', 'ia', 'os', 'as', 'es', 'a', 'e', 'o', 's',
  ],
  es: [
    'izaciones', 'izacion', 'amientos', 'imientos', 'amiento', 'imiento', 'adoras', 'adores', 'adora', 'ador',
    'isimo', 'isima', 'mente', 'idades', 'idad', 'aciones', 'iciones', 'acion', 'icion', 'arian', 'erian', 'irian',
    'aron', 'ieron', 'aban', 'ando', 'iendo', 'aria', 'eria', 'iria', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada',
    'ido', 'ida', 'iones', 'ion', 'aba', 'ian', 'amos', 'emos', 'imos', 'ar', 'er', 'ir', 'an', 'en', 'io', 'ia',
    'os', 'as', 'es', 'a', 'e', 'o', 's',
  ],
  it: [
    'izzazioni', 'izzazione', 'amenti', 'imenti', 'amento', 'imento', 'atrici', 'atrice', 'atori', 'atore',
    'issimo', 'issima', 'mente', 'azioni', 'izioni', 'azione', 'izione', 'arono', 'erono', 'irono', 'avano', 'evano',
    'ando', 'endo', 'ati', 'ate', 'ato', 'ata', 'iti', 'ite', 'ito', 'ita', 'uto', 'uta', 'uti', 'ute', 'are', 'ere',
    'ire', 'ano', 'ono', 'ita', 'zioni', 'zione', 'ia', 'ie', 'io', 'a', 'e', 'i', 'o',
  ],
  fr: [
    'isations', 'isation', 'issements', 'issement', 'ements', 'ement', 'atrices', 'atrice', 'ateurs', 'ateur',
    'ations', 'itions', 'ation', 'ition', 'aient', 'erent', 'antes', 'ants', 'ante', 'ant', 'ites', 'ite', 'ait',
    'ees', 'ee', 'er', 'ez', 'es', 'e', 's', 'x',
  ],
  en: ['izations', 'ization', 'ations', 'ation', 'ments', 'ment', 'ingly', 'edly', 'ness', 'ings', 'ing', 'ies', 'ied', 'ers', 'ed', 'ly', 'es', 'er', 'e', 's', 'y'],
};

/**
 * Light suffix stripping. It only needs to put "trabalhou", "trabalho" and "trabalhar"
 * together; meaning is handled by the vectors.
 */
export function stem(word: string, lang: Lang): string {
  if (word.length < 4 || /\d/.test(word)) return word;
  for (const s of SUFFIXES[lang]) {
    // Three letters are enough before a verb ending ("pag-ar"), not before a long one ("cas-ado", "case").
    if (word.length - s.length >= (s.length > 2 ? 4 : 3) && word.endsWith(s)) return word.slice(0, -s.length);
  }
  return word;
}

const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

/** Words that carry no topic: articles, prepositions, pronouns, auxiliaries and question words. */
export const STOP: Record<Lang, Set<string>> = {
  pt: words(`a o as os um uma uns umas de do da dos das em no na nos nas ao aos pra pro pras pros para por pelo pela pelos pelas com sem sob sobre entre ate
    e ou mas nem que se como quando onde quem qual quais quanto quanta quantos quantas porque porques pq oque cade
    eu tu ele ela eles elas nos voce voces vc vcs me te lhe meu minha meus minhas seu sua seus suas dele dela deles delas nele nela esse essa esses essas este esta estes estas isso isto aquele aquela aquilo
    ser sou e es era eram foi foram fui sera seria sao somos estar estou esta estao estava estavam esteve ter tem tenho tinha teve tido ha havia houve haver vai vou vao ir ia fazer faz faco fez feito fazem pode posso podem poder consigo consegue
    ja ainda so tambem tb muito muita mais menos bem mal agora aqui ali la hoje sim nao ai entao assim la algum alguma alguns algumas algo nada tudo todo toda todos todas outro outra outros outras mesmo mesma
    me mim favor gostaria queria quero saber dizer diga fala falar conta contar explica explicar mostra`),
  en: words(`a an the of in on at by to for from with without about into over under between until
    and or but nor that if as when where who whom whose which what how why
    i you he she it we they me him her us them my your his its our their this that these those
    be am is are was were been being have has had having do does did done doing can could will would shall should may might must
    already still only also too very much many more less well now here there today yes no not so some any something nothing everything all other others same
    please want know tell say show explain get got let there s t re ve ll d m`),
  es: words(`el la los las lo un una unos unas de del en al a por para con sin sobre entre hasta desde
    y e o u pero ni que si como cuando donde quien quienes cual cuales cuanto cuanta cuantos cuantas porque
    yo tu el ella ellos ellas nosotros usted ustedes me te le les mi mis su sus se nos este esta estos estas ese esa esos esas eso esto aquel aquella
    ser soy es era eran fue fueron sera seria son somos estar estoy esta estan estaba tener tiene tengo tenia tuvo hay habia haber ha he han va voy van ir hacer hace hago hizo hecho puede puedo pueden poder
    ya aun solo tambien muy mucho mucha mas menos bien mal ahora aqui alli hoy no asi algun alguna algunos algunas algo nada todo toda todos todas otro otra otros otras mismo misma
    favor quisiera quiero saber decir dime cuenta contar explica explicame muestra`),
  it: words(`il lo la i gli le l un uno una di del dello della dei degli delle in nel nello nella nei negli nelle a al allo alla ai agli alle da dal dallo dalla dai dagli dalle su sul sullo sulla sui per con senza sopra tra fra fino
    e ed o ma ne che se come quando dove chi quale quali quanto quanta quanti quante perche cosa cos
    io tu lui lei noi voi loro mi ti gli si ci vi mio mia miei mie tuo tua suo sua suoi sue questo questa questi queste quello quella quelli quelle cio
    essere sono sei e era erano stato stata sara sarebbe siamo avere ha ho hai hanno aveva avuto c va vado vanno andare fare fa faccio fatto fanno puo posso possono potere
    gia ancora solo anche molto molta piu meno bene male ora adesso qui li oggi si no non cosi qualche alcuni alcune qualcosa niente tutto tutta tutti tutte altro altra altri altre stesso stessa
    favore vorrei voglio sapere dire dimmi racconta raccontami spiega spiegami mostra`),
  fr: words(`le la les l un une des de du d en au aux a par pour avec sans sur sous entre jusqu depuis dans chez
    et ou mais ni que qu si comme quand ou qui quoi quel quelle quels quelles combien pourquoi comment est-ce
    je j tu il elle on nous vous ils elles me m te t se s lui leur mon ma mes ton ta tes son sa ses notre votre vos leurs ce c cet cette ces cela ca
    etre suis es est sont etait etaient ete sera serait sommes avoir a ai as ont avait eu y va vais vont aller faire fait fais font peut peux puis peuvent pouvoir
    deja encore seulement aussi tres beaucoup plus moins bien mal maintenant ici la aujourd hui oui non ne pas ainsi quelque quelques rien tout toute tous toutes autre autres meme
    svp veux voudrais savoir dire dis raconte explique expliquer montre`),
};

/** Function words that, on their own, give a language away. */
const TELLS: Record<Lang, Set<string>> = {
  pt: words('nao voce ele dele dela qual quais uma com foi fez faz quanto quanta onde mais tem sao meu minha posso quero preciso pra pro voces isso esse esta estao seu sua ha tudo tambem muito ja vc vcs cade pq oi ola obrigado obrigada trabalhou trabalha'),
  en: words('the what which how where when who why did does is was has he his my can i to of with for are do you it they about have had would and from tell hi hello thanks'),
  es: words('el los las cual cuales cuanto cuanta donde cuando hizo hace tiene puedo quiero necesito mi con una su es del muy y pero ese eso hola gracias trabajo trabaja hay usted estan'),
  it: words('il gli quale quali quanto dove quando ha che di della sono posso mio suo voglio come cosa chi perche nel ciao grazie lavorato lavora ho devo si non delle dei'),
  fr: words('le les quel quelle quels quelles combien quand comment est il elle avec pour une je puis mon son sa des du ou qui a t et au bonjour merci travaille veux dois ce cette'),
};

/** Guesses the language of a question. Short questions fall back to the interface language. */
export function detectLang(text: string, fallback: Lang): { lang: Lang; confident: boolean } {
  const raw = text.toLowerCase();
  const toks = fold(text).match(/[a-z]+/g) ?? [];
  const score: Record<Lang, number> = { pt: 0, en: 0, es: 0, it: 0, fr: 0 };
  for (const t of toks) {
    const hit = LANGS.filter((l) => TELLS[l].has(t));
    const soft = hit.length ? hit : LANGS.filter((l) => STOP[l].has(t));
    for (const l of soft) score[l] += (hit.length ? 1.5 : 0.5) / soft.length;
  }
  if (/[ãõ]|ção|ções|nh[aeo]|lh[aeo]/.test(raw)) score.pt += 1.5;
  if (/[¿¡ñ]|ción\b/.test(raw)) score.es += 2;
  if (/\b(qu'|d'|l'|j'|c'|n')|[œç]\b|[èêû]/.test(raw)) score.fr += 1;
  if (/zione\b|zioni\b|\b(dell|nell|all|un)'|[àèìòù]\b/.test(raw)) score.it += 1.2;
  if (/\b(th|wh)[a-z]+|ing\b|tion\b/.test(raw)) score.en += 0.6;
  score[fallback] += 0.4;
  const order = [...LANGS].sort((a, b) => score[b] - score[a]);
  const [first, second] = order as [Lang, Lang];
  const confident = score[first] >= 1.2 && score[first] - score[second] >= 0.7;
  return { lang: confident ? first : fallback, confident };
}

/** Edit distance with transpositions, cut short as soon as it passes `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (prev2[j - 2] ?? 0) + 1);
      row[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length] ?? max + 1;
}

/** How many typing mistakes a word of this length may have and still count as the same word. */
export const typoBudget = (length: number) => (length >= 9 ? 2 : length >= 5 ? 1 : 0);
