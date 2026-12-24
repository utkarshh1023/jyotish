/** The home page as shipped. The server sends the owner's version, with these texts for anything not yet changed. */
export const HOME = {
  banner: { enabled: false },
  hero: {
    title: 'Decode Your Destiny.', titleAccent: 'Discover Your Universe.', subtitle: 'Ancient Vedic Wisdom. Advanced AI Intelligence. Personalized Cosmic Guidance.', backgroundUrl: '', show3d: true,
    ctas: [{ label: 'Explore Your Destiny', to: '/kundli' }, { label: 'Book a Consultation', to: '/services' }],
  },
  sections: ['philosophy', 'banners', 'explore', 'ai', 'services', 'today', 'journey', 'astrologer', 'stats', 'testimonials', 'articles', 'faq', 'cta'].map((id) => ({ id, enabled: true })),
  copy: {
    philosophy: { chapters: [
      { title: 'First, there was the sky.', text: 'Jyotish began with people who watched the same stars for generations and wrote down what moved.' },
      { title: 'They drew it as a map.', text: 'Twelve houses, nine grahas, one moment. A Kundli is the sky at your birth, folded into a square.' },
      { title: 'Now you can ask it questions.', text: 'An engine calculates every position. AI explains what the tradition says about them, in plain Hindi or English.' }] },
    explore: { title: 'Explore Vedic astrology', text: 'Eight ways into the same chart. Most of them are free.' },
    ai: { title: 'Where Ancient Astrology Meets Artificial Intelligence.', text: 'The AI never guesses a position. It reads a finished calculation, like the one below for this very minute.' },
    services: { title: 'Sit down with an astrologer', text: 'Bring one question or your whole chart.' },
    journey: { title: 'From birth details to a real conversation', steps: [
      { title: 'Enter your birth details', text: 'Date, clock time and place. Old timezone changes are worked out for you.' },
      { title: 'AI analyzes your chart', text: 'Positions, houses and dashas are calculated first, then read together.' },
      { title: 'Explore your insights', text: 'Open any planet, house or period and see what it traditionally means.' },
      { title: 'Connect with an astrologer', text: 'Pick a time and talk it through with a person.' }] },
    astrologer: { title: 'Meet your astrologer', text: '' }, testimonials: { title: 'In their words', text: '' }, articles: { title: 'From the reading room', text: 'Jyotish explained one idea at a time.' },
    cta: { title: "Your Stars Have a Story. Let's Discover It.", text: '', button: 'Begin Your Journey', to: '/kundli' }, newsletter: { title: 'One letter a month', text: 'New articles and the sky ahead. No daily horoscopes.' },
  },
  banners: [], stats: [], testimonials: [], faq: [], footerText: '',
}

/** Hindi for the texts above. A text the owner rewrites is shown as written in both languages. */
export const HI = {
  'Decode Your Destiny.': 'अपने भाग्य को समझें।', 'Discover Your Universe.': 'अपने ब्रह्मांड को खोजें।', 'Understand Your Universe.': 'अपने ब्रह्मांड को जानें।', 'Ancient Vedic Wisdom Meets Artificial Intelligence.': 'प्राचीन वैदिक ज्ञान और कृत्रिम बुद्धिमत्ता का संगम।',
  'Ancient Vedic Wisdom. Advanced AI Intelligence. Personalized Cosmic Guidance.': 'प्राचीन वैदिक ज्ञान। उन्नत AI। आपके लिए मार्गदर्शन।', 'Explore Your Destiny': 'अपनी कुंडली देखें', 'Book a Consultation': 'परामर्श बुक करें', 'Generate Your Kundli': 'कुंडली बनाएँ', 'Explore AI Astrology': 'AI ज्योतिष देखें', 'Book Expert Consultation': 'विशेषज्ञ से परामर्श',
  'First, there was the sky.': 'सबसे पहले आकाश था।', 'Jyotish began with people who watched the same stars for generations and wrote down what moved.': 'ज्योतिष उन लोगों से शुरू हुआ जिन्होंने पीढ़ियों तक एक ही तारे देखे और जो चला उसे लिखा।',
  'They drew it as a map.': 'उन्होंने उसका नक्शा बनाया।', 'Twelve houses, nine grahas, one moment. A Kundli is the sky at your birth, folded into a square.': 'बारह भाव, नौ ग्रह, एक क्षण। कुंडली आपके जन्म का आकाश है, एक चौकोर में।',
  'Now you can ask it questions.': 'अब आप उससे प्रश्न पूछ सकते हैं।', 'An engine calculates every position. AI explains what the tradition says about them, in plain Hindi or English.': 'हर स्थिति की गणना इंजन करता है। AI सरल हिंदी या अंग्रेज़ी में बताता है कि परंपरा क्या कहती है।',
  'Explore Vedic astrology': 'वैदिक ज्योतिष को जानें', 'Eight ways into the same chart. Most of them are free.': 'एक ही कुंडली के आठ द्वार। अधिकतर निःशुल्क।',
  'Where Ancient Astrology Meets Artificial Intelligence.': 'जहाँ प्राचीन ज्योतिष और कृत्रिम बुद्धिमत्ता मिलते हैं।', 'The AI never guesses a position. It reads a finished calculation, like the one below for this very minute.': 'AI कोई स्थिति अनुमान से नहीं बताता। वह पूरी हो चुकी गणना पढ़ता है, जैसे नीचे इसी मिनट की गणना।',
  'Sit down with an astrologer': 'ज्योतिषी के साथ बैठें', 'Bring one question or your whole chart.': 'एक प्रश्न लाएँ या पूरी कुंडली।',
  'From birth details to a real conversation': 'जन्म विवरण से सच्ची बातचीत तक', 'Enter your birth details': 'जन्म विवरण भरें', 'Date, clock time and place. Old timezone changes are worked out for you.': 'तिथि, समय और स्थान। पुराने समय क्षेत्र अपने आप निकाले जाते हैं।', 'AI analyzes your chart': 'AI कुंडली का विश्लेषण करता है', 'Positions, houses and dashas are calculated first, then read together.': 'पहले ग्रह, भाव और दशा की गणना, फिर एक साथ पठन।',
  'Explore your insights': 'अपने परिणाम देखें', 'Open any planet, house or period and see what it traditionally means.': 'कोई भी ग्रह, भाव या दशा खोलें और उसका पारंपरिक अर्थ देखें।', 'Connect with an astrologer': 'ज्योतिषी से जुड़ें', 'Pick a time and talk it through with a person.': 'समय चुनें और सीधे बात करें।',
  'Meet your astrologer': 'अपने ज्योतिषी से मिलें', 'In their words': 'उनके शब्दों में', 'From the reading room': 'पठन कक्ष से', 'Jyotish explained one idea at a time.': 'ज्योतिष, एक-एक विचार करके।',
  "Your Stars Have a Story. Let's Discover It.": 'आपके सितारों की एक कहानी है। आइए उसे जानें।', 'Begin Your Journey': 'यात्रा शुरू करें', 'One letter a month': 'महीने में एक पत्र', 'New articles and the sky ahead. No daily horoscopes.': 'नए लेख और आने वाला आकाश। रोज़ का राशिफल नहीं।',
}
