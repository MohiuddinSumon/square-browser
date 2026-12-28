/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Guesses from a page's address, title and words whether it is an adult page. Used by "Block
 * Adult Sites" for the sites no list knows. It is only a guess, so the app asks instead of
 * blocking (components/AdultWarning.js), except when the site itself says it is adult.
 *
 * Pure and dependency-free: checked by `npm run check:adult`. Everything runs on the phone.
 *
 * Words are matched whole; a trailing * matches any ending. Keep words out of STRONG if
 * ordinary pages use them, and re-run the check after every change.
 */

// Hardly ever used outside adult pages (or pages about adult pages, see CONTEXT).
const STRONG = [
  // English and words adult sites use everywhere
  'porn', 'porno*', 'pornhub', 'pornstar*', 'xxx', 'xnxx', 'xvideos', 'xhamster', 'redtube', 'youporn', 'hentai', 'milf*',
  'blowjob*', 'handjob*', 'footjob*', 'creampie*', 'gangbang*', 'cumshot*', 'cumming', 'deepthroat*', 'bukkake', 'camgirl*',
  'upskirt*', 'threesome*', 'cunnilingus', 'fingering', 'masturbating', 'dildo*', 'butt plug*', 'pussy', 'pussies', 'cunt*', 'cocks',
  'big cock', 'hard cock', 'big tits', 'big boobs', 'huge tits', 'fucked', 'fucks', 'sex video*', 'sex tube', 'sex cam*',
  'sex chat', 'sex stor*', 'sex movie*', 'sex film*', 'sex clip*', 'live sex', 'anal sex', 'free sex', 'hot sex', 'teen sex', 'nude pics', 'nude photos',
  'nude girls', 'naked girls', 'nude cam*', 'horny', 'slut*', 'whore*', 'squirting', 'shemale*', 'escorts', 'escort service*', 'call girl*',
  'erotic massage*', 'erotic stor*', 'jav uncensored', 'onlyfans leak*',
  // South Asian adult sites
  'chudai', 'chudi', 'choda', 'chodar', 'choti golpo', 'bangla choti', 'desi sex', 'bhabhi sex', 'antarvasna',
  'পর্ন', 'পর্নো*', 'চটি গল্প', 'বাংলা চটি', 'সেক্স ভিডিও', 'চোদা*', 'চুদা*', 'চুদে', 'চোদন', 'ভোদা*', 'গুদ', 'গুদে', 'যৌন গল্প',
  // Russian
  'порно*', 'секс видео', 'минет*', 'трахает*', 'трахнул*', 'трахают*', 'ебля', 'ебет', 'шлюх*', 'проститутк*', 'индивидуалки',
  'голые девушки', 'голые', 'инцест', 'хентай', 'оргии', 'сиськи', 'кончает', 'анал', 'интим услуги', 'эскорт услуги', 'секс рассказ*',
  // Polish
  'porno', 'pornos', 'sex filmy', 'seks filmy', 'filmy erotyczne', 'darmowe porno', 'cipka', 'cipki', 'cipkę', 'ruchanie', 'ruchan*', 'cycki',
  'nagie', 'dziwki', 'lodzik', 'sex oferty', 'sex anonse', 'anonse erotyczne', 'sekskamerki', 'opowiadania erotyczne',
  // German
  'pornofilm*', 'sexfilm*', 'sexvideo*', 'fick', 'ficken', 'gefickt', 'fickt', 'muschi*', 'titten', 'votze', 'fotze*', 'wichsen', 'nutte*', 'hure*',
  'sexkontakt*', 'sextreff*', 'sexcam*', 'sexchat*', 'erotikkontakt*', 'erotische geschichten', 'huren',
];

// Point the same way, but ordinary pages use them too.
const MILD = [
  'sex', 'sexy', 'sexual', 'nude', 'nudes', 'naked', 'erotic*', 'tits', 'boobs', 'cock', 'cum', 'anal', 'lesbian*', 'fetish*', 'bdsm', 'kinky',
  'busty', 'orgasm*', 'masturbat*', 'swinger*', 'escort', 'webcam girls', 'uncensored', 'amateur', 'teen', 'hot girls', 'fuck', 'fucking', 'penis', 'dick',
  'vibrator*', 'sex toy*', 'stripper*', 'adult video*', 'adult content', '18+', 'hardcore', 'softcore',
  'সেক্স', 'সেক্সি', 'যৌন', 'উলঙ্গ', 'নগ্ন',
  'секс*', 'эротик*', 'эротич*', 'интим*', 'голая', 'голых', 'обнаженн*', 'лесбиянк*', 'оргазм*', 'член', 'попк*', 'эскорт',
  'seks', 'seksu*', 'erotyk*', 'erotycz*', 'naga', 'nago', 'orgazm*', 'lesbijki', 'gejowskie', 'sekskamer*',
  'erotik*', 'nackt*', 'geil*', 'lesben', 'orgasmus', 'sexspielzeug', 'brüste', 'fetisch',
];

// The site's own notices.
const AGE_GATE = [
  '18 u s c 2257', '2257', 'sexually explicit', 'adults only', 'adult only', 'over 18 years', 'at least 18 years', '18 years of age or older',
  'must be 18', 'i am 18', 'i am over 18', 'мне исполнилось 18', 'только для взрослых', 'tylko dla dorosłych', 'mam ukończone 18',
  'treści erotyczne', 'nur für erwachsene', 'über 18 jahre', 'volljährig', 'প্রাপ্তবয়স্কদের',
];

// Pages that talk about these things: health, recovery, education, news, law.
const CONTEXT = [
  'addict*', 'recovery', 'quit porn', 'nofap', 'rehab', 'therap*', 'counsel*', 'accountability', 'sex education', 'sexual health', 'sexually transmitted',
  'std', 'sti', 'hiv', 'aids', 'contracept*', 'birth control', 'pregnan*', 'infection*', 'symptom*', 'disease*', 'treatment*', 'doctor*', 'patient*',
  'clinic*', 'medical', 'medicine', 'cancer', 'research*', 'study', 'studies', 'university', 'professor', 'education', 'police', 'arrested', 'court',
  'trafficking', 'assault*', 'abuse*', 'victim*', 'lawyer*', 'legislation', 'legal', 'law', 'laws', 'minister', 'government', 'journalist*', 'reporter*',
  'according to', 'filtering', 'parental control*', 'religio*', 'church', 'bible', 'islam*', 'feminis*', 'consent', 'gender', 'museum', 'documentary',
  'novel', 'review', 'film festival', 'actress', 'album', 'lyrics', 'malware', 'spam',
  'зависимост*', 'лечени*', 'врач*', 'болезн*', 'симптом*', 'здоровь*', 'беременн*', 'инфекц*', 'исследовани*', 'полици*', 'суд', 'закон*', 'новости',
  'uzależni*', 'leczeni*', 'lekarz*', 'chorob*', 'objaw*', 'zdrowi*', 'ciąż*', 'badani*', 'policj*', 'sąd*', 'ustaw*',
  'sucht', 'süchtig', 'behandlung*', 'arzt', 'ärzt*', 'krankheit*', 'symptome', 'gesundheit*', 'schwanger*', 'studie*', 'polizei', 'gericht*', 'gesetz*',
  'আসক্তি', 'চিকিৎসা', 'চিকিৎসক', 'ডাক্তার', 'রোগ', 'স্বাস্থ্য', 'পুলিশ', 'আইন', 'গর্ভ*', 'গবেষণা', 'ইসলাম*',
];

// Parts of an address that say it by themselves. Joined words, so they are matched anywhere
// inside the host ("freepornvids") - keep them free of ordinary words ("sussex", "analysis").
const HOST_PARTS = [
  'porn', 'xxx', 'xvideo', 'hentai', 'sexcam', 'sexvid', 'sextube', 'sexfilm', 'sexchat', 'livesex', 'freesex', 'camgirl', 'fuck', 'blowjob', 'nudes',
  'pussy', 'milf', 'bdsm', 'escortgirl', 'escorts', 'choti', 'chudai', 'erotyka', 'erotik', 'seks', 'sexkontakt', 'bigtits', 'boobs', 'creampie', 'sexstor',
];

// Search results mix everything; SafeSearch is the tool for those, and links are checked on opening.
const SKIP_HOSTS = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.brave\.com|yahoo\.com|yandex\.[a-z.]+|ecosia\.org|startpage\.com)$/;

export const ADULT_SCORE = 9;

// Letters and digits of the supported languages; Hermes has no reliable \p{L}.
const NOT_WORD = /[^a-z0-9+\u00c0-\u024f\u0400-\u04ff\u0980-\u09ff]+/g;
const normalize = (text) => ' ' + String(text || '').toLowerCase().replace(NOT_WORD, ' ').trim() + ' ';

const prepare = (list) => [...new Set(list)].map((w) => (w.endsWith('*') ? ' ' + w.slice(0, -1) : ' ' + w + ' '));
const strong = prepare(STRONG);
const mild = prepare(MILD);
const ageGate = prepare(AGE_GATE);
const context = prepare(CONTEXT);

/** { kinds, total }: how many of the words occur, and how often altogether. */
const count = (text, words) => {
  let kinds = 0;
  let total = 0;
  for (const w of words) {
    let at = text.indexOf(w);
    if (at < 0) continue;
    kinds++;
    while (at >= 0) {
      total++;
      at = text.indexOf(w, at + w.length - 1);
    }
  }
  return { kinds, total };
};

/**
 * @param {{ url: string, title?: string, description?: string, text?: string, label?: string }} page
 *   label: the page's own rating ('adult' when it carries an adult rating tag)
 * @returns {number} ADULT_SCORE or more means "probably an adult page"
 */
export const scoreAdultPage = ({ url, title, description, text }) => {
  const [, host = '', path = ''] = String(url || '').toLowerCase().match(/^https?:\/\/([^/?#:]+)[^/?#]*([^?#]*)/) || [];
  if (!host || SKIP_HOSTS.test(host)) return 0;

  const head = normalize(`${title || ''} ${description || ''}`);
  const address = normalize(path);
  const body = normalize(text);
  const words = Math.max(60, body.split(' ').length);

  const headStrong = count(head, strong).kinds;
  const pathStrong = count(address, strong).kinds;
  const bodyStrong = count(body, strong);
  const headMild = count(head, mild).kinds;
  const bodyMild = count(body, mild);
  const gate = count(head + body, ageGate).kinds;

  const hostHit = HOST_PARTS.some((p) => host.includes(p));
  // Mild words alone never decide.
  if (!hostHit && headStrong + pathStrong + bodyStrong.kinds + gate === 0) return 0;

  const about = Math.min(8, count(head, context).kinds * 1.5 + count(body, context).kinds * 0.8);
  return (hostHit ? 5 : 0) +
    Math.min(8, headStrong * 3) +
    Math.min(3, pathStrong * 1.5) +
    Math.min(6, bodyStrong.kinds) +
    Math.min(5, (bodyStrong.total / words) * 150) +
    Math.min(2, headMild * 0.7) +
    Math.min(3, bodyMild.kinds * 0.4) +
    Math.min(3, (bodyMild.total / words) * 40) +
    Math.min(4, gate * 2) -
    about;
};

/** 'label' (the site rates itself adult), 'words' (looks like it) or null. */
export const checkAdultPage = (page) => {
  if (page.label === 'adult') return 'label';
  return scoreAdultPage(page) >= ADULT_SCORE ? 'words' : null;
};
