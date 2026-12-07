/**
 * plainreading.js — "Your Kundli in Plain Words" (Addition 7).
 *
 * Generates a beginner-friendly reading ENTIRELY from the chart's own
 * computed facts: every sentence is keyed to an actual placement
 * (sign / house / lord / dignity / dasha lord), and every block ends
 * with a "Why does it say this?" line naming the exact fact used.
 * Framing is always classical-association language — no predictions,
 * no promises. Full EN + Hindi (Devanagari) parity.
 */
import { SIGNS, NAKSHATRAS } from "./kundli.js";
import { dignityOf } from "./features.js";
import remediesData from "./remedies.json" with { type: "json" };

export const SIGN_HI = ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुंभ", "मीन"];
export const PLANET_HI = ["सूर्य", "चंद्र", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "राहु", "केतु"];
export const NAK_HI = ["अश्विनी", "भरणी", "कृत्तिका", "रोहिणी", "मृगशिरा", "आर्द्रा", "पुनर्वसु", "पुष्य", "आश्लेषा", "मघा", "पूर्वा फाल्गुनी", "उत्तरा फाल्गुनी", "हस्त", "चित्रा", "स्वाति", "विशाखा", "अनुराधा", "ज्येष्ठा", "मूल", "पूर्वाषाढ़ा", "उत्तराषाढ़ा", "श्रवण", "धनिष्ठा", "शतभिषा", "पूर्वा भाद्रपदा", "उत्तरा भाद्रपदा", "रेवती"];
const LORDS = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4]; // sign -> ruling planet index
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

const fmtD = (iso, lang) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return lang === "hi" ? `${d} ${MONTHS_HI[m - 1]} ${y}` : `${d} ${MONTHS_EN[m - 1]} ${y}`;
};

/* Moon-sign profiles: [nature + emotional style, what recharges / drains] */
const MOON_PROFILE = [
  { en: ["Your feelings move fast and you like to act on them quickly. You are direct — people usually know where they stand with you.", "New starts and physical activity recharge you; waiting and slow routines drain you."],
    hi: ["आपकी भावनाएँ तेज़ी से बदलती हैं और आप उन पर तुरंत कदम उठाना पसंद करते हैं। आप सीधे स्वभाव के हैं — लोग आमतौर पर जानते हैं कि आप क्या सोचते हैं।", "नई शुरुआत और शारीरिक गतिविधि आपको ऊर्जा देती है; इंतज़ार और धीमी दिनचर्या आपको थका देती है।"] },
  { en: ["You like life steady and comfortable, and you change your mind slowly. Good food, music and familiar places settle you.", "Routine and savings recharge you; sudden change and money stress drain you."],
    hi: ["आपको जीवन स्थिर और आरामदायक पसंद है, और आप अपना मन धीरे-धीरे बदलते हैं। अच्छा खाना, संगीत और जानी-पहचानी जगहें आपको शांत करती हैं।", "नियमित दिनचर्या और बचत आपको ऊर्जा देती है; अचानक बदलाव और पैसे का तनाव आपको थका देता है।"] },
  { en: ["Your mind is curious and restless in a good way — you love learning, talking and variety. You feel feelings through thinking about them.", "Conversation and new information recharge you; boredom and silence drain you."],
    hi: ["आपका मन जिज्ञासु और चंचल है — आपको सीखना, बातें करना और विविधता पसंद है। आप भावनाओं को सोच-समझकर महसूस करते हैं।", "बातचीत और नई जानकारी आपको ऊर्जा देती है; बोरियत और ख़ामोशी आपको थका देती है।"] },
  { en: ["Home and family sit at the centre of your feelings. You remember kindnesses for years, and you protect the people you love.", "Time at home and with family recharges you; feeling unsafe or far from your people drains you."],
    hi: ["घर और परिवार आपकी भावनाओं के केंद्र में हैं। आप अच्छाई को वर्षों याद रखते हैं और अपनों की रक्षा करते हैं।", "घर और परिवार के साथ समय आपको ऊर्जा देता है; असुरक्षा या अपनों से दूरी आपको थका देती है।"] },
  { en: ["You feel things warmly and openly, and you like to be appreciated for what you do. Pride matters to you — so does generosity.", "Praise, celebration and creative work recharge you; being ignored or treated as ordinary drains you."],
    hi: ["आप भावनाएँ गर्मजोशी से और खुलकर महसूस करते हैं, और अपने काम की सराहना आपको पसंद है। स्वाभिमान आपके लिए मायने रखता है — उदारता भी।", "प्रशंसा, उत्सव और रचनात्मक काम आपको ऊर्जा देते हैं; नज़रअंदाज़ होना या साधारण समझा जाना आपको थका देता है।"] },
  { en: ["You notice details that others miss, and you feel better when things are in order. You show love by helping and fixing.", "A tidy space, good health habits and useful work recharge you; mess, disorder and feeling unwell drain you."],
    hi: ["आप वे छोटी-छोटी बातें देख लेते हैं जो दूसरे छोड़ देते हैं, और व्यवस्था होने पर आपको अच्छा लगता है। आप मदद और सुधार करके प्रेम जताते हैं।", "साफ़-सुथरी जगह, अच्छी सेहत-आदतें और उपयोगी काम आपको ऊर्जा देते हैं; अव्यवस्था और अस्वस्थता आपको थका देती है।"] },
  { en: ["You look for balance in everything and dislike one-sided decisions. Company suits you — you think best while talking things through.", "Harmony, beauty and good company recharge you; conflict and unfairness drain you."],
    hi: ["आप हर चीज़ में संतुलन खोजते हैं और एकतरफ़ा फ़ैसले पसंद नहीं करते। संगति आपको भाती है — बात करके आप सबसे अच्छा सोचते हैं।", "सामंजस्य, सुंदरता और अच्छी संगति आपको ऊर्जा देती है; झगड़ा और अन्याय आपको थका देता है।"] },
  { en: ["Your feelings run deep, even when your face stays calm. You trust slowly, but once you trust, you are fully loyal.", "Privacy, honesty and deep one-to-one bonds recharge you; betrayal and shallow talk drain you."],
    hi: ["आपकी भावनाएँ गहरी होती हैं, भले ही चेहरा शांत रहे। आप धीरे-धीरे भरोसा करते हैं, पर एक बार भरोसा हो जाए तो पूरी तरह वफ़ादार रहते हैं।", "निजता, ईमानदारी और गहरे रिश्ते आपको ऊर्जा देते हैं; धोखा और हल्की बातें आपको थका देती हैं।"] },
  { en: ["You need space, movement and honest talk. Rules that make no sense irritate you; big questions excite you.", "Travel, learning and open spaces recharge you; being controlled or stuck in one place drains you."],
    hi: ["आपको खुलापन, घूमना-फिरना और साफ़ बात पसंद है। बेमतलब नियम आपको खिझाते हैं; बड़े सवाल आपको उत्साहित करते हैं।", "यात्रा, सीखना और खुली जगहें आपको ऊर्जा देती हैं; नियंत्रण या एक जगह बँध जाना आपको थका देता है।"] },
  { en: ["You take feelings seriously and prefer to show them through work. You respect time, effort and people who keep their word.", "Achievement and a clear plan recharge you; wasted time and broken promises drain you."],
    hi: ["आप भावनाओं को गंभीरता से लेते हैं और उन्हें काम के ज़रिए दिखाना पसंद करते हैं। आप समय, मेहनत और वचन निभाने वालों का सम्मान करते हैं।", "उपलब्धि और स्पष्ट योजना आपको ऊर्जा देती है; बर्बाद समय और टूटे वादे आपको थका देते हैं।"] },
  { en: ["You think about the group, not just yourself, and you like ideas that are a little unusual. Friends matter a lot to you.", "Friends, causes and new ideas recharge you; narrow thinking and loneliness drain you."],
    hi: ["आप सिर्फ़ अपने बारे में नहीं, समूह के बारे में सोचते हैं, और थोड़े अलग विचार आपको पसंद हैं। दोस्त आपके लिए बहुत मायने रखते हैं।", "दोस्त, सामाजिक कार्य और नए विचार आपको ऊर्जा देते हैं; संकीर्ण सोच और अकेलापन आपको थका देता है।"] },
  { en: ["You feel other people's moods quickly and need quiet time to clear your own head. Imagination and kindness come naturally to you.", "Music, water, rest and prayer or meditation recharge you; noise, crowds and others' tension drain you."],
    hi: ["आप दूसरों के मन की हालत जल्दी भाँप लेते हैं और अपना मन साफ़ रखने के लिए शांत समय चाहिए। कल्पना और दयालुता आपमें स्वाभाविक है।", "संगीत, पानी, आराम और प्रार्थना या ध्यान आपको ऊर्जा देते हैं; शोर, भीड़ और दूसरों का तनाव आपको थका देता है।"] },
];

/* Lagna personality lines */
const LAGNA_LINE = [
  { en: "You meet life head-on: quick to start, honest in speech, and happier moving than waiting.", hi: "आप जीवन का सामना सीधे करते हैं: शुरुआत में तेज़, बात में साफ़, और इंतज़ार से ज़्यादा حرکت में खुश।" },
  { en: "You come across as calm and dependable. People trust your steady pace and your practical sense.", hi: "आप शांत और भरोसेमंद लगते हैं। लोग आपकी स्थिर गति और व्यावहारिक समझ पर भरोसा करते हैं।" },
  { en: "You come across as bright and curious. Talking, learning and juggling two things at once feel natural.", hi: "आप तेज़ और जिज्ञासु लगते हैं। बात करना, सीखना और एक साथ दो काम संभालना आपको स्वाभाविक लगता है।" },
  { en: "You come across as gentle and caring. Home, roots and family feeling shape most of your choices.", hi: "आप कोमल और देखभाल करने वाले लगते हैं। घर, जड़ें और परिवार की भावना आपके अधिकतर फ़ैसलों को आकार देती है।" },
  { en: "You come across as confident and warm. You like to lead, and you carry yourself with natural pride.", hi: "आप आत्मविश्वासी और गर्मजोश लगते हैं। आपको नेतृत्व पसंद है और आप स्वाभाविक गर्व के साथ रहते हैं।" },
  { en: "You come across as neat, careful and helpful. You earn trust by doing small things correctly.", hi: "आप साफ़-सुथरे, सावधान और मददगार लगते हैं। छोटी बातें सही करके आप भरोसा कमाते हैं।" },
  { en: "You come across as fair, polite and balanced. You dislike extremes and try to keep everyone comfortable.", hi: "आप न्यायप्रिय, विनम्र और संतुलित लगते हैं। आपको अतिवाद पसंद नहीं और आप सबको सहज रखने की कोशिश करते हैं।" },
  { en: "You come across as intense and private. You say less than you know, and people sense depth in you.", hi: "आप गंभीर और निजी स्वभाव के लगते हैं। आप जानते उससे कम कहते हैं, और लोग आपमें गहराई महसूस करते हैं।" },
  { en: "You come across as open, frank and optimistic. You enjoy teaching, travelling and big ideas.", hi: "आप खुले, साफ़गो और आशावादी लगते हैं। आपको सिखाना, यात्रा और बड़े विचार पसंद हैं।" },
  { en: "You come across as serious, patient and hard-working. You build slowly, but what you build lasts.", hi: "आप गंभीर, धैर्यवान और मेहनती लगते हैं। आप धीरे-धीरे बनाते हैं, पर जो बनाते हैं वह टिकता है।" },
  { en: "You come across as friendly and original. You think ahead of the group and value your independence.", hi: "आप मिलनसार और मौलिक लगते हैं। आप समूह से आगे सोचते हैं और अपनी स्वतंत्रता को महत्व देते हैं।" },
  { en: "You come across as soft-spoken and dreamy. Compassion shows in your face before your words.", hi: "आप मृदुभाषी और कल्पनाशील लगते हैं। शब्दों से पहले आपके चेहरे पर करुणा दिखती है।" },
];

/* Plain glosses of the 12 houses */
export const HOUSE_PLAIN = [
  { en: "your self, body and overall direction", hi: "आप स्वयं, शरीर और जीवन की दिशा" },
  { en: "money, food, family and savings", hi: "पैसा, भोजन, परिवार और बचत" },
  { en: "courage, effort, siblings and short trips", hi: "साहस, प्रयास, भाई-बहन और छोटी यात्राएँ" },
  { en: "home, mother, land and inner peace", hi: "घर, माँ, ज़मीन और मन की शांति" },
  { en: "children, learning, creativity and past merit", hi: "संतान, विद्या, रचनात्मकता और पूर्व पुण्य" },
  { en: "daily work, health habits, debts and rivals", hi: "रोज़ का काम, सेहत की आदतें, कर्ज़ और प्रतिद्वंद्वी" },
  { en: "marriage, partners and business partnerships", hi: "विवाह, जीवनसाथी और साझेदारी" },
  { en: "sudden changes, joint money and hidden matters", hi: "अचानक बदलाव, साझा धन और गुप्त बातें" },
  { en: "luck, teachers, father, dharma and long journeys", hi: "भाग्य, गुरु, पिता, धर्म और लंबी यात्राएँ" },
  { en: "career, public work and reputation", hi: "करियर, सार्वजनिक काम और प्रतिष्ठा" },
  { en: "income, gains, elder siblings and big wishes", hi: "आय, लाभ, बड़े भाई-बहन और बड़ी इच्छाएँ" },
  { en: "spending, rest, foreign lands and letting go", hi: "खर्च, विश्राम, विदेश और त्याग" },
];

/* What each graha stands for, in plain words */
export const PLANET_ROLE = [
  { en: "authority, confidence and the father-principle", hi: "अधिकार, आत्मविश्वास और पिता-तत्व" },
  { en: "the mind, feelings and the mother-principle", hi: "मन, भावनाएँ और माँ-तत्व" },
  { en: "energy, courage and drive", hi: "ऊर्जा, साहस और जोश" },
  { en: "thinking, speech, study and business sense", hi: "सोच, वाणी, अध्ययन और व्यापार-बुद्धि" },
  { en: "wisdom, guidance, teachers and dharma", hi: "ज्ञान, मार्गदर्शन, गुरु और धर्म" },
  { en: "love, comfort, beauty and relationships", hi: "प्रेम, सुख, सुंदरता और रिश्ते" },
  { en: "hard work, patience, discipline and time", hi: "मेहनत, धैर्य, अनुशासन और समय" },
  { en: "ambition, foreign links and sudden rises", hi: "महत्वाकांक्षा, विदेशी संपर्क और अचानक उन्नति" },
  { en: "detachment, research and spiritual seeking", hi: "वैराग्य, शोध और आध्यात्मिक खोज" },
];

/* Short Hindi remedy lines (classical mantra / dana / vrat only) */
const REMEDY_HI = {
  Sun: "रविवार को गेहूँ या गुड़ का दान और 'ॐ सूर्याय नमः' का जप परंपरागत है।",
  Moon: "सोमवार को सफ़ेद चावल या दूध का दान और 'ॐ चंद्राय नमः' का जप परंपरागत है।",
  Mars: "मंगलवार को मसूर दाल या गुड़ का दान और 'ॐ मंगलाय नमः' का जप परंपरागत है।",
  Mercury: "बुधवार को हरी मूँग दाल या हरे वस्त्र का दान और 'ॐ बुधाय नमः' का जप परंपरागत है।",
  Jupiter: "गुरुवार को चना दाल, हल्दी या पीले वस्त्र का दान और 'ॐ बृहस्पतये नमः' का जप परंपरागत है।",
  Venus: "शुक्रवार को सफ़ेद चावल, चीनी या सफ़ेद वस्त्र का दान और 'ॐ शुक्राय नमः' का जप परंपरागत है।",
  Saturn: "शनिवार को तिल, सरसों का तेल या काले वस्त्र का दान और 'ॐ शं शनिचराय नमः' का जप परंपरागत है।",
  Rahu: "शनिवार को नारियल या काले/नीले वस्त्र का दान परंपरागत है।",
  Ketu: "मंगलवार या शनिवार को कंबल या तिल का दान परंपरागत है।",
};

const DIGNITY_PLAIN = {
  "Exalted (Uchcha)": { en: "sitting in a very strong seat (uchcha, exalted)", hi: "बहुत मज़बूत स्थान पर बैठा है (उच्च, exalted)" },
  "Debilitated (Neecha)": { en: "sitting in a weak seat (neecha, debilitated), so its topics need extra care", hi: "कमज़ोर स्थान पर बैठा है (नीच, debilitated), इसलिए इसके विषयों पर अतिरिक्त ध्यान चाहिए" },
  "Mooltrikona": { en: "sitting in one of its favourite seats (mooltrikona)", hi: "अपने प्रिय स्थानों में से एक पर बैठा है (मूलत्रिकोण)" },
  "Own sign (Swakshetra)": { en: "sitting in its own home sign", hi: "अपनी ही राशि में बैठा है" },
};

export function buildReading(chart, adv, lang = "en") {
  const hi = lang === "hi";
  const L = (en, hiText) => (hi ? hiText : en);
  const signN = (i) => (hi ? SIGN_HI[i] : SIGNS[i]);
  const planetN = (i) => (hi ? PLANET_HI[i] : ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"][i]);
  const graha = (name) => chart.grahas.find((g) => g.name === name);
  const idxOf = (name) => chart.grahas.findIndex((g) => g.name === name);
  const houseOf = (g) => ((g.sign - chart.lagna.sign + 12) % 12) + 1;
  const lordGrahaOfHouse = (h) => chart.grahas[LORDS[(chart.lagna.sign + h - 1) % 12]];
  const occupants = (h) => chart.grahas.filter((g) => houseOf(g) === h);
  const houseTxt = (h) => HOUSE_PLAIN[h - 1][hi ? "hi" : "en"];
  const dignity = dignityOf(chart);
  const digTxt = (name) => {
    const d = dignity[idxOf(name)];
    return d && DIGNITY_PLAIN[d.label] ? DIGNITY_PLAIN[d.label][hi ? "hi" : "en"] : null;
  };

  const moon = graha("Moon"), mercury = graha("Mercury"), venus = graha("Venus");
  const blocks = [];

  /* 1 — Rashi (Moon sign) */
  {
    const prof = MOON_PROFILE[moon.sign][hi ? "hi" : "en"];
    const paras = [
      L(`Your Janma Rashi (your Moon sign — the sign the Moon was in at your birth) is ${signN(moon.sign)}. In the classical reading, the Moon shows your mind and feelings, so this sign colours how you feel things first, before you think about them.`,
        `आपकी जन्म राशि (आपकी चंद्र राशि — जन्म के समय चंद्र जिस राशि में था) ${signN(moon.sign)} है। शास्त्रीय व्याख्या में चंद्र मन और भावनाओं को दिखाता है, इसलिए यह राशि बताती है कि आप किसी बात को सोचने से पहले महसूस कैसे करते हैं।`),
      prof[0], prof[1],
    ];
    paras[0] += L(` Your birth star (Nakshatra — the Moon's star) is ${hi ? NAK_HI[moon.nakshatra.index] : NAKSHATRAS[moon.nakshatra.index]}, Pada (quarter) ${moon.nakshatra.pada}. Tradition links this star with your in-built rhythm — the dasha (life-period) clock of your chart starts from here.`,
      ` आपका जन्म नक्षत्र (चंद्र का तारा) ${NAK_HI[moon.nakshatra.index]} है, पाद (चौथाई भाग) ${moon.nakshatra.pada}। परंपरा इस तारे को आपकी जन्मजात लय से जोड़ती है — आपकी कुंडली की दशा (जीवन-अवधि) घड़ी यहीं से शुरू होती है।`);
    if (moon.boundaryDist < 1) paras.push(L(
      `An honest note: your Moon sits very close to the edge of ${signN(moon.sign)}. A birth time different by a few minutes could place it in the next sign, so read that sign's profile too — this is the Sandhi (edge) warning your chart also shows.`,
      `एक ईमानदार नोट: आपका चंद्र ${signN(moon.sign)} राशि के किनारे के बहुत पास है। जन्म-समय में कुछ मिनट का अंतर इसे अगली राशि में रख सकता है, इसलिए उस राशि का वर्णन भी पढ़ें — यही संधि (किनारा) चेतावनी आपकी कुंडली में भी दिखती है।`));
    blocks.push({ id: "rashi", title: L("What your Moon sign says about you", "तुम्हारी राशि क्या कहती है"), paras,
      why: L(`Moon in ${SIGNS[moon.sign]} at ${moon.degree.toFixed(2)}°, Nakshatra ${NAKSHATRAS[moon.nakshatra.index]} Pada ${moon.nakshatra.pada}.`,
             `चंद्र ${SIGN_HI[moon.sign]} में ${moon.degree.toFixed(2)}° पर, नक्षत्र ${NAK_HI[moon.nakshatra.index]} पाद ${moon.nakshatra.pada}।`) });
  }

  /* 2 — Swabhav (Lagna + lord) */
  {
    const lord = lordGrahaOfHouse(1);
    const paras = [
      L(`Your Lagna (the sign rising on the eastern horizon at your birth — it shapes your body, outlook and first impression) is ${signN(chart.lagna.sign)}.`,
        `आपका लग्न (जन्म के समय पूर्वी क्षितिज पर उगती राशि — यह शरीर, दृष्टिकोण और पहली छाप को आकार देती है) ${signN(chart.lagna.sign)} है।`),
      LAGNA_LINE[chart.lagna.sign][hi ? "hi" : "en"],
      L(`The ruler of your Lagna is ${planetN(idxOf(lord.name))}, and it sits in your ${houseOf(lord)} house (${houseTxt(houseOf(lord))}), in ${signN(lord.sign)}. Tradition reads this as the direction your energy naturally flows — much of your life effort gathers around that house's topics.`,
        `आपके लग्न का स्वामी ${planetN(idxOf(lord.name))} है, और वह आपके ${houseOf(lord)}वें भाव (${houseTxt(houseOf(lord))}) में, ${signN(lord.sign)} राशि में बैठा है। परंपरा इसे आपकी ऊर्जा की स्वाभाविक दिशा मानती है — जीवन का बहुत सा प्रयास उसी भाव के विषयों के आसपास इकट्ठा होता है।`),
    ];
    const lagBd = Math.min(chart.lagna.degree, 30 - chart.lagna.degree);
    if (lagBd < 1) paras.push(L(
      `An honest note: your Lagna is very close to a sign edge (Sandhi). A few minutes' difference in birth time could change the Lagna sign, so treat this block as less certain than the rest.`,
      `एक ईमानदार नोट: आपका लग्न राशि के किनारे (संधि) के बहुत पास है। जन्म-समय में कुछ मिनट का अंतर लग्न राशि बदल सकता है, इसलिए इस भाग को बाक़ी की तुलना में कम निश्चित मानें।`));
    blocks.push({ id: "swabhav", title: L("Your nature (Swabhav)", "आपका स्वभाव"), paras,
      why: L(`Lagna ${SIGNS[chart.lagna.sign]} ${chart.lagna.degree.toFixed(2)}°; Lagna lord ${lord.name} in house ${houseOf(lord)} (${SIGNS[lord.sign]}).`,
             `लग्न ${SIGN_HI[chart.lagna.sign]} ${chart.lagna.degree.toFixed(2)}°; लग्नेश ${planetN(idxOf(lord.name))} भाव ${houseOf(lord)} में (${SIGN_HI[lord.sign]})।`) });
  }

  /* 3 — Soch aur Mann (Moon + Mercury) */
  {
    const dig = digTxt("Mercury");
    const paras = [
      L(`Your Moon sits in your ${houseOf(moon)} house (${houseTxt(houseOf(moon))}), so your feelings keep returning to those topics.`,
        `आपका चंद्र आपके ${houseOf(moon)}वें भाव (${houseTxt(houseOf(moon))}) में है, इसलिए आपकी भावनाएँ बार-बार इन्हीं विषयों की ओर लौटती हैं।`),
      L(`Mercury (Budh — the graha of thinking, speech and calculation) sits in ${signN(mercury.sign)}, in your ${houseOf(mercury)} house (${houseTxt(houseOf(mercury))})${dig ? `, ${dig}` : ""}. Tradition links this placement with how you learn, speak, trade and solve problems — through the topics of that house.`,
        `बुध (सोच, वाणी और हिसाब-किताब का ग्रह) ${signN(mercury.sign)} राशि में, आपके ${houseOf(mercury)}वें भाव (${houseTxt(houseOf(mercury))}) में है${dig ? `, ${dig}` : ""}। परंपरा इस स्थिति को आपके सीखने, बोलने, व्यापार और समस्या सुलझाने के ढंग से जोड़ती है — उस भाव के विषयों के ज़रिए।`),
    ];
    blocks.push({ id: "mann", title: L("Your mind and thinking", "सोच और मन"), paras,
      why: L(`Moon in house ${houseOf(moon)}; Mercury in ${SIGNS[mercury.sign]}, house ${houseOf(mercury)}${dignity[idxOf("Mercury")] && dignity[idxOf("Mercury")].label !== "—" ? `, dignity: ${dignity[idxOf("Mercury")].label}` : ""}.`,
             `चंद्र भाव ${houseOf(moon)} में; बुध ${SIGN_HI[mercury.sign]} में, भाव ${houseOf(mercury)}${dignity[idxOf("Mercury")] && dignity[idxOf("Mercury")].label !== "—" ? `, गरिमा: ${dignity[idxOf("Mercury")].label}` : ""}।`) });
  }

  /* 4 — Kaam-Kaaj aur Paisa */
  {
    const lord10 = lordGrahaOfHouse(10);
    const occ2 = occupants(2), occ11 = occupants(11);
    let strongest = 0;
    for (let p = 1; p <= 6; p++) if (adv.shadbala.rupas[p] > adv.shadbala.rupas[strongest]) strongest = p;
    const sName = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"][strongest];
    const paras = [
      L(`For work, tradition first looks at your 10th house (${houseTxt(10)}). Its ruler ${planetN(idxOf(lord10.name))} sits in your ${houseOf(lord10)} house (${houseTxt(houseOf(lord10))}), in ${signN(lord10.sign)} — so your career path is traditionally tied to that house's topics.`,
        `काम के लिए परंपरा सबसे पहले आपके 10वें भाव (${houseTxt(10)}) को देखती है। इसका स्वामी ${planetN(idxOf(lord10.name))} आपके ${houseOf(lord10)}वें भाव (${houseTxt(houseOf(lord10))}) में, ${signN(lord10.sign)} राशि में बैठा है — इसलिए आपका करियर-पथ परंपरागत रूप से उस भाव के विषयों से जुड़ा माना जाता है।`),
      L(occ2.length || occ11.length
          ? `Money houses have company: ${[...occ2.map((g) => `${planetN(idxOf(g.name))} in the 2nd (money and savings)`), ...occ11.map((g) => `${planetN(idxOf(g.name))} in the 11th (income and gains)`)].join("; ")}. Tradition treats grahas sitting in money houses as active players in your earning and saving story.`
          : `No graha sits in your 2nd (money) or 11th (income) house, so tradition reads your money story mainly through their rulers: the 2nd lord ${planetN(idxOf(lordGrahaOfHouse(2).name))} in house ${houseOf(lordGrahaOfHouse(2))}, and the 11th lord ${planetN(idxOf(lordGrahaOfHouse(11).name))} in house ${houseOf(lordGrahaOfHouse(11))}.`,
        occ2.length || occ11.length
          ? `धन-भावों में ग्रह बैठे हैं: ${[...occ2.map((g) => `${planetN(idxOf(g.name))} दूसरे भाव (पैसा और बचत) में`), ...occ11.map((g) => `${planetN(idxOf(g.name))} 11वें भाव (आय और लाभ) में`)].join("; ")}। परंपरा धन-भावों में बैठे ग्रहों को आपकी कमाई और बचत की कहानी के सक्रिय खिलाड़ी मानती है।`
          : `आपके दूसरे (पैसा) या 11वें (आय) भाव में कोई ग्रह नहीं बैठा, इसलिए परंपरा आपकी धन-कहानी मुख्यतः उनके स्वामियों से पढ़ती है: दूसरे भाव का स्वामी ${planetN(idxOf(lordGrahaOfHouse(2).name))} भाव ${houseOf(lordGrahaOfHouse(2))} में, और 11वें का स्वामी ${planetN(idxOf(lordGrahaOfHouse(11).name))} भाव ${houseOf(lordGrahaOfHouse(11))} में।`),
      L(`Your biggest tool: by Shadbala (the classical strength score), your strongest graha is ${planetN(strongest)} — ${PLANET_ROLE[strongest][hi ? "hi" : "en"]}. Tradition suggests leaning on these strengths in your work.`,
        `आपका सबसे बड़ा साधन: षड्बल (शास्त्रीय शक्ति-अंक) के अनुसार आपका सबसे मज़बूत ग्रह ${planetN(strongest)} है — ${PLANET_ROLE[strongest].hi}। परंपरा कहती है कि काम में इन्हीं शक्तियों का सहारा लें।`),
    ];
    blocks.push({ id: "kaam", title: L("Work and money", "काम-काज और पैसा"), paras,
      why: L(`10th lord ${lord10.name} in house ${houseOf(lord10)}; 2nd house occupants: ${occ2.map((g) => g.name).join(", ") || "none"}; 11th: ${occ11.map((g) => g.name).join(", ") || "none"}; strongest Shadbala: ${sName} ${adv.shadbala.rupas[strongest].toFixed(2)} rupas.`,
             `10वें भाव का स्वामी ${planetN(idxOf(lord10.name))} भाव ${houseOf(lord10)} में; दूसरे भाव में: ${occ2.map((g) => planetN(idxOf(g.name))).join(", ") || "कोई नहीं"}; 11वें में: ${occ11.map((g) => planetN(idxOf(g.name))).join(", ") || "कोई नहीं"}; सबसे मज़बूत षड्बल: ${planetN(strongest)} ${adv.shadbala.rupas[strongest].toFixed(2)} रूप।`) });
  }

  /* 5 — Rishte aur Parivaar */
  {
    const lord7 = lordGrahaOfHouse(7), lord4 = lordGrahaOfHouse(4);
    const paras = [
      L(`For marriage and partnerships, tradition looks at your 7th house (${houseTxt(7)}). Its ruler ${planetN(idxOf(lord7.name))} sits in your ${houseOf(lord7)} house, in ${signN(lord7.sign)}. Venus (Shukra — the graha of love and comfort) sits in ${signN(venus.sign)}, in your ${houseOf(venus)} house (${houseTxt(houseOf(venus))}). Together these are read as the classical backdrop of your close relationships — the areas of life where partners and partnership themes keep appearing.`,
        `विवाह और साझेदारी के लिए परंपरा आपके 7वें भाव (${houseTxt(7)}) को देखती है। इसका स्वामी ${planetN(idxOf(lord7.name))} आपके ${houseOf(lord7)}वें भाव में, ${signN(lord7.sign)} राशि में बैठा है। शुक्र (प्रेम और सुख का ग्रह) ${signN(venus.sign)} राशि में, आपके ${houseOf(venus)}वें भाव (${houseTxt(houseOf(venus))}) में है। इन्हें मिलाकर आपके निकट रिश्तों की शास्त्रीय पृष्ठभूमि पढ़ी जाती है — जीवन के वे क्षेत्र जहाँ साथी और साझेदारी के विषय बार-बार आते हैं।`),
      L(`For home and mother, the 4th house (${houseTxt(4)}) and the Moon are seen. Your 4th lord ${planetN(idxOf(lord4.name))} sits in house ${houseOf(lord4)}, and your Moon is in ${signN(moon.sign)} — tradition links this combination with your sense of home, roots and emotional shelter.`,
        `घर और माँ के लिए चौथा भाव (${houseTxt(4)}) और चंद्र देखे जाते हैं। आपका चतुर्थेश ${planetN(idxOf(lord4.name))} भाव ${houseOf(lord4)} में बैठा है, और आपका चंद्र ${signN(moon.sign)} में है — परंपरा इस योग को आपके घर, जड़ों और भावनात्मक आश्रय की भावना से जोड़ती है।`),
    ];
    blocks.push({ id: "rishte", title: L("Relationships and family", "रिश्ते और परिवार"), paras,
      why: L(`7th lord ${lord7.name} in house ${houseOf(lord7)}; Venus in ${SIGNS[venus.sign]}, house ${houseOf(venus)}; 4th lord ${lord4.name} in house ${houseOf(lord4)}.`,
             `7वें का स्वामी ${planetN(idxOf(lord7.name))} भाव ${houseOf(lord7)} में; शुक्र ${SIGN_HI[venus.sign]} में, भाव ${houseOf(venus)}; चतुर्थेश ${planetN(idxOf(lord4.name))} भाव ${houseOf(lord4)} में।`) });
  }

  /* 6 — Sehat (caution only) */
  {
    const lord6 = lordGrahaOfHouse(6);
    const paras = [
      L(`In tradition, the 6th house is linked with daily routine, work load and health habits — not with any specific illness. Your 6th lord ${planetN(idxOf(lord6.name))} sits in your ${houseOf(lord6)} house (${houseTxt(houseOf(lord6))}).`,
        `परंपरा में छठा भाव रोज़ की दिनचर्या, काम के बोझ और सेहत की आदतों से जोड़ा जाता है — किसी ख़ास बीमारी से नहीं। आपका षष्ठेश ${planetN(idxOf(lord6.name))} आपके ${houseOf(lord6)}वें भाव (${houseTxt(houseOf(lord6))}) में बैठा है।`),
      L(`Read this only as a reminder to keep regular sleep, food and rest habits. This is not a diagnosis and not a prediction — for anything about health, a doctor's advice is the only real advice.`,
        `इसे सिर्फ़ इतना समझें कि नींद, भोजन और आराम की नियमित आदतें बनाए रखना अच्छा है। यह कोई निदान (diagnosis) नहीं है और कोई भविष्यवाणी भी नहीं — सेहत के बारे में डॉक्टर की सलाह ही असली सलाह है।`),
    ];
    blocks.push({ id: "sehat", title: L("Health — just a gentle note", "सेहत — सिर्फ़ ध्यान"), paras,
      why: L(`6th lord ${lord6.name} in house ${houseOf(lord6)} (${SIGNS[lord6.sign]}). No medical claim is made from this.`,
             `षष्ठेश ${planetN(idxOf(lord6.name))} भाव ${houseOf(lord6)} में (${SIGN_HI[lord6.sign]})। इससे कोई चिकित्सीय दावा नहीं किया जाता।`) });
  }

  /* 7 — Abhi ka Samay (current dasha) */
  {
    const md = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
    const ad = md ? md.antardashas.find((a) => a.isCurrent) : null;
    const paras = [];
    if (md) {
      const mdG = graha(md.lord), adG = ad ? graha(ad.lord) : null;
      paras.push(L(
        `You are in the Mahadasha (the big life-chapter) of ${planetN(idxOf(md.lord))}, which runs from ${fmtD(md.startDate, lang)} to ${fmtD(md.endDate, lang)}. ${planetN(idxOf(md.lord))} stands for ${PLANET_ROLE[idxOf(md.lord)][hi ? "hi" : "en"]}, and in your chart it sits in your ${houseOf(mdG)} house (${houseTxt(houseOf(mdG))}), in ${signN(mdG.sign)} — so tradition reads this whole chapter as emphasising those topics.`,
        `आप ${planetN(idxOf(md.lord))} की महादशा (जीवन के बड़े अध्याय) में हैं, जो ${fmtD(md.startDate, lang)} से ${fmtD(md.endDate, lang)} तक चलती है। ${planetN(idxOf(md.lord))} ${PLANET_ROLE[idxOf(md.lord)].hi} का प्रतीक है, और आपकी कुंडली में वह आपके ${houseOf(mdG)}वें भाव (${houseTxt(houseOf(mdG))}) में, ${signN(mdG.sign)} राशि में बैठा है — इसलिए परंपरा इस पूरे अध्याय को इन्हीं विषयों पर ज़ोर देने वाला मानती है।`));
      if (ad && adG) paras.push(L(
        `Inside it, the current Antardasha (smaller chapter) is of ${planetN(idxOf(ad.lord))}, running till ${fmtD(ad.endDate, lang)}. ${planetN(idxOf(ad.lord))} sits in your ${houseOf(adG)} house (${houseTxt(houseOf(adG))}), so the finer focus of this stretch is traditionally read through that house.`,
        `इसके अंदर वर्तमान अंतर्दशा (छोटा अध्याय) ${planetN(idxOf(ad.lord))} की है, जो ${fmtD(ad.endDate, lang)} तक चलती है। ${planetN(idxOf(ad.lord))} आपके ${houseOf(adG)}वें भाव (${houseTxt(houseOf(adG))}) में बैठा है, इसलिए इस अवधि का सूक्ष्म केंद्र परंपरागत रूप से उसी भाव से पढ़ा जाता है।`));
    }
    blocks.push({ id: "samay", title: L("Your current time period", "अभी का समय"), paras,
      why: md ? L(`Vimshottari Mahadasha ${md.lord} ${fmtD(md.startDate, "en")} – ${fmtD(md.endDate, "en")}; Antardasha ${ad ? ad.lord : "—"} till ${ad ? fmtD(ad.endDate, "en") : "—"}.`,
                  `विंशोत्तरी महादशा ${planetN(idxOf(md.lord))} ${fmtD(md.startDate, lang)} – ${fmtD(md.endDate, lang)}; अंतर्दशा ${ad ? planetN(idxOf(ad.lord)) : "—"} ${ad ? fmtD(ad.endDate, lang) : ""} तक।`) : "" });
  }

  /* 8 — Taqat / Dhyan */
  {
    let strongest = 0, weakest = 0;
    for (let p = 1; p <= 6; p++) {
      if (adv.shadbala.rupas[p] > adv.shadbala.rupas[strongest]) strongest = p;
      if (adv.shadbala.ratios[p] < adv.shadbala.ratios[weakest]) weakest = p;
    }
    const sName = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"][strongest];
    const wName = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"][weakest];
    const rem = remediesData[wName];
    const paras = [
      L(`Your strength: ${planetN(strongest)} is your strongest graha by Shadbala (${adv.shadbala.rupas[strongest].toFixed(2)} rupas). It stands for ${PLANET_ROLE[strongest][hi ? "hi" : "en"]} — tradition suggests using these qualities deliberately; they are your most reliable tools.`,
        `आपकी ताक़त: षड्बल के अनुसार ${planetN(strongest)} आपका सबसे मज़बूत ग्रह है (${adv.shadbala.rupas[strongest].toFixed(2)} रूप)। यह ${PLANET_ROLE[strongest].hi} का प्रतीक है — परंपरा कहती है कि इन गुणों का सोच-समझकर उपयोग करें; ये आपके सबसे भरोसेमंद साधन हैं।`),
      L(`One thing to watch: ${planetN(weakest)} is your weakest graha by Shadbala (${adv.shadbala.rupas[weakest].toFixed(2)} rupas, ${adv.shadbala.ratios[weakest].toFixed(2)} of its classical minimum). It stands for ${PLANET_ROLE[weakest][hi ? "hi" : "en"]} — tradition simply advises a little extra care in those topics, nothing more.`,
        `ध्यान देने वाली बात: षड्बल के अनुसार ${planetN(weakest)} आपका सबसे कमज़ोर ग्रह है (${adv.shadbala.rupas[weakest].toFixed(2)} रूप, अपने शास्त्रीय न्यूनतम का ${adv.shadbala.ratios[weakest].toFixed(2)} गुना)। यह ${PLANET_ROLE[weakest].hi} का प्रतीक है — परंपरा इन विषयों में बस थोड़ा अतिरिक्त ध्यान देने की सलाह देती है, इससे अधिक कुछ नहीं।`),
      L(`The classical remedy line for ${planetN(weakest)}: ${rem ? `${rem.dana}; mantra: ${rem.mantra}; ${rem.vrat}.` : ""} A remedy is a traditional practice, not a promise of any result.`,
        `${planetN(weakest)} के लिए शास्त्रीय उपाय-पंक्ति: ${REMEDY_HI[wName]} उपाय एक पारंपरिक अभ्यास है, किसी परिणाम का वादा नहीं।`),
    ];
    blocks.push({ id: "taqat", title: L("Your strength, and one thing to watch", "तुम्हारी ताक़त और ध्यान देने वाली बात"), paras,
      why: L(`Shadbala strongest ${sName} ${adv.shadbala.rupas[strongest].toFixed(2)} rupas; weakest ${wName} ${adv.shadbala.rupas[weakest].toFixed(2)} rupas (ratio ${adv.shadbala.ratios[weakest].toFixed(2)}). Remedy: classical mantra/dana/vrat only.`,
             `षड्बल सबसे मज़बूत ${planetN(strongest)} ${adv.shadbala.rupas[strongest].toFixed(2)} रूप; सबसे कमज़ोर ${planetN(weakest)} ${adv.shadbala.rupas[weakest].toFixed(2)} रूप (अनुपात ${adv.shadbala.ratios[weakest].toFixed(2)})। उपाय: केवल शास्त्रीय मंत्र/दान/व्रत।`) });
  }

  return blocks;
}
