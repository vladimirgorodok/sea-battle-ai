// Разбор голосовых/текстовых команд: координата выстрела и ответ на загадку.

const CYR_LETTERS = 'а|бэ|бе|б|вэ|ве|в|гэ|ге|г|дэ|де|д|е|жэ|же|ж|зэ|зе|з|и|ка|к';
const CYR_NUMBERS =
  'десять|девять|восемь|семь|шесть|пять|четыре|три|два|две|один|одна|' +
  'десятый|девятый|восьмой|седьмой|шестой|пятый|четвертый|третий|второй|первый|10|[1-9]';
const CYR_LETTERS_RE = new RegExp(`(?:^|[^а-я0-9])(${CYR_LETTERS})[\\s-]*(${CYR_NUMBERS})(?![а-я0-9])`);

const LETTER_TO_COL = {
  а: 0,
  б: 1, бэ: 1, бе: 1,
  в: 2, вэ: 2, ве: 2,
  г: 3, гэ: 3, ге: 3,
  д: 4, дэ: 4, де: 4,
  е: 5,
  ж: 6, жэ: 6, же: 6,
  з: 7, зэ: 7, зе: 7,
  и: 8,
  к: 9, ка: 9,
};

const NUMBER_TO_ROW = {
  1: 1, один: 1, одна: 1, первый: 1,
  2: 2, два: 2, две: 2, второй: 2,
  3: 3, три: 3, третий: 3,
  4: 4, четыре: 4, четвертый: 4,
  5: 5, пять: 5, пятый: 5,
  6: 6, шесть: 6, шестой: 6,
  7: 7, семь: 7, седьмой: 7,
  8: 8, восемь: 8, восьмой: 8,
  9: 9, девять: 9, девятый: 9,
  10: 10, десять: 10, десятый: 10,
};

const CYR_ORDINAL = {
  1: 0, первый: 0, первая: 0, первое: 0, один: 0, одна: 0,
  2: 1, второй: 1, вторая: 1, второе: 1, два: 1, две: 1,
  3: 2, третий: 2, третья: 2, третье: 2, три: 2,
  4: 3, четвертый: 3, четвертая: 3, четвертое: 3, четыре: 3,
};

export function normalizeRu(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/zh/g, 'ж')
    .replace(/[abvgdezik]/g, (char) => ({
      a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', k: 'к',
    })[char])
    .replace(/[.,!?;:«»"'()\[\]…—–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCoordinate(text) {
  const normalized = normalizeRu(text);
  const match = normalized.match(CYR_LETTERS_RE);
  if (!match) return null;
  const col = LETTER_TO_COL[match[1]];
  const row = NUMBER_TO_ROW[match[2]];
  if (col === undefined || row === undefined) return null;
  return (row - 1) * 10 + col;
}

export function matchRiddleOption(riddle, text) {
  const normalized = normalizeRu(text);
  if (!normalized) return -1;

  let best = -1;
  let bestLength = 0;
  riddle.options.forEach((option, index) => {
    const variants = [option.label, ...(option.aliases || [])].map(normalizeRu);
    for (const variant of variants) {
      if (variant.length >= 3 && normalized.includes(variant) && variant.length > bestLength) {
        best = index;
        bestLength = variant.length;
      }
    }
  });
  if (best !== -1) return best;

  const tokens = normalized.split(' ');
  for (const token of tokens) {
    if (token in CYR_ORDINAL && CYR_ORDINAL[token] < riddle.options.length) {
      return CYR_ORDINAL[token];
    }
  }
  return -1;
}

// Ответ на загадку для озвучки: «вариант два» и т.п. не нужен — просто выбор по индексу.
export function riddleOptionWords(index) {
  return ['первый', 'второй', 'третий', 'четвертый'][index] || String(index + 1);
}
