// Загадки для жеребьёвки. Варианты — «картинки» (эмодзи + подпись).

export const RIDDLES = [
  {
    id: 'time',
    text: 'Что всегда идёт, а с места не сходит?',
    options: [
      { emoji: '⏳', label: 'Время', aliases: ['часы', 'будильник'], correct: true },
      { emoji: '🚂', label: 'Поезд', correct: false },
      { emoji: '🐢', label: 'Черепаха', correct: false },
    ],
    explain: 'Время идёт, а с места не двигается.',
  },
  {
    id: 'pit',
    text: 'Чем больше из неё берёшь, тем больше она становится. Что это?',
    options: [
      { emoji: '🕳️', label: 'Яма', aliases: ['ямка', 'пропасть'], correct: true },
      { emoji: '🎈', label: 'Воздушный шар', correct: false },
      { emoji: '🍰', label: 'Торт', correct: false },
    ],
    explain: 'Чем больше копаешь яму, тем она больше.',
  },
  {
    id: 'mushroom',
    text: 'Что носит шапку, но не имеет головы?',
    options: [
      { emoji: '🍄', label: 'Гриб', aliases: ['грибок'], correct: true },
      { emoji: '🧢', label: 'Кепка', correct: false },
      { emoji: '⛄', label: 'Снеговик', correct: false },
    ],
    explain: 'У гриба есть шляпка, а головы нет.',
  },
  {
    id: 'oriole',
    text: 'Какая птица состоит из буквы и реки?',
    options: [
      { emoji: '🐦', label: 'Иволга', aliases: ['птица иволга'], correct: true },
      { emoji: '🦅', label: 'Орёл', correct: false },
      { emoji: '🐧', label: 'Пингвин', correct: false },
    ],
    explain: 'Буква «И» плюс Волга — получается иволга.',
  },
  {
    id: 'name',
    text: 'Что принадлежит тебе, но другие пользуются этим чаще тебя?',
    options: [
      { emoji: '🏷️', label: 'Твоё имя', aliases: ['имя', 'мое имя'], correct: true },
      { emoji: '🪥', label: 'Зубная щётка', correct: false },
      { emoji: '☂️', label: 'Зонт', correct: false },
    ],
    explain: 'Имя твоё, а зовут тебя им все вокруг.',
  },
  {
    id: 'towel',
    text: 'Что становится мокрым, пока сохнет?',
    options: [
      { emoji: '🧺', label: 'Полотенце', aliases: ['полотенце'], correct: true },
      { emoji: '🏜️', label: 'Пустыня', correct: false },
      { emoji: '🔥', label: 'Костёр', correct: false },
    ],
    explain: 'Полотенце сохнет и мокнет одновременно.',
  },
  {
    id: 'months',
    text: 'Сколько месяцев в году имеют 28 дней?',
    options: [
      { emoji: '1️⃣', label: 'Все двенадцать', aliases: ['двенадцать', 'все месяцы', 'двенадцать месяцев'], correct: true },
      { emoji: '2️⃣', label: 'Только один', correct: false },
      { emoji: '3️⃣', label: 'Ровно два', correct: false },
    ],
    explain: 'В каждом месяце есть 28-е число.',
  },
  {
    id: 'dream',
    text: 'Что можно увидеть с закрытыми глазами?',
    options: [
      { emoji: '🌈', label: 'Сон', aliases: ['сновидение', 'мечта'], correct: true },
      { emoji: '☀️', label: 'Солнце', correct: false },
      { emoji: '🌊', label: 'Море', correct: false },
    ],
    explain: 'Сон приходит только с закрытыми глазами.',
  },
  {
    id: 'umbrella',
    text: 'Что поднимается вверх, когда дождь льёт вниз?',
    options: [
      { emoji: '☂️', label: 'Зонт', aliases: ['зонтик'], correct: true },
      { emoji: '🪁', label: 'Воздушный змей', correct: false },
      { emoji: '🐌', label: 'Улитка', correct: false },
    ],
    explain: 'Зонт открывают вверх, когда дождь идёт вниз.',
  },
  {
    id: 'saw',
    text: 'У чего есть зубы, но нет рта?',
    options: [
      { emoji: '🪚', label: 'Пила', aliases: ['пилка'], correct: true },
      { emoji: '🐊', label: 'Крокодил', correct: false },
      { emoji: '🪥', label: 'Зубная щётка', correct: false },
    ],
    explain: 'У пилы зубы есть, а рта нет.',
  },
  {
    id: 'silence',
    text: 'Что можно разбить, даже не касаясь?',
    options: [
      { emoji: '🤫', label: 'Тишину', aliases: ['тишина', 'тишины'], correct: true },
      { emoji: '🍽️', label: 'Тарелку', correct: false },
      { emoji: '🪟', label: 'Окно', correct: false },
    ],
    explain: 'Тишину разбивают звуком или словом.',
  },
];

export function pickRiddle(rng = Math.random, excludeId = null) {
  const pool = RIDDLES.filter((riddle) => riddle.id !== excludeId);
  const source = pool.length ? pool : RIDDLES;
  const riddle = source[Math.floor(rng() * source.length)];
  const options = riddle.options.map((option) => ({ ...option }));
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { ...riddle, options };
}
