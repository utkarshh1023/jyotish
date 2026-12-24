/** Reference names and traditional meanings. Positions never come from here; the calculation engine provides those. */
export const SIGNS = [
  ['Aries', 'मेष', 'Mesha', '♈', 'Fire', 'Direct, quick to begin, happiest with a challenge', 'साहसी, पहल करने वाली, चुनौती पसंद'],
  ['Taurus', 'वृषभ', 'Vrishabha', '♉', 'Earth', 'Steady, loyal, drawn to comfort and beauty', 'स्थिर, वफ़ादार, सुख और सौंदर्य प्रिय'],
  ['Gemini', 'मिथुन', 'Mithuna', '♊', 'Air', 'Curious, talkative, many interests at once', 'जिज्ञासु, बातूनी, अनेक रुचियाँ'],
  ['Cancer', 'कर्क', 'Karka', '♋', 'Water', 'Protective, home-loving, feels things deeply', 'रक्षक, गृहप्रेमी, गहरी संवेदना'],
  ['Leo', 'सिंह', 'Simha', '♌', 'Fire', 'Warm, proud, natural at taking the lead', 'उदार, स्वाभिमानी, सहज नेतृत्व'],
  ['Virgo', 'कन्या', 'Kanya', '♍', 'Earth', 'Careful, practical, notices what others miss', 'सावधान, व्यावहारिक, बारीक नज़र'],
  ['Libra', 'तुला', 'Tula', '♎', 'Air', 'Fair-minded, sociable, seeks balance', 'न्यायप्रिय, मिलनसार, संतुलन की खोज'],
  ['Scorpio', 'वृश्चिक', 'Vrishchika', '♏', 'Water', 'Intense, private, does nothing by halves', 'तीव्र, गोपनीय, पूरे मन से काम'],
  ['Sagittarius', 'धनु', 'Dhanu', '♐', 'Fire', 'Optimistic, principled, loves to learn and roam', 'आशावादी, सिद्धांतवादी, ज्ञान और यात्रा प्रिय'],
  ['Capricorn', 'मकर', 'Makara', '♑', 'Earth', 'Patient, disciplined, builds for the long term', 'धैर्यवान, अनुशासित, दूरदर्शी'],
  ['Aquarius', 'कुंभ', 'Kumbha', '♒', 'Air', 'Independent, community-minded, unusual ideas', 'स्वतंत्र, समाजसेवी, अनूठे विचार'],
  ['Pisces', 'मीन', 'Meena', '♓', 'Water', 'Imaginative, compassionate, lives by feeling', 'कल्पनाशील, करुणामय, भावप्रधान'],
].map(([en, hi, sa, symbol, element, note, noteHi]) => ({ en, hi, sa, symbol: symbol + '\uFE0E', element, note, noteHi }))

export const PLANETS = {
  Sun: ['Sun', 'सूर्य', 'Surya', 'Su', 'सू', '#f4b860', 'Self, vitality, father and authority', 'आत्मा, तेज, पिता और अधिकार'],
  Moon: ['Moon', 'चंद्र', 'Chandra', 'Mo', 'चं', '#e4e6f3', 'Mind, emotion, mother and daily rhythm', 'मन, भावना, माता और दिनचर्या'],
  Mars: ['Mars', 'मंगल', 'Mangala', 'Ma', 'मं', '#e2745a', 'Energy, courage, siblings and effort', 'ऊर्जा, साहस, भाई-बहन और पराक्रम'],
  Mercury: ['Mercury', 'बुध', 'Budha', 'Me', 'बु', '#8fd3ae', 'Speech, learning, trade and wit', 'वाणी, विद्या, व्यापार और बुद्धि'],
  Jupiter: ['Jupiter', 'गुरु', 'Guru', 'Ju', 'गु', '#e9c46a', 'Wisdom, teachers, children and growth', 'ज्ञान, गुरु, संतान और विस्तार'],
  Venus: ['Venus', 'शुक्र', 'Shukra', 'Ve', 'शु', '#f3c9da', 'Love, art, comfort and partnership', 'प्रेम, कला, सुख और साझेदारी'],
  Saturn: ['Saturn', 'शनि', 'Shani', 'Sa', 'श', '#8f9bd8', 'Discipline, delay, work and endurance', 'अनुशासन, विलंब, कर्म और धैर्य'],
  Rahu: ['Rahu', 'राहु', 'Rahu', 'Ra', 'रा', '#9a86d6', 'Ambition, the unfamiliar, sudden change', 'महत्वाकांक्षा, अपरिचित, अचानक परिवर्तन'],
  Ketu: ['Ketu', 'केतु', 'Ketu', 'Ke', 'के', '#b99a86', 'Detachment, insight, letting go', 'वैराग्य, अंतर्दृष्टि, त्याग'],
}
for (const k in PLANETS) {
  const [en, hi, sa, short, shortHi, color, note, noteHi] = PLANETS[k]
  PLANETS[k] = { en, hi, sa, short, shortHi, color, tint: `var(--graha-${k}, ${color})`, note, noteHi } // tint follows the theme, color is fixed
}

export const NAKSHATRAS = [
  ['Ashwini', 'अश्विनी', 'Speed, healing and beginnings'], ['Bharani', 'भरणी', 'Transformation and responsibility'], ['Krittika', 'कृत्तिका', 'Purification and determination'],
  ['Rohini', 'रोहिणी', 'Growth, beauty and creativity'], ['Mrigashira', 'मृगशिरा', 'Curiosity and exploration'], ['Ardra', 'आर्द्रा', 'Storm, release and renewal'],
  ['Punarvasu', 'पुनर्वसु', 'Return, renewal and optimism'], ['Pushya', 'पुष्य', 'Nourishment and wisdom'], ['Ashlesha', 'आश्लेषा', 'Intuition and depth'],
  ['Magha', 'मघा', 'Legacy and lineage'], ['Purva Phalguni', 'पूर्वा फाल्गुनी', 'Pleasure and creativity'], ['Uttara Phalguni', 'उत्तरा फाल्गुनी', 'Patience and partnership'],
  ['Hasta', 'हस्त', 'Skill and craftsmanship'], ['Chitra', 'चित्रा', 'Artistry and design'], ['Swati', 'स्वाति', 'Freedom and adaptability'],
  ['Vishakha', 'विशाखा', 'Purpose and ambition'], ['Anuradha', 'अनुराधा', 'Devotion and friendship'], ['Jyeshtha', 'ज्येष्ठा', 'Seniority and protection'],
  ['Mula', 'मूल', 'Roots and deep inquiry'], ['Purva Ashadha', 'पूर्वाषाढ़ा', 'Conviction and momentum'], ['Uttara Ashadha', 'उत्तराषाढ़ा', 'Integrity and lasting victory'],
  ['Shravana', 'श्रवण', 'Listening and learning'], ['Dhanishta', 'धनिष्ठा', 'Rhythm and prosperity'], ['Shatabhisha', 'शतभिषा', 'Healing and mystery'],
  ['Purva Bhadrapada', 'पूर्वा भाद्रपद', 'Intensity and vision'], ['Uttara Bhadrapada', 'उत्तरा भाद्रपद', 'Depth and compassion'], ['Revati', 'रेवती', 'Safe passage and completion'],
].map(([en, hi, note], i) => ({ en, hi, note, lord: ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'][i % 9] }))

export const HOUSES = [
  ['Self, body, how you begin', 'स्वयं, शरीर, स्वभाव'], ['Money, speech, family of birth', 'धन, वाणी, कुटुंब'], ['Courage, siblings, own effort', 'पराक्रम, भाई-बहन'], ['Home, mother, inner peace', 'घर, माता, सुख'],
  ['Children, creativity, study', 'संतान, विद्या, रचना'], ['Health routines, debts, rivals', 'रोग, ऋण, शत्रु'], ['Marriage and partnerships', 'विवाह, साझेदारी'], ['Change, inheritance, research', 'परिवर्तन, विरासत, शोध'],
  ['Dharma, teachers, fortune', 'धर्म, गुरु, भाग्य'], ['Career, status, public work', 'कर्म, पद, व्यवसाय'], ['Gains, friends, networks', 'लाभ, मित्र'], ['Rest, distance, letting go', 'व्यय, विदेश, मोक्ष'],
].map(([note, noteHi]) => ({ note, noteHi }))

export const name = (o, lang) => (lang === 'hi' ? o.hi : o.en)

/** Lahiri ayanamsa in degrees; same formula as the server's engine. */
export const lahiri = (date) => { const T = (date.getTime() / 864e5 - 10957.5) / 36525; return 23.857092 + (5028.796195 * T + 1.1054348 * T * T) / 3600 }
