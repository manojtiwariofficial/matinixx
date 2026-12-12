export type AppLanguageCode =
  | 'en'
  | 'hi'
  | 'ta'
  | 'te'
  | 'ml'
  | 'kn'
  | 'bn'
  | 'mr'
  | 'es'
  | 'fr';

export interface AppLanguageOption {
  code: AppLanguageCode;
  label: string;
  nativeLabel: string;
  shortLabel: string;
  catalogLanguage: string;
}

export const APP_LANGUAGES: ReadonlyArray<AppLanguageOption> = [
  { code: 'en', label: 'English', nativeLabel: 'English', shortLabel: 'EN', catalogLanguage: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', shortLabel: 'हिन्दी', catalogLanguage: 'Hindi' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', shortLabel: 'தமிழ்', catalogLanguage: 'Tamil' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', shortLabel: 'తెలుగు', catalogLanguage: 'Telugu' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', shortLabel: 'മലയാളം', catalogLanguage: 'Malayalam' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', shortLabel: 'ಕನ್ನಡ', catalogLanguage: 'Kannada' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', shortLabel: 'বাংলা', catalogLanguage: 'Bengali' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', shortLabel: 'मराठी', catalogLanguage: 'Marathi' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', shortLabel: 'ES', catalogLanguage: 'Spanish' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', shortLabel: 'FR', catalogLanguage: 'French' },
];

export type TranslationKey =
  | 'nav.home'
  | 'nav.movies'
  | 'nav.webSeries'
  | 'nav.tvShows'
  | 'nav.music'
  | 'nav.kids'
  | 'nav.watchAndEarn'
  | 'nav.myList'
  | 'nav.wallet'
  | 'nav.earnShort'
  | 'nav.search'
  | 'nav.language'
  | 'nav.signIn'
  | 'nav.signOut'
  | 'hero.watchFreeNow'
  | 'hero.watchTrailer'
  | 'hero.myList'
  | 'hero.inMyList'
  | 'hero.moreInfo'
  | 'hero.seeMore'
  | 'hero.freeStream'
  | 'hero.previewMuted'
  | 'hero.previewAudioOn'
  | 'home.freeOttBadge'
  | 'home.freeOttHeading'
  | 'home.exploreWatchEarn'
  | 'home.openCashWallet'
  | 'home.continueWatching'
  | 'home.trendingNow'
  | 'home.popularOnMatinixx'
  | 'home.recommendedForYou'
  | 'home.newReleases'
  | 'home.popularWebSeries'
  | 'home.musicVideos'
  | 'home.latestMovies'
  | 'home.originals'
  | 'home.topRated'
  | 'home.trendingIn'
  | 'home.actionThriller'
  | 'home.dramaFamily'
  | 'home.documentary'
  | 'home.regionalCinema'
  | 'home.watchAgain'
  | 'home.exploreAll'
  | 'lang.modalTitle'
  | 'lang.modalSubtitle'
  | 'lang.activeBadge'
  | 'lang.switchedToast'
  | 'lang.close'
  | 'footer.tagline'
  | 'footer.rights'
  | 'player.skipIntro'
  | 'player.soundOn'
  | 'player.unmute';

const EN_DICT: Record<TranslationKey, string> = {
  'nav.home': 'Home',
  'nav.movies': 'Movies',
  'nav.webSeries': 'Web Series',
  'nav.tvShows': 'TV Shows',
  'nav.music': 'Music',
  'nav.kids': 'Kids',
  'nav.watchAndEarn': 'Watch & Earn',
  'nav.myList': 'My List',
  'nav.wallet': 'Wallet',
  'nav.earnShort': 'Earn',
  'nav.search': 'Search',
  'nav.language': 'Language',
  'nav.signIn': 'Sign In / Create Account',
  'nav.signOut': 'Sign Out',
  'hero.watchFreeNow': 'Watch Free Now',
  'hero.watchTrailer': 'Watch Trailer',
  'hero.myList': 'My List',
  'hero.inMyList': 'In My List',
  'hero.moreInfo': 'More Info',
  'hero.seeMore': 'See more',
  'hero.freeStream': 'Free Stream',
  'hero.previewMuted': 'Preview Muted',
  'hero.previewAudioOn': 'Preview Audio On',
  'home.freeOttBadge': '100% Free OTT · Watch & Earn Program',
  'home.freeOttHeading': 'Stream Movies, Series & Music Free — Earn Cash from Verified Watch Time',
  'home.exploreWatchEarn': 'Explore Watch & Earn',
  'home.openCashWallet': 'Open Cash Wallet',
  'home.continueWatching': 'Continue Watching',
  'home.trendingNow': 'Trending Now',
  'home.popularOnMatinixx': 'Popular on MATINIXX',
  'home.recommendedForYou': 'Recommended for You',
  'home.newReleases': 'New Releases',
  'home.popularWebSeries': 'Popular Web Series',
  'home.musicVideos': 'Music Videos & Sessions',
  'home.latestMovies': 'Latest Movies',
  'home.originals': 'MATINIXX Originals',
  'home.topRated': 'Top Rated',
  'home.trendingIn': 'Trending in',
  'home.actionThriller': 'Action & Thriller',
  'home.dramaFamily': 'Drama & Family',
  'home.documentary': 'Documentary',
  'home.regionalCinema': 'Regional Cinema',
  'home.watchAgain': 'Watch Again',
  'home.exploreAll': 'Explore all',
  'lang.modalTitle': 'Choose Your Language',
  'lang.modalSubtitle': 'Switch app interface and personalize your recommended movies & shows.',
  'lang.activeBadge': 'Active',
  'lang.switchedToast': 'Language switched to',
  'lang.close': 'Close',
  'footer.tagline': 'Free Ad-Supported OTT Streaming & Verified Watch and Earn Platform.',
  'footer.rights': 'MATINIXX Entertainment. 100% Free Viewer Access — No Subscription Fee.',
  'player.skipIntro': 'Skip Intro',
  'player.soundOn': 'Sound On',
  'player.unmute': 'Unmute',
};

const TRANSLATIONS: Record<AppLanguageCode, Partial<Record<TranslationKey, string>>> = {
  en: EN_DICT,
  hi: {
    'nav.home': 'होम',
    'nav.movies': 'फ़िल्में',
    'nav.webSeries': 'वेब सीरीज़',
    'nav.tvShows': 'टीवी शो',
    'nav.music': 'संगीत',
    'nav.kids': 'किड्स',
    'nav.watchAndEarn': 'देखें और कमाएँ',
    'nav.myList': 'मेरी सूची',
    'nav.wallet': 'वॉलेट',
    'nav.earnShort': 'कमाएँ',
    'nav.search': 'खोजें',
    'nav.language': 'भाषा',
    'nav.signIn': 'साइन इन / नया अकाउंट',
    'nav.signOut': 'साइन आउट',
    'hero.watchFreeNow': 'अभी मुफ़्त देखें',
    'hero.watchTrailer': 'ट्रेलर देखें',
    'hero.myList': 'मेरी सूची',
    'hero.inMyList': 'सूची में है',
    'hero.moreInfo': 'अधिक जानकारी',
    'hero.seeMore': 'और देखें',
    'hero.freeStream': 'मुफ़्त स्ट्रीम',
    'hero.previewMuted': 'प्रीव्यू म्यूट',
    'hero.previewAudioOn': 'प्रीव्यू ऑडियो चालू',
    'home.freeOttBadge': '100% मुफ़्त OTT · देखें और कमाएँ प्रोग्राम',
    'home.freeOttHeading': 'फ़िल्में, सीरीज़ और संगीत मुफ़्त देखें — सत्यापित वॉच टाइम से नकद कमाएँ',
    'home.exploreWatchEarn': 'देखें और कमाएँ जानें',
    'home.openCashWallet': 'कैश वॉलेट खोलें',
    'home.continueWatching': 'आगे देखें',
    'home.trendingNow': 'अभी ट्रेंडिंग',
    'home.popularOnMatinixx': 'MATINIXX पर लोकप्रिय',
    'home.recommendedForYou': 'आपके लिए सुझाव',
    'home.newReleases': 'नई रिलीज़',
    'home.popularWebSeries': 'लोकप्रिय वेब सीरीज़',
    'home.musicVideos': 'म्यूज़िक वीडियो और सेशन',
    'home.latestMovies': 'नवीनतम फ़िल्में',
    'home.originals': 'MATINIXX ओरिजिनल्स',
    'home.topRated': 'टॉप रेटेड',
    'home.trendingIn': 'ट्रेंडिंग भाषा:',
    'home.actionThriller': 'एक्शन और थ्रिलर',
    'home.dramaFamily': 'ड्रामा और पारिवारिक',
    'home.documentary': 'डॉक्यूमेंट्री',
    'home.regionalCinema': 'क्षेत्रीय सिनेमा',
    'home.watchAgain': 'फिर से देखें',
    'home.exploreAll': 'सभी देखें',
    'lang.modalTitle': 'अपनी भाषा चुनें',
    'lang.modalSubtitle': 'ऐप की भाषा बदलें और अपनी पसंद की फ़िल्में व शो देखें।',
    'lang.activeBadge': 'चयनित',
    'lang.switchedToast': 'भाषा बदली गई:',
    'lang.close': 'बंद करें',
    'footer.tagline': 'मुफ़्त विज्ञापन-समर्थित OTT स्ट्रीमिंग और सत्यापित वॉच एंड अर्न प्लेटफ़ॉर्म।',
    'footer.rights': 'MATINIXX एंटरटेनमेंट। 100% मुफ़्त दर्शक पहुँच — कोई सब्सक्रिप्शन शुल्क नहीं।',
    'player.skipIntro': 'इंट्रो छोड़ें',
    'player.soundOn': 'आवाज़ चालू',
    'player.unmute': 'आवाज़ खोलें',
  },
  ta: {
    'nav.home': 'முகப்பு',
    'nav.movies': 'திரைப்படங்கள்',
    'nav.webSeries': 'வெப் சீரிஸ்',
    'nav.tvShows': 'டிவி நிகழ்ச்சிகள்',
    'nav.music': 'இசை',
    'nav.kids': 'குழந்தைகள்',
    'nav.watchAndEarn': 'பார்த்து சம்பாதிக்கவும்',
    'nav.myList': 'என் பட்டியல்',
    'nav.wallet': 'வாலட்',
    'nav.earnShort': 'சம்பாதி',
    'nav.search': 'தேடல்',
    'nav.language': 'மொழி',
    'hero.watchFreeNow': 'இலவசமாகப் பார்க்கவும்',
    'hero.watchTrailer': 'டிரெய்லர்',
    'hero.myList': 'என் பட்டியல்',
    'hero.inMyList': 'பட்டியலில் உள்ளது',
    'hero.moreInfo': 'மேலும் தகவல்',
    'hero.seeMore': 'மேலும் காண்க',
    'home.trendingNow': 'இப்போது டிரெண்டிங்',
    'home.popularOnMatinixx': 'MATINIXX இல் பிரபலம்',
    'home.newReleases': 'புதிய வெளியீடுகள்',
    'home.latestMovies': 'புதிய திரைப்படங்கள்',
    'home.topRated': 'சிறந்த மதிப்பீடு',
    'home.exploreAll': 'அனைத்தும் காண்க',
    'lang.modalTitle': 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்',
    'lang.modalSubtitle': 'செயலி மொழியை மாற்றி உங்களுக்குப் பிடித்த படங்களைப் பாருங்கள்.',
    'lang.activeBadge': 'செயலில்',
    'lang.switchedToast': 'மொழி மாற்றப்பட்டது:',
    'lang.close': 'மூடு',
    'player.skipIntro': 'அறிமுகம் தவிர்',
  },
  te: {
    'nav.home': 'హోమ్',
    'nav.movies': 'సినిమాలు',
    'nav.webSeries': 'వెబ్ సిరీస్',
    'nav.tvShows': 'టీవీ షోలు',
    'nav.music': 'సంగీతం',
    'nav.kids': 'పిల్లలు',
    'nav.watchAndEarn': 'చూడండి & సంపాదించండి',
    'nav.myList': 'నా జాబితా',
    'nav.wallet': 'వాలెట్',
    'nav.earnShort': 'సంపాదన',
    'nav.search': 'వెతకండి',
    'nav.language': 'భాష',
    'hero.watchFreeNow': 'ఉచితంగా చూడండి',
    'hero.watchTrailer': 'ట్రైలర్ చూడండి',
    'hero.myList': 'నా జాబితా',
    'hero.inMyList': 'జాబితాలో ఉంది',
    'hero.moreInfo': 'మరింత సమాచారం',
    'hero.seeMore': 'మరింత చూడండి',
    'home.trendingNow': 'ఇప్పుడు ట్రెండింగ్',
    'home.popularOnMatinixx': 'MATINIXX లో ప్రాచుర్యం',
    'home.newReleases': 'కొత్త విడుదలలు',
    'home.latestMovies': 'తాజా సినిమాలు',
    'home.topRated': 'టాప్ రేటెడ్',
    'home.exploreAll': 'అన్నీ చూడండి',
    'lang.modalTitle': 'మీ భాషను ఎంచుకోండి',
    'lang.modalSubtitle': 'యాప్ భాషను మార్చండి మరియు మీకు నచ్చిన సినిమాలు చూడండి.',
    'lang.activeBadge': 'సక్రియం',
    'lang.switchedToast': 'భాష మార్చబడింది:',
    'lang.close': 'మూసివేయి',
    'player.skipIntro': 'ఇంట్రో దాటవేయి',
  },
  ml: {
    'nav.home': 'ഹോം',
    'nav.movies': 'സിനിമകൾ',
    'nav.webSeries': 'വെബ് സീരീസ്',
    'nav.tvShows': 'ടിവി ഷോകൾ',
    'nav.music': 'സംഗീതം',
    'nav.kids': 'കുട്ടികൾ',
    'nav.watchAndEarn': 'കാണൂ നേടൂ',
    'nav.myList': 'എന്റെ ലിസ്റ്റ്',
    'nav.wallet': 'വാലറ്റ്',
    'nav.language': 'ഭാഷ',
    'hero.watchFreeNow': 'സൗജന്യമായി കാണുക',
    'hero.watchTrailer': 'ട്രെയിലർ',
    'hero.moreInfo': 'കൂടുതൽ വിവരങ്ങൾ',
    'home.trendingNow': 'ഇപ്പോൾ ട്രെൻഡിംഗ്',
    'home.newReleases': 'പുതിയ റിലീസുകൾ',
    'lang.modalTitle': 'നിങ്ങളുടെ ഭാഷ തിരഞ്ഞെടുക്കുക',
    'lang.activeBadge': 'സജീവം',
    'lang.switchedToast': 'ഭാഷ മാറ്റി:',
    'lang.close': 'അടയ്ക്കുക',
  },
  kn: {
    'nav.home': 'ಮುಖಪುಟ',
    'nav.movies': 'ಚಲನಚಿತ್ರಗಳು',
    'nav.webSeries': 'ವೆಬ್ ಸೀರೀಸ್',
    'nav.tvShows': 'ಟಿವಿ ಶೋಗಳು',
    'nav.music': 'ಸಂಗೀತ',
    'nav.kids': 'ಮಕ್ಕಳು',
    'nav.watchAndEarn': 'ನೋಡಿ ಮತ್ತು ಗಳಿಸಿ',
    'nav.myList': 'ನನ್ನ ಪಟ್ಟಿ',
    'nav.wallet': 'ವಾಲೆಟ್',
    'nav.language': 'ಭಾಷೆ',
    'hero.watchFreeNow': 'ಉಚಿತವಾಗಿ ವೀಕ್ಷಿಸಿ',
    'hero.watchTrailer': 'ಟ್ರೇಲರ್ ನೋಡಿ',
    'hero.moreInfo': 'ಹೆಚ್ಚಿನ ಮಾಹಿತಿ',
    'home.trendingNow': 'ಈಗ ಟ್ರೆಂಡಿಂಗ್',
    'home.newReleases': 'ಹೊಸ ಬಿಡುಗಡೆಗಳು',
    'lang.modalTitle': 'ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    'lang.activeBadge': 'ಸಕ್ರಿಯ',
    'lang.switchedToast': 'ಭಾಷೆ ಬದಲಾಯಿಸಲಾಗಿದೆ:',
    'lang.close': 'ಮುಚ್ಚಿ',
  },
  bn: {
    'nav.home': 'হোম',
    'nav.movies': 'সিনেমা',
    'nav.webSeries': 'ওয়েব সিরিজ',
    'nav.tvShows': 'টিভি শো',
    'nav.music': 'সঙ্গীত',
    'nav.kids': 'শিশু',
    'nav.watchAndEarn': 'দেখুন ও আয় করুন',
    'nav.myList': 'আমার তালিকা',
    'nav.wallet': 'ওয়ালেট',
    'nav.language': 'ভাষা',
    'hero.watchFreeNow': 'বিনামূল্যে দেখুন',
    'hero.watchTrailer': 'ট্রেলার দেখুন',
    'hero.moreInfo': 'আরও তথ্য',
    'home.trendingNow': 'এখন ট্রেন্ডিং',
    'home.newReleases': 'নতুন রিলিজ',
    'lang.modalTitle': 'আপনার ভাষা বেছে নিন',
    'lang.activeBadge': 'সক্রিয়',
    'lang.switchedToast': 'ভাষা পরিবর্তিত হয়েছে:',
    'lang.close': 'বন্ধ করুন',
  },
  mr: {
    'nav.home': 'मुख्यपृष्ठ',
    'nav.movies': 'चित्रपट',
    'nav.webSeries': 'वेब सिरीज',
    'nav.tvShows': 'टीव्ही शो',
    'nav.music': 'संगीत',
    'nav.kids': 'लहान मुले',
    'nav.watchAndEarn': 'पहा आणि कमवा',
    'nav.myList': 'माझी यादी',
    'nav.wallet': 'वॉलेट',
    'nav.language': 'भाषा',
    'hero.watchFreeNow': 'आता मोफत पहा',
    'hero.watchTrailer': 'ट्रेलर पहा',
    'hero.moreInfo': 'अधिक माहिती',
    'home.trendingNow': 'सध्या ट्रेंडिंग',
    'home.newReleases': 'नवीन चित्रपट',
    'lang.modalTitle': 'तुमची भाषा निवडा',
    'lang.activeBadge': 'निवडलेले',
    'lang.switchedToast': 'भाषा बदलली:',
    'lang.close': 'बंद करा',
  },
  es: {
    'nav.home': 'Inicio',
    'nav.movies': 'Películas',
    'nav.webSeries': 'Series',
    'nav.tvShows': 'TV',
    'nav.music': 'Música',
    'nav.kids': 'Infantil',
    'nav.watchAndEarn': 'Ver y Ganar',
    'nav.myList': 'Mi Lista',
    'nav.wallet': 'Billetera',
    'nav.earnShort': 'Ganar',
    'nav.language': 'Idioma',
    'hero.watchFreeNow': 'Ver Gratis Ahora',
    'hero.watchTrailer': 'Ver Tráiler',
    'hero.myList': 'Mi Lista',
    'hero.inMyList': 'En Mi Lista',
    'hero.moreInfo': 'Más Info',
    'hero.seeMore': 'Ver más',
    'home.trendingNow': 'Tendencias',
    'home.popularOnMatinixx': 'Popular en MATINIXX',
    'home.newReleases': 'Estrenos',
    'home.latestMovies': 'Películas Recientes',
    'home.exploreAll': 'Ver todo',
    'lang.modalTitle': 'Elige tu idioma',
    'lang.modalSubtitle': 'Cambia el idioma de la app y personaliza tus recomendaciones.',
    'lang.activeBadge': 'Activo',
    'lang.switchedToast': 'Idioma cambiado a',
    'lang.close': 'Cerrar',
    'player.skipIntro': 'Saltar Intro',
  },
  fr: {
    'nav.home': 'Accueil',
    'nav.movies': 'Films',
    'nav.webSeries': 'Séries',
    'nav.tvShows': 'Émissions',
    'nav.music': 'Musique',
    'nav.kids': 'Enfants',
    'nav.watchAndEarn': 'Regarder & Gagner',
    'nav.myList': 'Ma Liste',
    'nav.wallet': 'Portefeuille',
    'nav.earnShort': 'Gagner',
    'nav.language': 'Langue',
    'hero.watchFreeNow': 'Regarder Gratuitement',
    'hero.watchTrailer': 'Bande-annonce',
    'hero.myList': 'Ma Liste',
    'hero.inMyList': 'Dans Ma Liste',
    'hero.moreInfo': 'Plus d’infos',
    'hero.seeMore': 'Voir plus',
    'home.trendingNow': 'Tendances',
    'home.popularOnMatinixx': 'Populaire sur MATINIXX',
    'home.newReleases': 'Nouveautés',
    'home.latestMovies': 'Derniers Films',
    'home.exploreAll': 'Tout voir',
    'lang.modalTitle': 'Choisissez votre langue',
    'lang.modalSubtitle': 'Changez la langue de l’application et personnalisez vos recommandations.',
    'lang.activeBadge': 'Actif',
    'lang.switchedToast': 'Langue changée en',
    'lang.close': 'Fermer',
    'player.skipIntro': 'Passer l’intro',
  },
};

export function resolveLanguageCode(input?: string | null): AppLanguageCode {
  if (!input) return 'en';
  const normalized = input.trim().toLowerCase();
  const direct = APP_LANGUAGES.find(
    (l) =>
      l.code === normalized ||
      l.label.toLowerCase() === normalized ||
      l.catalogLanguage.toLowerCase() === normalized ||
      l.nativeLabel.toLowerCase() === normalized
  );
  if (direct) return direct.code;

  // Handle BCP-47 locale prefixes like "hi-IN", "ta-IN", "es-MX"
  const prefix = normalized.split('-')[0];
  const byPrefix = APP_LANGUAGES.find((l) => l.code === prefix);
  return byPrefix ? byPrefix.code : 'en';
}

export function getLanguageOption(code: AppLanguageCode): AppLanguageOption {
  return APP_LANGUAGES.find((l) => l.code === code) || APP_LANGUAGES[0];
}

export function translate(lang: AppLanguageCode, key: TranslationKey): string {
  return TRANSLATIONS[lang]?.[key] ?? EN_DICT[key];
}
