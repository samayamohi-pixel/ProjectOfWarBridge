export type OfflineFirstAidGuide = {
  id: string;
  title: string;
  injury_category: string;
  urgency: string;
  steps: string[];
  do_not: string[];
  localized_summary: string | null;
  medically_reviewed: boolean;
};

const guides: OfflineFirstAidGuide[] = [
  {
    id: 'offline-bleeding',
    title: 'Severe bleeding: basic immediate steps',
    injury_category: 'Bleeding',
    urgency: 'Emergency',
    steps: [
      'Call local emergency services or ask someone nearby to call 112.',
      'Press firmly and continuously on the wound with clean cloth or gauze.',
      'If blood soaks through, add more cloth on top and keep pressing; do not remove the first layer.',
      'Keep the person still and warm while waiting for trained help.',
    ],
    do_not: ['Do not remove an embedded object.', 'Do not stop pressure to repeatedly inspect the wound.'],
    localized_summary: 'This is a short offline reference, not a diagnosis or substitute for trained medical care.',
    medically_reviewed: false,
  },
  {
    id: 'offline-burn',
    title: 'Burn: basic immediate steps',
    injury_category: 'Burn',
    urgency: 'Urgent',
    steps: [
      'Move away from the heat source if it is safe to do so.',
      'Cool the burn under clean, cool running water for at least 20 minutes.',
      'Remove tight jewellery or clothing near the burn unless stuck to the skin.',
      'Cover loosely with a clean non-fluffy dressing and seek medical care.',
    ],
    do_not: ['Do not apply ice, toothpaste, butter, oil, or creams.', 'Do not break blisters or pull away clothing stuck to the skin.'],
    localized_summary: 'Get urgent professional help for large, deep, electrical, chemical, face, airway, or genital burns.',
    medically_reviewed: false,
  },
  {
    id: 'offline-dehydration',
    title: 'Possible dehydration: basic immediate steps',
    injury_category: 'Dehydration',
    urgency: 'Urgent',
    steps: [
      'Move the person to a cool or shaded place and let them rest.',
      'If they are awake and able to swallow, give small, frequent sips of safe water or oral rehydration solution.',
      'Continue monitoring and arrange medical help, especially for children, older adults, or people with medical conditions.',
      'Call emergency services for confusion, fainting, seizures, inability to drink, or worsening symptoms.',
    ],
    do_not: ['Do not force fluids into an unconscious or confused person.', 'Do not rely on alcohol or caffeinated drinks for rehydration.'],
    localized_summary: 'This offline reference does not assess severity. Seek professional advice when in doubt.',
    medically_reviewed: false,
  },
];

export function getOfflineFirstAidResult(situation: string, language = 'en') {
  const query = situation.trim().toLowerCase();
  const selected = guides.filter(guide => {
    if (guide.injury_category === 'Bleeding') return /bleed|blood|wound|cut|injury/.test(query);
    if (guide.injury_category === 'Burn') return /burn|scald|boiling|fire|hot water/.test(query);
    if (guide.injury_category === 'Dehydration') return /dehydrat|thirst|heat exhaustion|water/.test(query);
    return false;
  });

  return {
    situation,
    matched_guides: selected.length ? selected : guides,
    disclaimer: `Offline reference (${language}). This content is not a diagnosis and is not a substitute for local emergency services or trained medical care.`,
    mode: 'offline-local-reference',
  };
}
