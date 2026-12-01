import type { MedicineCategory } from '../types/domain';

export const CATEGORY_LABELS: Record<MedicineCategory, string> = {
  pain_fever: 'Температура и боль',
  cold: 'Простуда и горло',
  allergy: 'Аллергия',
  digestion: 'Желудок и ЖКТ',
  first_aid: 'Раны и антисептики',
  vitamins: 'Витамины и уход',
  other: 'Другое',
};

export const CATEGORY_OPTIONS: Array<{ value: MedicineCategory; label: string }> = [
  { value: 'pain_fever', label: CATEGORY_LABELS.pain_fever },
  { value: 'cold', label: CATEGORY_LABELS.cold },
  { value: 'allergy', label: CATEGORY_LABELS.allergy },
  { value: 'digestion', label: CATEGORY_LABELS.digestion },
  { value: 'first_aid', label: CATEGORY_LABELS.first_aid },
  { value: 'vitamins', label: CATEGORY_LABELS.vitamins },
  { value: 'other', label: CATEGORY_LABELS.other },
];

export const PAO_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Не зависит от вскрытия' },
  { value: '14', label: '14 дней после вскрытия' },
  { value: '30', label: '30 дней после вскрытия' },
  { value: '60', label: '60 дней после вскрытия' },
  { value: '90', label: '90 дней после вскрытия' },
  { value: '180', label: '6 месяцев после вскрытия' },
];

export interface MedicineTemplate {
  name: string;
  category: MedicineCategory;
  defaultNote: string;
  defaultPaoDays?: number;
  keywords?: string[];
}

export const MEDICINE_TEMPLATES: MedicineTemplate[] = [
  // Температура и боль
  {
    name: 'Нурофен 200 мг',
    category: 'pain_fever',
    defaultNote: 'При боли и повышенной температуре',
    keywords: ['ибупрофен', 'голова', 'жар', 'температура', 'боль'],
  },
  {
    name: 'Нурофен Экспресс 400 мг',
    category: 'pain_fever',
    defaultNote: 'Быстрое обезболивающее и жаропонижающее',
    keywords: ['ибупрофен', 'голова', 'мигрень', 'зубная боль', 'жар'],
  },
  {
    name: 'Нурофен сироп детский',
    category: 'pain_fever',
    defaultNote: 'От жара и боли для детей',
    defaultPaoDays: 180,
    keywords: ['дети', 'температура', 'ибупрофен', 'сироп'],
  },
  {
    name: 'Нурофен гель',
    category: 'pain_fever',
    defaultNote: 'Наружно при болях в мышцах и суставах',
    keywords: ['спина', 'ушиб', 'мышцы', 'мазь'],
  },
  {
    name: 'Ибупрофен 400 мг',
    category: 'pain_fever',
    defaultNote: 'При головной боли и повышенной температуре',
    keywords: ['жар', 'боль', 'зуб', 'температура'],
  },
  {
    name: 'Парацетамол 500 мг',
    category: 'pain_fever',
    defaultNote: 'Жаропонижающее и обезболивающее',
    keywords: ['температура', 'жар', 'простуда', 'голова'],
  },
  {
    name: 'Панадол детский сироп',
    category: 'pain_fever',
    defaultNote: 'Детское жаропонижающее и обезболивающее',
    defaultPaoDays: 90,
    keywords: ['парацетамол', 'дети', 'жар'],
  },
  {
    name: 'Дротаверин (Но-шпа)',
    category: 'pain_fever',
    defaultNote: 'При спазмах и боли в животе',
    keywords: ['ношпа', 'спазм', 'живот'],
  },
  {
    name: 'Цитрамон П',
    category: 'pain_fever',
    defaultNote: 'При головной боли и пониженном давлении',
    keywords: ['голова', 'мигрень'],
  },
  {
    name: 'Пенталгин',
    category: 'pain_fever',
    defaultNote: 'Комбинированное обезболивающее',
    keywords: ['боль', 'голова', 'зуб', 'спазм'],
  },
  {
    name: 'Спазмалгон',
    category: 'pain_fever',
    defaultNote: 'При спазмах, головной и зубной боли',
    keywords: ['спазм', 'боль', 'живот', 'голова'],
  },
  {
    name: 'Миг 400',
    category: 'pain_fever',
    defaultNote: 'При головной и зубной боли',
    keywords: ['ибупрофен', 'голова', 'зуб'],
  },
  {
    name: 'Найз 100 мг',
    category: 'pain_fever',
    defaultNote: 'При зубной, суставной и мышечной боли',
    keywords: ['нимесулид', 'зуб', 'суставы', 'боль'],
  },
  {
    name: 'Нимесил порошок',
    category: 'pain_fever',
    defaultNote: 'Противовоспалительное и обезболивающее',
    keywords: ['нимесулид', 'зуб', 'спина', 'воспаление'],
  },
  {
    name: 'Кеторол Экспресс',
    category: 'pain_fever',
    defaultNote: 'При сильной зубной или травматической боли',
    keywords: ['кеторолак', 'зуб', 'сильная боль'],
  },
  {
    name: 'Темпалгин',
    category: 'pain_fever',
    defaultNote: 'При головной и зубной боли',
    keywords: ['боль', 'голова'],
  },
  {
    name: 'Суматриптан',
    category: 'pain_fever',
    defaultNote: 'При приступах мигрени',
    keywords: ['мигрень', 'голова'],
  },

  // Простуда и горло
  {
    name: 'Називин капли 0.05%',
    category: 'cold',
    defaultNote: 'Сосудосуживающие капли от насморка',
    defaultPaoDays: 180,
    keywords: ['нос', 'насморк', 'заложенность'],
  },
  {
    name: 'Ксилометазолин капли',
    category: 'cold',
    defaultNote: 'От заложенности носа',
    defaultPaoDays: 30,
    keywords: ['нос', 'насморк'],
  },
  {
    name: 'Снуп спрей',
    category: 'cold',
    defaultNote: 'Спрей от заложенности носа',
    defaultPaoDays: 180,
    keywords: ['нос', 'насморк', 'ксилометазолин'],
  },
  {
    name: 'Отривин спрей',
    category: 'cold',
    defaultNote: 'От заложенности носа с увлажнением',
    defaultPaoDays: 180,
    keywords: ['нос', 'насморк'],
  },
  {
    name: 'Тизин Классик',
    category: 'cold',
    defaultNote: 'Спрей при рините и насморке',
    keywords: ['нос', 'насморк'],
  },
  {
    name: 'Аква Марис спрей',
    category: 'cold',
    defaultNote: 'Морская вода для промывания носа',
    keywords: ['нос', 'насморк', 'промывание'],
  },
  {
    name: 'Аквалор душ',
    category: 'cold',
    defaultNote: 'Промывание носа при насморке',
    keywords: ['нос', 'морская вода'],
  },
  {
    name: 'Морская вода спрей',
    category: 'cold',
    defaultNote: 'Для промывания носа',
    keywords: ['нос', 'насморк'],
  },
  {
    name: 'Лизобакт',
    category: 'cold',
    defaultNote: 'Таблетки для рассасывания при боли в горле',
    keywords: ['горло', 'першение'],
  },
  {
    name: 'Мирамистин',
    category: 'cold',
    defaultNote: 'Антисептический раствор для горла и кожи',
    defaultPaoDays: 180,
    keywords: ['горло', 'антисептик', 'раны'],
  },
  {
    name: 'Тантум Верде спрей',
    category: 'cold',
    defaultNote: 'Спрей при боли и воспалении в горле',
    keywords: ['горло', 'ангина'],
  },
  {
    name: 'Гексорал спрей',
    category: 'cold',
    defaultNote: 'Антисептический спрей для горла',
    keywords: ['горло', 'ангина'],
  },
  {
    name: 'Стрепсилс',
    category: 'cold',
    defaultNote: 'Пастилки от боли и першения в горле',
    keywords: ['горло', 'леденцы'],
  },
  {
    name: 'ТераФлю',
    category: 'cold',
    defaultNote: 'Порошок при симптомах простуды и гриппа',
    keywords: ['орви', 'температура', 'простуда', 'озноб'],
  },
  {
    name: 'Колдрекс',
    category: 'cold',
    defaultNote: 'Горячий напиток при простуде',
    keywords: ['орви', 'простуда', 'жар'],
  },
  {
    name: 'АЦЦ Лонг 600 мг',
    category: 'cold',
    defaultNote: 'Шипучие таблетки от влажного кашля',
    keywords: ['кашель', 'мокрота', 'бронхит'],
  },
  {
    name: 'Амбробене раствор',
    category: 'cold',
    defaultNote: 'От кашля для приёма внутрь и ингаляций',
    defaultPaoDays: 180,
    keywords: ['кашель', 'ингаляция', 'небулайзер'],
  },
  {
    name: 'Лазолван сироп',
    category: 'cold',
    defaultNote: 'Отхаркивающее средство при кашле',
    defaultPaoDays: 180,
    keywords: ['кашель', 'мокрота', 'сироп'],
  },
  {
    name: 'Мукалтин',
    category: 'cold',
    defaultNote: 'Отхаркивающие таблетки при кашле',
    keywords: ['кашель'],
  },
  {
    name: 'Синекод капли',
    category: 'cold',
    defaultNote: 'При сухом навязчивом кашле',
    keywords: ['сухой кашель'],
  },
  {
    name: 'Отипакс ушные капли',
    category: 'cold',
    defaultNote: 'При боли и воспалении в ухе',
    defaultPaoDays: 180,
    keywords: ['ухо', 'отит', 'ушные капли'],
  },

  // Аллергия
  {
    name: 'Цетиризин (Зиртек)',
    category: 'allergy',
    defaultNote: 'При сезонной и пищевой аллергии',
    keywords: ['зиртек', 'зуд', 'крапивница', 'насморк'],
  },
  {
    name: 'Зиртек капли',
    category: 'allergy',
    defaultNote: 'Противоаллергические капли для детей и взрослых',
    defaultPaoDays: 90,
    keywords: ['цетиризин', 'дети', 'аллергия'],
  },
  {
    name: 'Зодак',
    category: 'allergy',
    defaultNote: 'При аллергии и зуде',
    keywords: ['цетиризин', 'аллергия'],
  },
  {
    name: 'Цетрин',
    category: 'allergy',
    defaultNote: 'От аллергического ринита и сыпи',
    keywords: ['аллергия', 'сыпь'],
  },
  {
    name: 'Лоратадин',
    category: 'allergy',
    defaultNote: 'При аллергическом насморке и сыпи',
    keywords: ['кларитин', 'аллергия'],
  },
  {
    name: 'Эриус',
    category: 'allergy',
    defaultNote: 'От аллергии без сонливости',
    keywords: ['дезлоратадин', 'аллергия'],
  },
  {
    name: 'Супрастин',
    category: 'allergy',
    defaultNote: 'От острых аллергических реакций',
    keywords: ['отек', 'зуд', 'крапивница'],
  },
  {
    name: 'Фенистил гель',
    category: 'allergy',
    defaultNote: 'При укусах насекомых и кожном зуде',
    keywords: ['укус', 'комар', 'зуд', 'мазь'],
  },
  {
    name: 'Фенистил капли',
    category: 'allergy',
    defaultNote: 'Антигистаминные капли',
    keywords: ['дети', 'аллергия', 'зуд'],
  },

  // Желудок и ЖКТ
  {
    name: 'Смекта',
    category: 'digestion',
    defaultNote: 'Сорбент при расстройстве желудка',
    keywords: ['отравление', 'диарея', 'живот'],
  },
  {
    name: 'Полисорб',
    category: 'digestion',
    defaultNote: 'Энтеросорбент при отравлении и аллергии',
    keywords: ['отравление', 'сорбент', 'тошнота'],
  },
  {
    name: 'Энтеросгель',
    category: 'digestion',
    defaultNote: 'Гель-сорбент при интоксикации',
    keywords: ['отравление', 'сорбент'],
  },
  {
    name: 'Активированный уголь',
    category: 'digestion',
    defaultNote: 'Сорбент при вздутии и отравлении',
    keywords: ['отравление', 'живот', 'сорбент'],
  },
  {
    name: 'Регидрон',
    category: 'digestion',
    defaultNote: 'Для восстановления водного баланса',
    keywords: ['обезвоживание', 'рвота', 'отравление'],
  },
  {
    name: 'Панкреатин (Мезим)',
    category: 'digestion',
    defaultNote: 'Ферменты для пищеварения',
    keywords: ['мезим', 'тяжесть', 'желудок'],
  },
  {
    name: 'Креон 10000',
    category: 'digestion',
    defaultNote: 'Ферменты при тяжести после еды',
    keywords: ['ферменты', 'желудок'],
  },
  {
    name: 'Омепразол (Омез)',
    category: 'digestion',
    defaultNote: 'При изжоге и боли в желудке',
    keywords: ['омез', 'изжога', 'гастрит'],
  },
  {
    name: 'Фосфалюгель',
    category: 'digestion',
    defaultNote: 'Гель при изжоге и дискомфорте в желудке',
    keywords: ['изжога', 'желудок'],
  },
  {
    name: 'Ренни',
    category: 'digestion',
    defaultNote: 'Жевательные таблетки от изжоги',
    keywords: ['изжога', 'кислотность'],
  },
  {
    name: 'Лоперамид (Имодиум)',
    category: 'digestion',
    defaultNote: 'При острой диарее в дороге',
    keywords: ['имодиум', 'диарея', 'расстройство'],
  },
  {
    name: 'Энтерофурил',
    category: 'digestion',
    defaultNote: 'Кишечный антисептик',
    keywords: ['диарея', 'кишечная инфекция'],
  },
  {
    name: 'Эспумизан',
    category: 'digestion',
    defaultNote: 'При вздутии и коликах',
    keywords: ['вздутие', 'газы'],
  },

  // Раны и антисептики
  {
    name: 'Хлоргексидин 0.05%',
    category: 'first_aid',
    defaultNote: 'Для обработки ссадин и ран',
    keywords: ['антисептик', 'рана', 'порез'],
  },
  {
    name: 'Перекись водорода 3%',
    category: 'first_aid',
    defaultNote: 'Обработка мелких порезов',
    keywords: ['рана', 'кровь', 'порез'],
  },
  {
    name: 'Пантенол крем',
    category: 'first_aid',
    defaultNote: 'При ожогах и раздражении кожи',
    keywords: ['ожог', 'кожа', 'мазь'],
  },
  {
    name: 'Бепантен крем',
    category: 'first_aid',
    defaultNote: 'Для заживления сухой и раздражённой кожи',
    keywords: ['кожа', 'ссадина', 'мазь', 'дети'],
  },
  {
    name: 'Левомеколь мазь',
    category: 'first_aid',
    defaultNote: 'Антибактериальная мазь для заживления ран',
    keywords: ['рана', 'нагноение', 'мазь'],
  },
  {
    name: 'Банеоцин порошок',
    category: 'first_aid',
    defaultNote: 'Присыпка для ссадин и инфицированных ран',
    keywords: ['ссадина', 'порез', 'рана'],
  },
  {
    name: 'Йод раствор',
    category: 'first_aid',
    defaultNote: 'Для обработки краёв ран',
    keywords: ['антисептик', 'порез'],
  },
  {
    name: 'Бриллиантовый зелёный (Зелёнка)',
    category: 'first_aid',
    defaultNote: 'Антисептик для ссадин и высыпаний',
    keywords: ['зеленка', 'ссадина', 'ветрянка'],
  },
  {
    name: 'Фурацилин таблетки',
    category: 'first_aid',
    defaultNote: 'Раствор для полоскания горла и промывания ран',
    keywords: ['горло', 'полоскание', 'антисептик'],
  },
  {
    name: 'Бактерицидный пластырь',
    category: 'first_aid',
    defaultNote: 'Набор разных размеров',
    keywords: ['мозоль', 'порез', 'лейкопластырь'],
  },
  {
    name: 'Бинт стерильный',
    category: 'first_aid',
    defaultNote: 'Перевязочный материал',
    keywords: ['перевязка', 'рана'],
  },
  {
    name: 'Спиртовые салфетки',
    category: 'first_aid',
    defaultNote: 'Для дезинфекции кожи и инструментов',
    keywords: ['антисептик', 'укол', 'дезинфекция'],
  },

  // Витамины и уход
  {
    name: 'Витамин D3 капли',
    category: 'vitamins',
    defaultNote: 'Ежедневная профилактика',
    defaultPaoDays: 180,
    keywords: ['витамины', 'иммунитет', 'д3'],
  },
  {
    name: 'Аквадетрим D3',
    category: 'vitamins',
    defaultNote: 'Водный раствор витамина D3',
    defaultPaoDays: 180,
    keywords: ['витамин d3', 'д3', 'иммунитет'],
  },
  {
    name: 'Витамин C 500 мг',
    category: 'vitamins',
    defaultNote: 'Поддержка иммунитета',
    keywords: ['аскорбиновая кислота', 'простуда', 'витамины'],
  },
  {
    name: 'Магний B6',
    category: 'vitamins',
    defaultNote: 'При усталости, стрессе и судорогах',
    keywords: ['магне', 'стресс', 'сон', 'витамины'],
  },
  {
    name: 'Омега-3',
    category: 'vitamins',
    defaultNote: 'Ежедневная добавка',
    keywords: ['рыбий жир', 'витамины'],
  },

  // Другое
  {
    name: 'Валидол',
    category: 'other',
    defaultNote: 'Под язык при волнении и дискомфорте в груди',
    keywords: ['сердце', 'волнение'],
  },
  {
    name: 'Корвалол капли',
    category: 'other',
    defaultNote: 'Успокоительное при тахикардии и тревоге',
    keywords: ['сердце', 'сон', 'нервы'],
  },
  {
    name: 'Экстракт валерианы',
    category: 'other',
    defaultNote: 'Успокоительное средство',
    keywords: ['валерьянка', 'стресс', 'сон'],
  },
  {
    name: 'Глицин',
    category: 'other',
    defaultNote: 'Для снижения напряжения и поддержки сна',
    keywords: ['стресс', 'сон', 'память'],
  },
  {
    name: 'Капотен 25 мг',
    category: 'other',
    defaultNote: 'При резком повышении давления',
    keywords: ['давление', 'гипертония', 'каптоприл'],
  },
  {
    name: 'Сульфацил натрия (Альбуцид)',
    category: 'other',
    defaultNote: 'Глазные капли при раздражении и конъюнктивите',
    defaultPaoDays: 30,
    keywords: ['альбуцид', 'глаза', 'глазные капли'],
  },
  {
    name: 'Систейн Ультра капли',
    category: 'other',
    defaultNote: 'Увлажняющие капли от сухости глаз',
    defaultPaoDays: 180,
    keywords: ['глаза', 'сухость'],
  },
];

export function searchMedicineTemplates(rawQuery: string, limit = 6): MedicineTemplate[] {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) return [];

  const scored: Array<{ tpl: MedicineTemplate; rank: number }> = [];

  for (const tpl of MEDICINE_TEMPLATES) {
    const nameLower = tpl.name.toLowerCase();
    if (nameLower === needle) continue;

    if (nameLower.startsWith(needle)) {
      scored.push({ tpl, rank: 0 });
      continue;
    }

    const words = nameLower.split(/[\s()/-]+/);
    if (words.some((w) => w.startsWith(needle))) {
      scored.push({ tpl, rank: 1 });
      continue;
    }

    if (needle.length >= 2) {
      if (nameLower.includes(needle)) {
        scored.push({ tpl, rank: 2 });
        continue;
      }

      const noteMatch = tpl.defaultNote.toLowerCase().includes(needle);
      const keywordMatch = tpl.keywords?.some((kw) => kw.toLowerCase().includes(needle));
      if (noteMatch || keywordMatch) {
        scored.push({ tpl, rank: 3 });
      }
    }
  }

  scored.sort((a, b) => a.rank - b.rank || a.tpl.name.localeCompare(b.tpl.name, 'ru'));
  return scored.slice(0, limit).map((item) => item.tpl);
}
