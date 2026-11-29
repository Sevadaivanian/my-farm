// Centralized configuration for "Покоритель мира" (World Conqueror Strategy)

export const COUNTRIES = {
  ru: {
    id: 'ru',
    name: 'Россия',
    flag: '🇷🇺',
    color: '#2d7ff9',
    startProvince: 'east_europe',
    bonusText: '+25% к добыче ресурсов',
    bonuses: { resourceMult: 1.25, coinMult: 1, buildCostMult: 1, infantryMult: 1, tankMult: 1, airMult: 1 },
  },
  us: {
    id: 'us',
    name: 'США',
    flag: '🇺🇸',
    color: '#3b82f6',
    startProvince: 'north_america',
    bonusText: '+25% к доходу казны',
    bonuses: { resourceMult: 1, coinMult: 1.25, buildCostMult: 1, infantryMult: 1, tankMult: 1, airMult: 1 },
  },
  cn: {
    id: 'cn',
    name: 'Китай',
    flag: '🇨🇳',
    color: '#ef4444',
    startProvince: 'china',
    bonusText: '-20% стоимость построек',
    bonuses: { resourceMult: 1, coinMult: 1, buildCostMult: 0.8, infantryMult: 1, tankMult: 1, airMult: 1 },
  },
  de: {
    id: 'de',
    name: 'Германия',
    flag: '🇩🇪',
    color: '#eab308',
    startProvince: 'west_europe',
    bonusText: '+25% к силе танков',
    bonuses: { resourceMult: 1, coinMult: 1, buildCostMult: 1, infantryMult: 1, tankMult: 1.25, airMult: 1 },
  },
  tr: {
    id: 'tr',
    name: 'Турция',
    flag: '🇹🇷',
    color: '#f97316',
    startProvince: 'anatolia',
    bonusText: '+25% к силе пехоты',
    bonuses: { resourceMult: 1, coinMult: 1, buildCostMult: 1, infantryMult: 1.25, tankMult: 1, airMult: 1 },
  },
  jp: {
    id: 'jp',
    name: 'Япония',
    flag: '🇯🇵',
    color: '#ec4899',
    startProvince: 'japan',
    bonusText: '+25% к силе авиации',
    bonuses: { resourceMult: 1, coinMult: 1, buildCostMult: 1, infantryMult: 1, tankMult: 1, airMult: 1.25 },
  },
  br: {
    id: 'br',
    name: 'Бразилия',
    flag: '🇧🇷',
    color: '#22c55e',
    startProvince: 'south_america',
    bonusText: '+15% к казне и ресурсам',
    bonuses: { resourceMult: 1.15, coinMult: 1.15, buildCostMult: 1, infantryMult: 1, tankMult: 1, airMult: 1 },
  },
  in: {
    id: 'in',
    name: 'Индия',
    flag: '🇮🇳',
    color: '#a855f7',
    startProvince: 'india',
    bonusText: '+20% пехоты и -15% стройка',
    bonuses: { resourceMult: 1, coinMult: 1, buildCostMult: 0.85, infantryMult: 1.2, tankMult: 1, airMult: 1 },
  },
};

export const UNITS = {
  infantry: { id: 'infantry', name: 'Пехота', icon: '🪖', power: 10, costCoins: 50, costRes: 15 },
  tank: { id: 'tank', name: 'Танки', icon: '🛡️', power: 45, costCoins: 180, costRes: 60 },
  air: { id: 'air', name: 'Авиация', icon: '✈️', power: 120, costCoins: 450, costRes: 150 },
};

export const BUILDINGS = {
  factory: { id: 'factory', name: 'Завод', icon: '🏭', desc: '+18 💰/мин', baseCoins: 100, baseRes: 20, coinIncome: 18, resIncome: 0 },
  mine: { id: 'mine', name: 'Вышка', icon: '🛢️', desc: '+12 🛢️/мин', baseCoins: 90, baseRes: 15, coinIncome: 0, resIncome: 12 },
  fort: { id: 'fort', name: 'Форт', icon: '🏰', desc: '+30 к обороне', baseCoins: 120, baseRes: 35, coinIncome: 0, resIncome: 0 },
};

// 18 connected strategic provinces on a stylized 360x260 world SVG map
export const PROVINCES = [
  { id: 'north_america', name: 'Сев. Америка', x: 55, y: 78, defense: 90, coinBonus: 22, resBonus: 12, neighbors: ['south_america', 'west_europe', 'japan'], poly: '12,38 98,28 112,86 78,124 22,108' },
  { id: 'south_america', name: 'Юж. Америка', x: 86, y: 185, defense: 75, coinBonus: 14, resBonus: 16, neighbors: ['north_america', 'west_africa'], poly: '64,132 108,140 120,192 92,245 62,216' },
  { id: 'scandinavia', name: 'Скандинавия', x: 175, y: 42, defense: 80, coinBonus: 16, resBonus: 14, neighbors: ['west_europe', 'east_europe'], poly: '150,20 198,18 204,58 158,64' },
  { id: 'west_europe', name: 'Зап. Европа', x: 162, y: 90, defense: 110, coinBonus: 24, resBonus: 8, neighbors: ['north_america', 'scandinavia', 'east_europe', 'mediterranean', 'west_africa'], poly: '132,68 182,66 184,114 134,112' },
  { id: 'east_europe', name: 'Вост. Европа', x: 214, y: 76, defense: 100, coinBonus: 18, resBonus: 16, neighbors: ['scandinavia', 'west_europe', 'mediterranean', 'anatolia', 'siberia'], poly: '184,56 244,44 246,102 186,106' },
  { id: 'mediterranean', name: 'Юж. Европа', x: 176, y: 126, defense: 85, coinBonus: 18, resBonus: 8, neighbors: ['west_europe', 'east_europe', 'anatolia', 'north_africa'], poly: '146,114 202,108 202,138 148,138' },
  { id: 'west_africa', name: 'Зап. Африка', x: 150, y: 174, defense: 60, coinBonus: 10, resBonus: 14, neighbors: ['south_america', 'west_europe', 'north_africa', 'south_africa'], poly: '126,144 172,144 176,198 134,196' },
  { id: 'north_africa', name: 'Сев. Африка', x: 196, y: 162, defense: 70, coinBonus: 12, resBonus: 16, neighbors: ['mediterranean', 'west_africa', 'middle_east', 'south_africa'], poly: '174,142 222,142 220,186 176,188' },
  { id: 'south_africa', name: 'Юж. Африка', x: 188, y: 218, defense: 65, coinBonus: 12, resBonus: 18, neighbors: ['west_africa', 'north_africa'], poly: '164,192 214,190 206,246 172,242' },
  { id: 'anatolia', name: 'Малая Азия', x: 228, y: 118, defense: 95, coinBonus: 16, resBonus: 14, neighbors: ['east_europe', 'mediterranean', 'middle_east', 'central_asia'], poly: '204,104 252,104 252,136 204,136' },
  { id: 'middle_east', name: 'Бл. Восток', x: 244, y: 158, defense: 115, coinBonus: 16, resBonus: 28, neighbors: ['anatolia', 'north_africa', 'central_asia', 'india'], poly: '222,138 268,138 268,182 224,182' },
  { id: 'siberia', name: 'Сибирь', x: 278, y: 54, defense: 95, coinBonus: 12, resBonus: 26, neighbors: ['east_europe', 'central_asia', 'far_east', 'china'], poly: '246,24 314,22 312,86 248,88' },
  { id: 'central_asia', name: 'Центр. Азия', x: 266, y: 106, defense: 85, coinBonus: 14, resBonus: 18, neighbors: ['anatolia', 'middle_east', 'siberia', 'china', 'india'], poly: '248,88 292,88 292,132 252,132' },
  { id: 'india', name: 'Индия', x: 284, y: 162, defense: 110, coinBonus: 22, resBonus: 14, neighbors: ['middle_east', 'central_asia', 'china', 'se_asia'], poly: '268,134 306,134 302,192 270,186' },
  { id: 'china', name: 'Китай', x: 316, y: 114, defense: 135, coinBonus: 26, resBonus: 18, neighbors: ['siberia', 'central_asia', 'india', 'se_asia', 'far_east', 'japan'], poly: '294,86 342,88 338,142 296,136' },
  { id: 'far_east', name: 'Д. Восток', x: 334, y: 54, defense: 90, coinBonus: 12, resBonus: 20, neighbors: ['siberia', 'china', 'japan'], poly: '314,24 354,28 352,86 314,84' },
  { id: 'japan', name: 'Япония', x: 348, y: 114, defense: 125, coinBonus: 24, resBonus: 10, neighbors: ['far_east', 'china', 'north_america'], poly: '342,92 358,92 356,134 340,132' },
  { id: 'se_asia', name: 'Юго-Вост. Азия', x: 322, y: 176, defense: 80, coinBonus: 16, resBonus: 16, neighbors: ['india', 'china'], poly: '306,144 344,148 342,202 304,194' },
];
