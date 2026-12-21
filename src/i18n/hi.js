// Everything the game says in Hindi. See en.js for how messages work.
//
// - The player is always तुम, never आप.
// - Hindi verbs change with a person's gender, so the player is never the
//   subject of one that does: "साइकिल ने टक्कर मार दी", not "तुम गिर गए".
// - Lists are as long as the English ones, and line 3 here is the Hindi version
//   of line 3 there: the same joke, not the same words.
// - Names of bhawans and buildings, MGCL and digits stay as they are.
export default {
  'race.start': 'दो खिलाड़ियों की दौड़',
  'race.unavailable': 'दौड़ लोड नहीं हुई। फिर कोशिश करें।',
  'race.win': 'खिलाड़ी {number} जीते!',
  'race.draw': 'दौड़ बराबर रही।',
  'race.hit': 'खिलाड़ी {number} को टक्कर लगी।',
  'race.snack': 'खिलाड़ी {number}। {message}',

  'hit.cycle': [
    'साइकिल ने ठोक दिया। घंटी? वो क्या होती है?',
    'फ़ुल स्पीड साइकिल, और चलाने वाला फ़ोन पर।',
    'न ब्रेक, न लाइट, फिर भी साइकिल। क्लासिक।',
    'लैब टेस्ट के लिए लेट एक सीनियर साइकिल समेत ऊपर से निकल गया।',
  ],
  'hit.rickshaw': [
    'ई-रिक्शा ने चपटा कर दिया।',
    'ई-रिक्शा में वैसे भी जगह नहीं थी।',
    'ई-रिक्शा स्टेशन जा रहा था। तुम उसका स्टॉप नहीं हो।',
    'चार सीट, सात सवारी, और नीचे तुम।',
    'ई-रिक्शा वाले अंकल ने एक बार हॉर्न दिया था। वही चेतावनी थी।',
  ],
  'hit.buggy': [
    'कैंपस की ई-बग्गी। इतनी लंबी, इतनी धीमी, फिर भी टक्कर।',
    'ई-बग्गी ऊपर से निकल गई। मेहमानों ने फ़ोटो भी ली।',
    'ई-बग्गी का कैंपस टूर। अब तुम भी दर्शनीय स्थल हो।',
  ],
  'hit.scooter': [
    'स्कूटर पर प्रोफ़ेसर। रुकने का सवाल ही सिलेबस से बाहर था।',
    'स्कूटर पर प्रोफ़ेसर। अटेंडेंस भी लगी, टक्कर भी।',
    'स्कूटर पर प्रोफ़ेसर, वाइवा के लिए पहले से लेट।',
  ],
  'hit.delivery': [
    'डिलीवरी वाले भैया जल्दी में थे। डिनर किसी और का है।',
    'फ़ूड डिलीवरी ने उड़ा दिया। ऑर्डर तुम्हारा था भी नहीं।',
    'डिलीवरी वाले भैया के पास दस मिनट थे। तुम्हारे पास एक भी नहीं।',
  ],
  'hit.dog': [
    'कुत्ते साइकिल के पीछे थे। बीच में कौन? तुम।',
    'कुत्तों की गश्त चल रही थी। इलाक़ा उनका, हार तुम्हारी।',
    'रात 9 बजे के बाद यह सड़क कुत्तों की है। फ़ैसला उन्हीं का है।',
  ],
  'hit.dogAsleep': [
    'सोते कुत्ते पर पैर पड़ गया। बहुत ग़लत आइडिया।',
    'सोते कुत्ते को कभी मत जगाओ।',
    'कुत्ता सो रहा था। अब पूरी टोली जाग रही है।',
  ],
  'hit.jogger': [
    'LBS का जॉगर टकराया और रफ़्तार तक कम नहीं की।',
    'LBS पर रात 9 बजे वाली वॉकिंग मंडली से टक्कर।',
    'इंटर-भवन रेस की तैयारी चल रही थी। पहली बाधा: तुम।',
  ],
  'hit.monkey': [
    'बंदर तुम्हारा ID कार्ड लेकर भाग गया।',
    'बंदर चिप्स भी ले गया और इज़्ज़त भी।',
    'बंदर ने फ़ोन छीन लिया। अब वह MGCL की छत पर है।',
  ],
  'hit.crowd': [
    'Thomso की भीड़ बहा ले गई।',
    'साउंडचेक पर नाचती टोली से सीधी टक्कर।',
    'Thomso की भीड़ उल्टी तरफ़ जा रही थी। अब तुम भी उसी तरफ़ हो।',
  ],
  back: 'वापस {place} से शुरू।',

  'bump.tree': [
    'यह पेड़ है। तुमसे पहले से यहाँ है और कहीं नहीं जा रहा।',
    'पेड़ से टक्कर। पेड़ बिल्कुल ठीक है।',
    'पेड़ रास्ता नहीं देते। बग़ल से निकलो।',
    'ये पेड़ तब से हैं जब कैंपस में Wi-Fi भी नहीं था।',
  ],
  'bump.apj': [
    'यह APJ block है। लेक्चर अंदर होते हैं, आर-पार नहीं।',
    'APJ block में दरवाज़ा भी है। तुम्हें दीवार मिली।',
  ],
  'bump.gargi': [
    'यह Gargi block है। घूमकर जाओ, आर-पार नहीं।',
    'Gargi block बरसों से खड़ा है। जीत उसी की होगी।',
  ],
  'bump.mgcl': [
    'यह MGCL है। लाइब्रेरी में पीछे का दरवाज़ा नहीं है।',
    'MGCL में शांति रखो। दीवार भी वही कर रही है।',
  ],
  'bump.thomason': [
    'Main Building ज़माने से यहीं है। तुम्हारे लिए नहीं हटेगी।',
    'यह Main Building है। घूमकर जाओ, घड़ी चल रही है।',
  ],

  closed: [
    'मेस अभी-अभी बंद हुई। कैंटीन खुली है। चलते रहो।',
    'मेस के दरवाज़े बंद। अब कैंटीन की Maggi ही सहारा है।',
    'मेस तो गई। बग़ल की कैंटीन में कड़ाही अभी गरम है।',
  ],

  outOfLives: 'सारी जानें ख़त्म',
  reached: 'सफ़र दिन {day} तक चला, {score} पॉइंट के साथ।',
  best: 'बेस्ट: {best}।',
  newBest: 'नया बेस्ट!',
  again: 'फिर से दौड़ो',
  stopped: 'खेल रुका है',
  stoppedText: 'मेस की घड़ी भी रुकी है।',
  resume: 'आगे चलो',

  banner: 'दिन {day}: {bhawan} मेस',
  bannerNight: 'दिन {day}: {bhawan} मेस। {night}',
  sooner: 'आज से मेस {seconds} सेकंड में बंद होगी।',
  'night.rain': 'बारिश हो रही है।',
  'night.powercut': 'बिजली चली गई।',
  'night.thomso': 'आज Thomso की रात है।',
  'night.fog': 'कोहरा छा गया है।',
  'night.storm': 'आँधी-तूफ़ान आया है।',
  'night.morning': 'नाश्ते की दौड़!',
  'joke.storm': [
    'और कपड़े अब भी छत पर सूख रहे हैं।',
    'छाता कमरे में है। एकदम सूखा और सुरक्षित।',
    'पहली बूँद से पहले ही Wi-Fi चला गया।',
  ],

  rush: 'रफ़्तार x{mult}!',
  rushMax: 'x{mult} मैक्स',
  points: '+{points}',
  samosa: 'समोसा! +{points}',
  chai: 'चाय! थोड़ा और समय',
  chaiLate: 'चाय!',
  life: '+1 जान',

  dailyResult: 'Cross to the Mess · {date}\nदिन {day} · {score} पॉइंट\n{meals}',
  'meal.mess': '🍛 मेस',
  'meal.canteen': '🍜 कैंटीन',
  noCrossings: 'एक बार भी मेस तक पहुँचना नहीं हुआ।',
  copy: 'रिज़ल्ट कॉपी करो',
  copied: 'कॉपी हो गया',
  copyFailed: 'कॉपी नहीं हुआ। ख़ुद चुनकर कॉपी करो।',

  'start.click': 'दौड़ शुरू करने के लिए बोर्ड पर क्लिक करो, या Tab से बोर्ड चुनकर कोई ऐरो की दबाओ',
  'start.keys': 'दौड़ शुरू करने के लिए कोई ऐरो की दबाओ',
  'start.touch': 'दौड़ शुरू करने के लिए स्वाइप या टैप करो',

  'place.mess': 'मेस',
  'place.lhc': 'LHC',
  'place.apj': 'APJ block',
  'place.gargi': 'Gargi block',
  'place.mgcl': 'MGCL',
  'place.thomason': 'Main Building',
  'place.road': 'मेन रोड',
  'place.lbs': 'LBS ground',
  'place.gate': 'भवन का गेट',

  'sign.mess': '{bhawan} मेस',
  'sign.closed': 'बंद',
  'sign.canteen': 'कैंटीन',

  closes: 'मेस {left}s में बंद',
  shut: 'मेस बंद: कैंटीन',

  'eat.mess': '{menu}!',
  'eat.canteen': 'चलो, {menu} ही सही।',
  yum: 'वाह!',

  'menu.rajma chawal': 'राजमा चावल',
  'menu.paneer butter masala': 'पनीर बटर मसाला',
  'menu.aloo paratha': 'आलू पराठा',
  'menu.chole bhature': 'छोले भटूरे',
  'menu.kadhi chawal': 'कढ़ी चावल',
  'menu.egg curry': 'अंडा करी',
  'menu.dal makhani': 'दाल मखनी',
  'menu.veg biryani': 'वेज बिरयानी',
  'menu.pav bhaji': 'पाव भाजी',
  'menu.malai kofta': 'मलाई कोफ़्ता',
  'menu.gulab jamun': 'गुलाब जामुन',
  'menu.kheer': 'खीर',
  'menu.Maggi': 'Maggi',
  'menu.bread omelette': 'ब्रेड ऑमलेट',
  'menu.cheese Maggi': 'चीज़ Maggi',
  'menu.aloo paratha and chai': 'आलू पराठा और चाय',
  'menu.cold coffee and a sandwich': 'कोल्ड कॉफ़ी और सैंडविच',

  'label.board':
    'रात में कैंपस। नीचे से ऊपर मेस तक जाओ। गाड़ियों, जॉगर, कुत्तों और बंदरों से बचो। इमारतों के बग़ल से निकलो।',
  'label.time': 'समय',
  'label.pause': 'रोको',
  'label.mute': 'आवाज़ बंद करो',
  'label.unmute': 'आवाज़ चालू करो',
  'label.score': 'स्कोर',
  'label.lives': '{lives} जानें बाक़ी',

  'say.countdown': '{seconds} सेकंड में खेल आगे बढ़ेगा।',
  'say.resume': 'चलो! खेल फिर शुरू।',
  'say.soon': '{seconds} सेकंड बाक़ी।',
  'say.samosa': 'समोसा।',
  'say.chai': 'चाय।',
  'say.life': 'एक और जान।',
  'say.points': '{points} पॉइंट।',
  'say.seconds': '{seconds} सेकंड और।',
  'say.lives': '{lives} जानें।',
  'say.mess': 'मेस आ गई। डिनर: {menu}।',
  'say.canteen': 'कैंटीन आ गई। डिनर: {menu}।',
  'say.day': 'दिन {day}। {bhawan} मेस।',
  'say.closes': '{closesAt} सेकंड।',
  'say.closesSooner': 'अब सिर्फ़ {closesAt} सेकंड।',
};
