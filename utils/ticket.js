// Выигрышные комбинации и размеры призов для автоматической проверки билетов
// Билет стоит 5 руб. Призы: 2.5 (25%), 5 (15%), 10 (8%), 50 (3%), 100 (1%), 250 (0.5%), нет выигрыша (47.5%)
const WINNING_SETS = [
  { numbers: [1, 2, 3, 4, 5, 6], prize: 250, weight: 0.005 },      // 0.5% - джекпот
  { numbers: [7, 14, 21, 28, 35, 42], prize: 100, weight: 0.01 },    // 1%
  { numbers: [3, 12, 23, 31, 38, 45], prize: 50, weight: 0.03 },     // 3%
  { numbers: [2, 9, 17, 28, 33, 41], prize: 10, weight: 0.08 },      // 8%
  { numbers: [5, 11, 22, 29, 40, 47], prize: 5, weight: 0.15 },      // 15%
  { numbers: [8, 17, 24, 30, 36, 43], prize: 2.5, weight: 0.25 },    // 25%
];

const TICKET_LIFETIME_DAYS = 90;

// Генератор шести уникальных чисел в диапазоне от 1 до 49
function generateNumbers() {
  const numbers = [];

  while (numbers.length < 6) {
    const number = Math.floor(Math.random() * 49) + 1;
    if (!numbers.includes(number)) {
      numbers.push(number);
    }
  }

  return numbers.sort((a, b) => a - b);
}

function checkNumbers(numbers) {
  if (!Array.isArray(numbers) || numbers.length !== 6) {
    return false;
  }

  for (let i = 0; i < numbers.length; i += 1) {
    if (!Number.isInteger(numbers[i])) return false;
    if (numbers[i] < 1 || numbers[i] > 49) return false;
    if (numbers.indexOf(numbers[i]) !== i) return false;
  }

  return true;
}

function sameNumbers(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }

  const left = [...a].map(Number).sort((x, y) => x - y);
  const right = [...b].map(Number).sort((x, y) => x - y);
  return left.every((value, index) => value === right[index]);
}

function evaluateTicket(numbers, purchaseDate = new Date()) {
  const purchased = new Date(purchaseDate);
  const ageDays = (Date.now() - purchased.getTime()) / (1000 * 60 * 60 * 24);

  if (Number.isFinite(ageDays) && ageDays > TICKET_LIFETIME_DAYS) {
    return { status: 'expired', prizeAmount: 0 };
  }

  for (const set of WINNING_SETS) {
    if (sameNumbers(numbers, set.numbers)) {
      return { status: 'winner', prizeAmount: set.prize };
    }
  }

  return { status: 'active', prizeAmount: 0 };
}

// Функция для генерации случайного билета с учетом весов призов
function generateWeightedTicket() {
  const rand = Math.random();
  let cumulative = 0;
  
  for (const set of WINNING_SETS) {
    cumulative += set.weight;
    if (rand < cumulative) {
      return { numbers: [...set.numbers], prize: set.prize };
    }
  }
  
  // Нет выигрыша (47.5%)
  return { numbers: generateNumbers(), prize: 0 };
}

module.exports = {
  WINNING_SETS,
  generateNumbers,
  checkNumbers,
  sameNumbers,
  evaluateTicket,
  generateWeightedTicket
};