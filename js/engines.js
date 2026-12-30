/**
 * SoundWave Engine & Database Catalog
 * Categories:
 *  - general: Broad web reverse-image search engines
 *  - archives: Exact-match, oldest-copy, open source & archival image databases
 *  - specialized: Art, anime, illustrations, duplicate-focused & niche engines
 */

export const CATEGORY_LABELS = {
  all: 'All',
  general: 'General',
  archives: 'Exact & Archives',
  specialized: 'Specialized',
};

export const ENGINES = [
  // ---- Core 4 + General ----
  {
    id: 'google-lens',
    name: 'Google Lens',
    domain: 'lens.google.com',
    category: 'general',
    badge: 'GL',
    color: '#4285f4',
    bestFor: 'Landmarks, text, products, global web',
    description:
      'Strongest overall index for landmarks, street signs, products, and embedded text. Great first stop for geo-OSINT.',
    homeUrl: 'https://lens.google.com/',
    buildUrl: (imgUrl) =>
      `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'bing-visual',
    name: 'Bing Visual Search',
    domain: 'www.bing.com/visualsearch',
    category: 'general',
    badge: 'BV',
    color: '#008373',
    bestFor: 'Western web, crop-to-object, news photos',
    description:
      'Often surfaces exact news articles and stock photos that Google misses, with built-in crop-to-object selection.',
    homeUrl: 'https://www.bing.com/visualsearch',
    buildUrl: (imgUrl) =>
      `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'yandex-images',
    name: 'Yandex Images',
    domain: 'yandex.com/images',
    category: 'general',
    badge: 'YX',
    color: '#e63946',
    bestFor: 'Geo-OSINT, landscapes, Eastern Europe, faces',
    description:
      'Legendary in CTF circles for matching buildings, streets, nature scenes, and people even from partial or noisy crops.',
    homeUrl: 'https://yandex.com/images/',
    buildUrl: (imgUrl) =>
      `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'tineye',
    name: 'TinEye',
    domain: 'tineye.com',
    category: 'archives',
    secondaryCategory: 'general',
    badge: 'TE',
    color: '#2b5f8c',
    bestFor: 'Exact duplicates & oldest indexed copy',
    description:
      'Purpose-built for exact and modified duplicates rather than fuzzy lookalikes. Sort by "Oldest" to trace the original upload.',
    homeUrl: 'https://tineye.com/',
    buildUrl: (imgUrl) =>
      `https://tineye.com/search?url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'baidu-images',
    name: 'Baidu Images',
    domain: 'graph.baidu.com',
    category: 'general',
    badge: 'BD',
    color: '#2932e1',
    bestFor: 'Chinese / East Asian web & reposts',
    description:
      'Massive index covering Chinese sites, forums, e-commerce, and reposted images rarely indexed by Western engines.',
    homeUrl: 'https://graph.baidu.com/pcpage/index?tpl_from=pc',
    buildUrl: () => 'https://graph.baidu.com/pcpage/index?tpl_from=pc',
    supportsDirectUrl: false,
    loginRequired: false,
  },
  {
    id: 'sogou-images',
    name: 'Sogou Images',
    domain: 'pic.sogou.com',
    category: 'general',
    badge: 'SG',
    color: '#ff6600',
    bestFor: 'Alternative Chinese reverse-image index',
    description:
      'Strong backup to Baidu for East Asian photos, social media reposts, and product shots.',
    homeUrl: 'https://pic.sogou.com/',
    buildUrl: (imgUrl) =>
      `https://pic.sogou.com/ris?query=${encodeURIComponent(imgUrl)}&flag=1`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'pinterest-visual',
    name: 'Pinterest Visual Search',
    domain: 'www.pinterest.com',
    category: 'general',
    badge: 'PN',
    color: '#bd081c',
    bestFor: 'Heavily cropped photos, architecture, aesthetic reposts',
    description:
      'Surprisingly strong at tracing cropped posters, interior/architecture shots, fashion, and reposted photography.',
    homeUrl: 'https://www.pinterest.com/ideas/',
    buildUrl: () => 'https://www.pinterest.com/ideas/',
    supportsDirectUrl: false,
    loginRequired: false,
  },

  // ---- Exact & Archives ----
  {
    id: 'wikimedia-commons',
    name: 'Wikimedia Commons',
    domain: 'commons.wikimedia.org',
    category: 'archives',
    badge: 'WM',
    color: '#3366cc',
    bestFor: 'Landmarks, plaques, flags, historical photos',
    description:
      'Huge open repository frequently used in geo-OSINT CTFs. Search by keywords, filename, or pivot from Google Lens guesses.',
    homeUrl: 'https://commons.wikimedia.org/wiki/Special:Search',
    buildUrl: (imgUrl) =>
      `https://www.google.com/search?q=site:commons.wikimedia.org+${encodeURIComponent(extractFilenameHint(imgUrl))}`,
    supportsDirectUrl: false,
    loginRequired: false,
  },
  {
    id: 'flickr',
    name: 'Flickr',
    domain: 'www.flickr.com',
    category: 'archives',
    badge: 'FL',
    color: '#ff0084',
    bestFor: 'Original high-res uploads with EXIF & dates',
    description:
      'Common home for original photographer uploads that still keep camera metadata, albums, tags, and upload timestamps.',
    homeUrl: 'https://www.flickr.com/search/',
    buildUrl: (imgUrl) =>
      `https://www.google.com/search?q=site:flickr.com+${encodeURIComponent(extractFilenameHint(imgUrl))}`,
    supportsDirectUrl: false,
    loginRequired: false,
  },
  {
    id: 'karmadecay',
    name: 'KarmaDecay / Reddit',
    domain: 'karmadecay.com',
    category: 'archives',
    badge: 'KD',
    color: '#ff4500',
    bestFor: 'Reddit threads, memes & viral images',
    description:
      'Finds older Reddit submissions of an image so you can trace context, original commenters, and exact repost dates.',
    homeUrl: 'http://karmadecay.com/',
    buildUrl: (imgUrl) =>
      `http://karmadecay.com/search?q=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'wayback',
    name: 'Wayback Machine',
    domain: 'web.archive.org',
    category: 'archives',
    badge: 'IA',
    color: '#2c3e50',
    bestFor: 'Deleted images & historical snapshots',
    description:
      'Essential when the original image URL or webpage is down. Checks historical Internet Archive captures.',
    homeUrl: 'https://web.archive.org/',
    buildUrl: (imgUrl) => `https://web.archive.org/web/*/${imgUrl}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },

  // ---- Specialized ----
  {
    id: 'saucenao',
    name: 'SauceNAO',
    domain: 'saucenao.com',
    category: 'specialized',
    badge: 'SN',
    color: '#5a6270',
    bestFor: 'Artwork, illustrations, manga & edited frames',
    description:
      'Gold standard for finding exact original artists and source posts across Pixiv, Twitter/X, DeviantArt, and boorus.',
    homeUrl: 'https://saucenao.com/',
    buildUrl: (imgUrl) =>
      `https://saucenao.com/search.php?url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'iqdb',
    name: 'IQDB',
    domain: 'iqdb.org',
    category: 'specialized',
    badge: 'IQ',
    color: '#0b7285',
    bestFor: 'Illustrations & multi-booru reverse search',
    description:
      'Queries multiple illustration databases simultaneously to pinpoint exact high-res art and derivative edits.',
    homeUrl: 'https://iqdb.org/',
    buildUrl: (imgUrl) => `https://iqdb.org/?url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'ascii2d',
    name: 'Ascii2d',
    domain: 'ascii2d.net',
    category: 'specialized',
    badge: 'A2',
    color: '#495057',
    bestFor: 'Color & feature matching on heavily cropped art',
    description:
      'Excels at matching tightly cropped illustrations via color-distribution and local feature search.',
    homeUrl: 'https://ascii2d.net/',
    buildUrl: () => 'https://ascii2d.net/',
    supportsDirectUrl: false,
    loginRequired: false,
  },
  {
    id: 'tracemoe',
    name: 'trace.moe',
    domain: 'trace.moe',
    category: 'specialized',
    badge: 'TM',
    color: '#6f42c1',
    bestFor: 'Exact anime episode & timestamp',
    description:
      'Pinpoints the exact anime title, episode number, and timestamp from a single screenshot frame.',
    homeUrl: 'https://trace.moe/',
    buildUrl: (imgUrl) =>
      `https://trace.moe/?url=${encodeURIComponent(imgUrl)}`,
    supportsDirectUrl: true,
    loginRequired: false,
  },
  {
    id: 'lenso',
    name: 'Lenso.ai',
    domain: 'lenso.ai',
    category: 'specialized',
    badge: 'LA',
    color: '#7950f2',
    bestFor: 'Duplicates, places & AI-assisted matching',
    description:
      'Separates results into Duplicates, Places, Related, and Similar to help cut through noisy visual results.',
    homeUrl: 'https://lenso.ai/en',
    buildUrl: () => 'https://lenso.ai/en',
    supportsDirectUrl: false,
    loginRequired: false,
  },
  {
    id: 'copyseeker',
    name: 'Copyseeker',
    domain: 'copyseeker.net',
    category: 'specialized',
    badge: 'CS',
    color: '#0ca678',
    bestFor: 'Exact web duplicate discovery',
    description:
      'Focused on locating identical and redistributed copies of photos across blogs, news sites, and forums.',
    homeUrl: 'https://copyseeker.net/',
    buildUrl: () => 'https://copyseeker.net/',
    supportsDirectUrl: false,
    loginRequired: false,
  },
];

function extractFilenameHint(url) {
  try {
    const pathname = new URL(url).pathname;
    const last = pathname.split('/').filter(Boolean).pop() || '';
    return last.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim();
  } catch {
    return '';
  }
}

export function getEnginesByFilter(filter) {
  if (filter === 'all') return ENGINES;
  return ENGINES.filter(
    (e) => e.category === filter || e.secondaryCategory === filter
  );
}

export function getEngineLaunchUrl(engine, imageUrl) {
  if (imageUrl && isValidHttpUrl(imageUrl) && engine.supportsDirectUrl) {
    return engine.buildUrl(imageUrl);
  }
  return engine.homeUrl;
}

export function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
