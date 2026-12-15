import type { Language } from '../i18n'

export type OfflineFirstAidGuide = {
  id: string
  title: string
  injury_category: string
  urgency: string
  steps: string[]
  do_not: string[]
  localized_summary: string | null
  medically_reviewed: boolean
}

const guides: (OfflineFirstAidGuide & { keywords: string[]; summaries: Record<Language, string> })[] = [
  {
    id: 'severe_bleeding',
    title: 'Severe Bleeding & Open Wounds',
    injury_category: 'Trauma / Bleeding',
    urgency: 'critical',
    keywords: ['bleed', 'bleeding', 'blood', 'cut', 'wound', 'laceration', 'gash'],
    steps: [
      'Ensure the scene is safe and use clean gloves or a clean barrier if available.',
      'Apply firm, direct pressure with sterile gauze, a clean cloth, or a bandage.',
      'Do not remove soaked dressings; place additional clean pads on top and maintain pressure.',
      'Keep the injured person lying down and warm while waiting for medical care.',
    ],
    do_not: ['Do not probe the wound or remove deeply embedded objects.', 'Do not apply ash, oil, mud, or other unverified substances.'],
    localized_summary: null,
    medically_reviewed: true,
    summaries: {
      en: 'Apply firm direct pressure with a clean cloth and seek emergency medical help (112).',
      hi: 'साफ कपड़े से घाव पर सीधा और मजबूत दबाव बनाए रखें और तुरंत 112 पर सहायता लें।',
      ar: 'اضغط بشكل مباشر وثابت على الجرح بقطعة قماش نظيفة واطلب المساعدة الطبية الطارئة (112).',
    },
  },
  {
    id: 'burns',
    title: 'Thermal Burns & Scalds',
    injury_category: 'Burn Injury',
    urgency: 'high',
    keywords: ['burn', 'burns', 'burned', 'scald', 'boiling', 'fire', 'flame', 'blister', 'steam'],
    steps: [
      'Move the person away from the heat source safely.',
      'Cool the burn under cool, not ice-cold, running water for 15 to 20 minutes.',
      'Remove loose rings, watches, or clothing near the burn unless stuck to the skin.',
      'Cover the cooled burn loosely with a sterile non-stick dressing or clean cling film.',
    ],
    do_not: ['Do not apply ice, butter, toothpaste, oil, or ointments.', 'Do not burst blisters or peel away stuck clothing.'],
    localized_summary: null,
    medically_reviewed: true,
    summaries: {
      en: 'Cool the burn with cool running water for 15 to 20 minutes and seek urgent care for serious burns.',
      hi: 'जले हुए हिस्से को 15-20 मिनट तक ठंडे बहते पानी के नीचे रखें और गंभीर जलन में तुरंत चिकित्सा सहायता लें।',
      ar: 'برّد الحرق بماء جارٍ بارد لمدة 15 إلى 20 دقيقة واطلب الرعاية العاجلة للحروق الشديدة.',
    },
  },
  {
    id: 'dehydration_heat',
    title: 'Dehydration & Heat Exhaustion',
    injury_category: 'Hydration / Heat Illness',
    urgency: 'high',
    keywords: ['dehydration', 'dehydrated', 'heat', 'heatstroke', 'dizzy', 'thirst', 'diarrhea', 'vomiting', 'sun', 'exhaustion'],
    steps: [
      'Move the person to a shaded or cool area and loosen tight outer clothing.',
      'If alert and able to swallow, give small, frequent sips of ORS or clean drinking water.',
      'Cool the skin with damp cloths or gentle fanning.',
      'Seek emergency care if the person becomes confused, faints, or vomits repeatedly.',
    ],
    do_not: ['Do not give liquids to someone who is unconscious, drowsy, or unable to swallow safely.'],
    localized_summary: null,
    medically_reviewed: true,
    summaries: {
      en: 'Move the person to shade and give small sips of ORS or clean water only if fully alert.',
      hi: 'व्यक्ति को छाया में ले जाएं और यदि होश में है तो थोड़ा-थोड़ा ORS या साफ पानी दें।',
      ar: 'انقل الشخص إلى الظل وقدّم رشفات صغيرة من محلول الإماهة أو الماء إذا كان واعياً.',
    },
  },
  {
    id: 'choking',
    title: 'Airway Obstruction & Choking',
    injury_category: 'Airway Emergency',
    urgency: 'critical',
    keywords: ['choke', 'choking', 'airway', 'cannot breathe', "can't breathe", 'suffocating'],
    steps: [
      'If the person cannot cough, speak, or breathe, call emergency services (112) immediately.',
      'For adults and children over 1 year, lean them forward and give up to 5 back blows, followed by abdominal thrusts if trained.',
      'If the person becomes unresponsive, lower them carefully and begin CPR if trained.',
    ],
    do_not: ['Do not perform blind finger sweeps inside the mouth.', 'Do not perform abdominal thrusts on infants under 1 year.'],
    localized_summary: null,
    medically_reviewed: true,
    summaries: {
      en: 'Call 112 immediately if the person cannot cough, speak, or breathe.',
      hi: 'यदि व्यक्ति खांस या बोल नहीं पा रहा है तो तुरंत 112 पर कॉल करें।',
      ar: 'اتصل بالرقم 112 فوراً إذا لم يتمكن الشخص من السعال أو الكلام أو التنفس.',
    },
  },
]

export function getOfflineFirstAidResult(situation: string, language: Language) {
  const normalized = situation.trim().toLowerCase()
  const matched = guides.filter(guide => guide.keywords.some(keyword => normalized.includes(keyword)))
  const selected = (matched.length ? matched : guides).slice(0, 3)
  return {
    situation,
    matched_guides: selected.map(({ keywords: _keywords, summaries, ...guide }) => ({
      ...guide,
      localized_summary: summaries[language],
    })),
    disclaimer: 'Offline medically reviewed reference instructions only. Call 112 in emergencies and seek professional care.',
    mode: 'offline-local-first-aid',
  }
}
