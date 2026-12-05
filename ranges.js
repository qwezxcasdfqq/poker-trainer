// =====================================================================
//  ПРЕФЛОП-ЧАРТЫ ХЕДЗ-АПА (упрощённые, в духе GTO — не выгрузка солвера)
// =====================================================================
//
//  Как читать и править:
//   • Для каждого спота список "order": [действие, диапазон].
//     Рука получает ПЕРВОЕ действие, в чей диапазон она попала.
//   • Все остальные руки получают действие "rest".
//
//  Запись диапазонов:
//   22+        все пары от 22 до AA
//   55-99      пары от 55 до 99
//   A2s+       A2s, A3s ... AKs (одномастные)
//   T8o+       T8o, T9o (разномастные, до ранга ниже старшей карты)
//   A5s-A2s    A5s, A4s, A3s, A2s
//   AK         и AKs, и AKo
//
//  Действия: fold, check, call, limp, raise, 3bet, 4bet, allin
// =====================================================================

const RANGES = {
  // ------------------------------------------------------------ 100bb
  100: {
    SB_OPEN: {
      order: [
        ["raise", "22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q2o+, J2s+, J4o+, T2s+, T5o+, 92s+, 95o+, 82s+, 85o+, 72s+, 74o+, 62s+, 64o+, 52s+, 53o+, 42s+, 32s"],
      ],
      rest: "fold",
    },
    BB_VS_RAISE: {
      order: [
        ["3bet", "88+, A9s+, A5s-A2s, ATo+, KTs+, KQo, QJs, JTs, K6s-K4s, 76s, 65s, 54s"],
        ["call", "22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q5o+, J2s+, J6o+, T2s+, T6o+, 92s+, 96o+, 82s+, 86o+, 73s+, 75o+, 62s+, 64o+, 52s+, 54o, 42s+, 32s"],
      ],
      rest: "fold",
    },
    SB_VS_3BET: {
      order: [
        ["4bet", "QQ+, AK, A5s-A4s"],
        ["call", "22-JJ, A2s+, A8o+, K5s+, K9o+, Q8s+, QTo+, J8s+, JTo, T7s+, T9o, 96s+, 85s+, 75s+, 64s+, 53s+, 43s"],
      ],
      rest: "fold",
    },
    BB_VS_4BET: {
      order: [
        ["allin", "QQ+, AKs"],
        ["call", "JJ, AKo, AQs"],
      ],
      rest: "fold",
    },
    SB_VS_5BET: {
      order: [["call", "QQ+, AK"]],
      rest: "fold",
    },
  },

  // ------------------------------------------------------------- 40bb
  40: {
    SB_OPEN: {
      order: [
        ["raise", "66+, A2s+, A7o+, K7s+, KTo+, Q9s+, QJo, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s"],
        ["limp", "22-55, A2o-A6o, K2s-K6s, K2o-K9o, Q2s-Q8s, Q2o-QTo, J2s-J8s, J4o-JTo, T2s-T7s, T5o-T9o, 92s-96s, 95o-98o, 82s-85s, 85o-87o, 72s-74s, 74o-76o, 62s-63s, 64o-65o, 52s-53s, 54o, 42s-43s, 32s"],
      ],
      rest: "fold",
    },
    BB_VS_RAISE: {
      order: [
        ["3bet", "TT+, ATs+, AJo+, KQs, A5s-A2s, K5s-K4s, 76s, 65s, 54s"],
        ["call", "22+, A2s+, A2o+, K2s+, K3o+, Q2s+, Q6o+, J3s+, J7o+, T5s+, T7o+, 95s+, 97o+, 84s+, 86o+, 74s+, 76o, 63s+, 65o, 53s+, 43s"],
      ],
      rest: "fold",
    },
    BB_VS_LIMP: {
      order: [
        ["raise", "88+, A8s+, ATo+, KTs+, KJo+, QJs, A5s-A2s, K4s-K2s, Q5s-Q4s, J7s-J6s, T7s, 96s, 85s"],
      ],
      rest: "check",
    },
    SB_VS_3BET: {
      order: [
        ["allin", "88+, AJs+, AQo+, A5s-A4s, KQs"],
        ["call", "66-77, ATs-A9s, AJo, KJs-KTs, QJs, JTs, T9s, 98s"],
      ],
      rest: "fold",
    },
    SB_LIMP_VS_ISO: {
      order: [
        ["allin", "33-55, A4o-A6o, K6s-K5s, K9o, QTo"],
        ["call", "22, A2o-A3o, K2s-K4s, K8o, Q6s-Q8s, J6s-J8s, JTo, T6s-T7s, T9o, 96s, 98o, 85s, 87o, 74s, 76o, 63s, 65o, 53s, 43s"],
      ],
      rest: "fold",
    },
    BB_VS_3BET_JAM: {
      order: [["call", "TT+, AJs+, AQo+"]],
      rest: "fold",
    },
    BB_ISO_VS_JAM: {
      order: [["call", "88+, A2s+, ATo+, KTs+, KJo+, QJs"]],
      rest: "fold",
    },
  },

  // ------------------------------------------------------------- 20bb
  20: {
    SB_OPEN: {
      order: [
        ["raise", "66+, A8s+, A9o+, K9s+, KJo+, QTs+, QJo, JTs, T9s, K5s-K2s, Q6s-Q4s, J6s-J5s, T6s, 96s, 85s, 74s, 63s, 53s"],
        ["allin", "22-55, A2s-A7s, A2o-A8o, KTo"],
        ["limp", "K6s-K8s, K2o-K9o, Q7s-Q9s, Q2s-Q3s, Q2o-QTo, J7s-J9s, J2s-J4s, J4o-JTo, T7s-T8s, T2s-T5s, T5o-T9o, 97s-98s, 92s-95s, 95o-98o, 86s-87s, 82s-84s, 85o-87o, 75s-76s, 72s-73s, 74o-76o, 64s-65s, 62s, 64o-65o, 54s, 52s, 54o, 42s-43s, 32s"],
      ],
      rest: "fold",
    },
    BB_VS_RAISE: {
      order: [
        ["allin", "55+, A2s+, A9o+, KTs+, KQo, QJs"],
        ["call", "22-44, A2o-A8o, K2s-K9s, K5o-KJo, Q4s-QTs, Q8o-QJo, J6s-JTs, J8o+, T6s+, T8o+, 96s+, 98o, 85s+, 87o, 74s+, 76o, 63s+, 65o, 53s+, 43s"],
      ],
      rest: "fold",
    },
    BB_VS_LIMP: {
      order: [
        ["raise", "99+, AJs+, AQo+, K8o-K5o, Q8s-Q5s, J8s-J6s, T7s-T6s, 97s-96s, 86s, 75s"],
        ["allin", "22-88, A2s-ATs, A2o-AJo, K9s+, KTo+, QTs+, QJo"],
      ],
      rest: "check",
    },
    SB_LIMP_VS_ISO: {
      order: [
        ["allin", "K9s-K7s, KTo-K8o, Q9s-QTs, Q9o-QJo, JTs, J9s, JTo, T9s"],
        ["call", "K6s-K2s, Q8s-Q5s, J8s-J7s, T8s-T7s, 98s-97s, 87s-86s, 76s-75s, 65s-64s, 54s-53s, 43s, J9o, T9o, 98o"],
      ],
      rest: "fold",
    },
    BB_VS_JAM: {
      order: [["call", "22+, A2s+, A5o+, K9s+, KJo+"]],
      rest: "fold",
    },
    SB_VS_JAM: {
      order: [["call", "66+, A7s+, A9o+, KJs+, KQo"]],
      rest: "fold",
    },
    SB_LIMP_VS_JAM: {
      order: [["call", "K8s-K7s, K9o, Q9s, QTo, J9s"]],
      rest: "fold",
    },
    BB_ISO_VS_JAM: {
      order: [["call", "99+, AJs+, AQo+"]],
      rest: "fold",
    },
  },
};
