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
}

export const MEDICINE_TEMPLATES: MedicineTemplate[] = [
  {
    name: 'Ибупрофен 400 мг',
    category: 'pain_fever',
    defaultNote: 'При головной боли и повышенной температуре',
  },
  {
    name: 'Парацетамол 500 мг',
    category: 'pain_fever',
    defaultNote: 'Жаропонижающее и обезболивающее',
  },
  {
    name: 'Нурофен сироп детский',
    category: 'pain_fever',
    defaultNote: 'От жара и боли для детей',
    defaultPaoDays: 180,
  },
  {
    name: 'Дротаверин (Но-шпа)',
    category: 'pain_fever',
    defaultNote: 'При спазмах и боли в животе',
  },
  {
    name: 'Ксилометазолин капли',
    category: 'cold',
    defaultNote: 'От заложенности носа',
    defaultPaoDays: 30,
  },
  {
    name: 'Морская вода спрей',
    category: 'cold',
    defaultNote: 'Для промывания носа',
  },
  {
    name: 'Лизобакт',
    category: 'cold',
    defaultNote: 'Таблетки для рассасывания при боли в горле',
  },
  {
    name: 'Мирамистин',
    category: 'cold',
    defaultNote: 'Антисептический раствор для горла и кожи',
  },
  {
    name: 'Цетиризин (Зиртек)',
    category: 'allergy',
    defaultNote: 'При сезонной и пищевой аллергии',
  },
  {
    name: 'Супрастин',
    category: 'allergy',
    defaultNote: 'От аллергических реакций',
  },
  {
    name: 'Фенистил гель',
    category: 'allergy',
    defaultNote: 'При укусах насекомых и кожном зуде',
  },
  {
    name: 'Смекта',
    category: 'digestion',
    defaultNote: 'Сорбент при расстройстве желудка',
  },
  {
    name: 'Полисорб',
    category: 'digestion',
    defaultNote: 'Энтеросорбент при отравлении',
  },
  {
    name: 'Регидрон',
    category: 'digestion',
    defaultNote: 'Для восстановления водного баланса',
  },
  {
    name: 'Панкреатин (Мезим)',
    category: 'digestion',
    defaultNote: 'Ферменты для пищеварения',
  },
  {
    name: 'Хлоргексидин 0.05%',
    category: 'first_aid',
    defaultNote: 'Для обработки ссадин и ран',
  },
  {
    name: 'Перекись водорода 3%',
    category: 'first_aid',
    defaultNote: 'Обработка мелких порезов',
  },
  {
    name: 'Пантенол крем',
    category: 'first_aid',
    defaultNote: 'При ожогах и раздражении кожи',
  },
  {
    name: 'Бактерицидный пластырь',
    category: 'first_aid',
    defaultNote: 'Набор разных размеров',
  },
  {
    name: 'Витамин D3 капли',
    category: 'vitamins',
    defaultNote: 'Ежедневная профилактика',
    defaultPaoDays: 180,
  },
];
