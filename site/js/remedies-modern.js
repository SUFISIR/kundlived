/**
 * remedies-modern.js — logical / practical / modern / dynamic remedies.
 * Pure module: no DOM, no engine. Classical mantra/dana/vrat lines are
 * reused from remedies-data.js (the site's one remedies table), never
 * re-typed here.
 *
 * Honesty rules built into every output:
 *  - Conduct, habit, charity and service come first. Mantra is
 *    optional and only for those whose faith it fits.
 *  - No gemstone is recommended. BPHS ch. 84 (chapter numbering
 *    varies by edition) prescribes worship, mantra, homa and dana
 *    for graha affliction — wearing a gem to strengthen a graha is
 *    not prescribed there; it is a late, largely 20th-century
 *    practice. The only gem line is a caution (see GEM_CAUTION).
 *  - Lal Kitab cheap symbolic acts are labelled as Lal Kitab
 *    tradition (five Urdu volumes, 1939–1952; editions disagree) and
 *    phrased "in the Lal Kitab style", never blended silently with
 *    Parashari remedies and never sold as a classical prescription.
 *  - No fear-selling, nothing to buy, no medical or legal claims,
 *    no promised result. Health-habit lines are routine habits only.
 */
import REMEDIES from "./remedies-data.js";

export const SITUATIONS = ["money", "work", "health-habit", "relationship", "study"];

export const GEM_CAUTION =
  "Gemstones: none is recommended here. BPHS ch. 84 prescribes worship, mantra, homa and dana — " +
  "it does not prescribe wearing a gem to strengthen a graha, and gem-wearing is a late, largely " +
  "20th-century practice. If you still consider one, treat it as jewellery you like, keep it cheap, " +
  "never buy it from the person who prescribed it, and consult an independent, qualified astrologer " +
  "who sells nothing before spending anything.";

export const REMEDIES_SOURCE_NOTE =
  "Classical layer: BPHS ch. 84 tradition (worship, mantra counts, homa, feeding the learned, " +
  "planet-wise dana; no gemstone wearing prescribed there — chapter numbering varies by edition). " +
  "Mantra/dana/vrat wording is the site's remedies table. Lal Kitab acts are labelled as that " +
  "separate 20th-century tradition. The lifestyle/work/charity lines are modern practical " +
  "suggestions in the graha's traditional theme, not classical quotations.";

export const REMEDIES_DISCLAIMER =
  "These are traditional practices and practical habits offered for reflection. No result is " +
  "promised, nothing here needs buying, and a remedy offered with fear or urgency is a reason to " +
  "walk away. This is not medical, legal or financial advice; for symptoms, disputes or money " +
  "decisions, consult a qualified professional.";

/* Per-graha modern lines. `focus` is the dynamic layer: one line per
 * situation, so the same graha gives different, situation-shaped
 * advice instead of one static list. All lines are habits/actions
 * the person controls; none promises an outcome. */
const GRAHA_LINES = {
  Sun: {
    theme: "self-respect, father/elders, authority and vitality",
    lifestyle: "Keep a fixed wake-up time and get daylight soon after waking; keep your word in small things first.",
    work: "Take visible ownership of one task end-to-end and sign your name to its quality; address seniors directly and respectfully.",
    charity: "Serve or support your father/elders, or mentor one junior person without expecting return.",
    lalKitab: "Offer water to the rising Sun in the morning, in the Lal Kitab style of a cheap daily symbolic act.",
    focus: {
      money: "Put your name and records in order: one page listing income, dues and documents, reviewed weekly.",
      work: "Ask for the responsibility you want in plain words, with one recent result as evidence.",
      "health-habit": "Anchor the day: same wake time, morning light, and a short walk before screens.",
      relationship: "Give credit out loud and apologise first where you were sharp; respect is the Sun line at home.",
      study: "Study in the morning block and teach one point to someone else the same day.",
    },
  },
  Moon: {
    theme: "mind, mother, home, rest and emotional steadiness",
    lifestyle: "Protect sleep: dim lights and screens down an hour before bed, same bedtime most nights.",
    work: "Batch emotionally heavy work after a break, not at day's end; keep a written worry list instead of carrying it.",
    charity: "Care for your mother or a mother-figure, or quietly support a household that is short of food or milk.",
    lalKitab: "Keep a glass of water by the bed at night and pour it at a plant root in the morning, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Smooth the cash-flow mood swings: keep one month of essentials separate and untouched.",
      work: "Write the day's three tasks the night before so the morning starts settled, not scattered.",
      "health-habit": "Regular meals, water through the day, and a fixed wind-down routine at night.",
      relationship: "Listen fully before replying at home; one unhurried meal together without phones.",
      study: "Short, regular revision sessions at the same time daily beat rare long sittings for memory.",
    },
  },
  Mars: {
    theme: "energy, courage, siblings, land and disciplined drive",
    lifestyle: "Spend the energy daily: brisk exercise or physical work, and a hard stop on arguments after a set hour.",
    work: "Channel drive into one measurable target per week; compete with your last result, not with colleagues.",
    charity: "Help a sibling or a younger person with practical support; donate blood only if medically eligible and willing.",
    lalKitab: "Feed birds or keep a small red cloth item in your pocket on Tuesdays, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "No impulse purchases for 48 hours on anything non-essential; let the heat cool before paying.",
      work: "Pick the hardest task first each morning while energy is highest.",
      "health-habit": "Daily movement you can sustain — walking, cycling or body-weight exercise — plus a cool-down routine.",
      relationship: "Pause before the sharp reply: walk, drink water, then speak. Repair sibling friction with one concrete help.",
      study: "Use timed sprints (25 minutes, phone away) and solve problems actively instead of only reading.",
    },
  },
  Mercury: {
    theme: "intellect, speech, learning, trade and accounts",
    lifestyle: "Write things down: one notebook or notes app for lists, numbers and promises made.",
    work: "Double-check figures and messages before sending; keep accounts reconciled weekly, not yearly.",
    charity: "Teach or tutor someone free, or donate books/stationery to students.",
    lalKitab: "Feed green fodder to a cow or water a green plant on Wednesdays, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Track every expense for 30 days in one sheet; the leaks usually announce themselves.",
      work: "Improve one communication skill this month: clearer emails, shorter meetings, written follow-ups.",
      "health-habit": "Break screen time hourly, rest the eyes, and keep hands/nerves busy with a manual hobby.",
      relationship: "Say the actual thing kindly and early instead of hinting; confirm you understood before answering.",
      study: "Summarise each chapter in your own words and test yourself with questions, not re-reading alone.",
    },
  },
  Jupiter: {
    theme: "wisdom, teachers, children, dharma and expansion",
    lifestyle: "Keep one weekly hour for learning something that makes you more capable, not just entertained.",
    work: "Seek a mentor's review before big decisions; document what you learn so others can use it.",
    charity: "Support a teacher, student or library; give time to children/elders in your community.",
    lalKitab: "Water a peepal or banana plant on Thursdays, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Grow slowly and broadly: clear costly debt first, then save/invest by a written plan you understand.",
      work: "Take the course or certification that your next role actually asks for; ask a senior to review your plan.",
      "health-habit": "Moderation at the table and a weekly long walk; keep portions and sweets deliberate, not automatic.",
      relationship: "Be generous with time and fair in disagreements; keep promises to children and elders visibly.",
      study: "Learn from one good teacher/book deeply rather than many shallow sources; note questions and ask them.",
    },
  },
  Venus: {
    theme: "love, comfort, arts, relationships and vehicles",
    lifestyle: "Keep your living space clean and pleasant within your means; dress with care even on ordinary days.",
    work: "Polish presentation: tidy documents, courteous follow-ups, and one creative improvement per project.",
    charity: "Support young girls' education or a local arts/community effort, quietly and within your means.",
    lalKitab: "Offer something sweet to others on Fridays or keep a white flower at home, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Budget comforts openly: a fixed monthly amount for enjoyment, spent without guilt or secrecy.",
      work: "Invest in how your work looks and feels to others — design, tone and reliability are Venus at work.",
      "health-habit": "Regular meals, grooming and rest; enjoy food slowly instead of skipping then overeating.",
      relationship: "Small consistent kindness beats grand gestures: remember dates, help unasked, speak appreciatively.",
      study: "Make the study space pleasant and use music/art breaks deliberately between sessions.",
    },
  },
  Saturn: {
    theme: "labour, discipline, patience, service and endurance",
    lifestyle: "One fixed routine kept daily — same start time, tasks in order, no skipped basics.",
    work: "Do the unglamorous maintenance work first; finish old pending tasks before starting new ones.",
    charity: "Serve elderly people or labourers directly — time, food or help with paperwork — without publicity.",
    lalKitab: "Feed crows or stray dogs, or offer sesame/mustard oil at a Shani shrine on Saturdays if that fits your faith, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Pay dues and instalments on time, keep an emergency buffer, and avoid new debt for show.",
      work: "Be the reliable one: punctual, documented, and steady under boring stretches; skill compounds.",
      "health-habit": "Protect joints, back and sleep with posture breaks, stretching and a consistent bedtime.",
      relationship: "Show up for elders and keep commitments even when inconvenient; patience in long disagreements.",
      study: "Small daily portions without gaps; revise old material before adding new.",
    },
  },
  Rahu: {
    theme: "ambition, foreign/unconventional paths and desire management",
    lifestyle: "Name the craving before acting on it; keep one screen-free hour and regular sleep to steady the mind.",
    work: "Use new tools and unconventional routes, but verify every shortcut's legality and paperwork.",
    charity: "Help someone outside your usual circle — a newcomer, migrant worker or stranger — with practical support.",
    lalKitab: "Feed birds or keep a small piece of coal/black cloth aside on Saturdays, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Avoid speculative bets and borrowed-money schemes; if a return sounds effortless, walk away.",
      work: "Learn the new technology your field is moving to, with a certificate or portfolio piece to show.",
      "health-habit": "Cut late-night scrolling and stimulant excess; keep meals and sleep on a clock.",
      relationship: "Be transparent about plans and money with partner/family; no secret parallel life.",
      study: "Use online/foreign resources, but finish one course fully instead of collecting many beginnings.",
    },
  },
  Ketu: {
    theme: "detachment, research, intuition and inner seeking",
    lifestyle: "Declutter one corner weekly and keep a short daily quiet practice — prayer, meditation or a silent walk.",
    work: "Do deep, focused work in protected blocks; let go of tasks that no longer serve the goal.",
    charity: "Give away usable things you no longer need; support a shelter or feed stray animals.",
    lalKitab: "Feed a stray dog or offer a blanket to someone who needs warmth, in the Lal Kitab style of a cheap symbolic act.",
    focus: {
      money: "Simplify accounts and subscriptions; keep only what you actually use and understand.",
      work: "Specialise: become the person for one deep skill rather than thin across many.",
      "health-habit": "Gentle routine — stretching, breathing practice, early light meals — kept regular.",
      relationship: "Give space without withdrawing warmth; say what you need plainly instead of going silent.",
      study: "Research one topic to its roots and write notes; depth over coverage.",
    },
  },
};

export const MODERN_GRAHAS = Object.keys(GRAHA_LINES);

/* Which situations each base line serves. The focus line is tagged
 * with exactly its situation, so situation filtering is real. */
const LINE_SITUATIONS = {
  lifestyle: ["health-habit", "relationship", "study"],
  work: ["work", "money"],
  charity: ["money", "relationship"],
  mantra: ["study", "relationship", "health-habit"],
  "lal-kitab": ["money", "work", "relationship"],
};

function linesFor(graha, situation) {
  const g = GRAHA_LINES[graha];
  const classical = REMEDIES[graha];
  const all = [
    ...(situation ? [{
      kind: "focus", graha, situations: [situation],
      label: `For ${situation} (${graha} theme: ${g.theme})`,
      text: g.focus[situation],
    }] : []),
    { kind: "lifestyle", graha, situations: LINE_SITUATIONS.lifestyle,
      label: "Lifestyle / conduct", text: g.lifestyle },
    { kind: "work", graha, situations: LINE_SITUATIONS.work,
      label: "Work habit", text: g.work },
    { kind: "charity", graha, situations: LINE_SITUATIONS.charity,
      label: "Charity / service",
      text: `${g.charity} Classical dana form: ${classical.dana}.` },
    { kind: "mantra", graha, situations: LINE_SITUATIONS.mantra,
      label: "Mantra (optional, only if it fits your faith — skip freely)",
      text: `${classical.mantra}. ${classical.note} Classical vrat: ${classical.vrat} — ` +
            "fast only if your health, medication and circumstances safely allow; the habit lines matter more." },
    { kind: "lal-kitab", graha, situations: LINE_SITUATIONS["lal-kitab"],
      label: "Lal Kitab (labelled tradition, cheap act — editions vary; one act at a time)",
      text: g.lalKitab },
  ];
  return situation ? all.filter((l) => l.situations.includes(situation)) : all;
}

function validGraha(name, field) {
  if (name === undefined || name === null) return null;
  const found = MODERN_GRAHAS.find((g) => g.toLowerCase() === String(name).trim().toLowerCase());
  if (!found) throw new TypeError(`modernRemedies: unknown graha for ${field}: "${name}"`);
  return found;
}

/**
 * modernRemedies(chartFacts, situation?)
 * chartFacts: { weakestGraha, dashaLord?, functionalNature?, situation? }
 *   weakestGraha   — graha the caller computed as weakest (required
 *                    unless dashaLord is given; nothing is guessed)
 *   dashaLord      — current dasha lord; if different, its first two
 *                    (situation-filtered) lines return as `secondary`
 *   functionalNature — caller-supplied label (e.g. "benefic",
 *                    "malefic", "yogakaraka"); echoed, and a
 *                    malefic/maraka label adds a do-not-strengthen-
 *                    blindly caution. Never computed here.
 *   situation      — one of SITUATIONS; filters the lines (the
 *                    second argument overrides chartFacts.situation)
 */
export function modernRemedies(chartFacts = {}, situationArg) {
  const graha = validGraha(chartFacts.weakestGraha, "weakestGraha")
    || validGraha(chartFacts.dashaLord, "dashaLord");
  if (!graha) {
    throw new TypeError("modernRemedies: pass weakestGraha (or dashaLord); no graha is guessed");
  }
  const dashaLord = validGraha(chartFacts.dashaLord, "dashaLord");
  const situation = situationArg ?? chartFacts.situation ?? null;
  if (situation !== null && !SITUATIONS.includes(situation)) {
    throw new TypeError(`modernRemedies: situation must be one of ${SITUATIONS.join(", ")}, got "${situation}"`);
  }
  const functionalNature = chartFacts.functionalNature
    ? String(chartFacts.functionalNature) : null;

  const cautions = [GEM_CAUTION];
  if (functionalNature && /malefic|maraka|functional\s+malefic/i.test(functionalNature)) {
    cautions.push(
      `You supplied functional nature "${functionalNature}" for this chart: tradition itself warns ` +
      "against blindly strengthening such a graha. Prefer the conduct, charity and service lines; " +
      "do not add a gem or costly rite for it.");
  }

  return {
    graha,
    theme: GRAHA_LINES[graha].theme,
    dashaLord,
    functionalNature,
    situation,
    lines: linesFor(graha, situation),
    secondary: dashaLord && dashaLord !== graha
      ? { graha: dashaLord, theme: GRAHA_LINES[dashaLord].theme,
          note: "Current dasha lord (supplied by caller): its first lines, kept secondary to the weakest graha.",
          lines: linesFor(dashaLord, situation).slice(0, 2) }
      : null,
    classical: { ...REMEDIES[graha] },
    cautions,
    gemNote: GEM_CAUTION,
    sourceNote: REMEDIES_SOURCE_NOTE,
    disclaimer: REMEDIES_DISCLAIMER,
  };
}
