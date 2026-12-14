'use strict';
// Baseline for 10 billion solar masses, spin 0.6 and inclination 12°.
const levelEightChecks = [
  {
    "limit": 0.003,
    "radius": 5877324627448159,
    "lag": 0.0037753011620828216,
    "result": {
      "minimum": 2864697064000919,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 0.9304499461879486,
        "gap": 142565738616.87912,
        "worstSpacing": 0.04291097217014639,
        "worstRadial": 0.009736285761139829,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 0.9304499461880599,
        "gap": 142564501043.0031,
        "worstSpacing": 0.04291924484054088,
        "worstRadial": 0.009751717978090824,
        "contact": false
      }
    }
  },
  {
    "limit": 0.004,
    "radius": 5339930259818299,
    "lag": 0.0041559340157881625,
    "result": {
      "minimum": 2602710075177025.5,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 1.0747575744646813,
        "gap": 140037337839.49478,
        "worstSpacing": 0.05981228744658318,
        "worstRadial": 0.013170829321685895,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 1.07475757446481,
        "gap": 140034389971.94217,
        "worstSpacing": 0.05983199272406359,
        "worstRadial": 0.013185932536504685,
        "contact": false
      }
    }
  },
  {
    "limit": 0.005,
    "radius": 4957172871439560,
    "lag": 0.00447745717145732,
    "result": {
      "minimum": 2416110700531386,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 1.201960454477104,
        "gap": 137373159516.85413,
        "worstSpacing": 0.07762121955353374,
        "worstRadial": 0.016679200389514426,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 1.2019604544772478,
        "gap": 137371011679.7437,
        "worstSpacing": 0.07763557695782286,
        "worstRadial": 0.016693882235390367,
        "contact": false
      }
    }
  },
  {
    "limit": 0.006,
    "radius": 4664895332121451,
    "lag": 0.004758575113759289,
    "result": {
      "minimum": 2273621472723589.5,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 1.31701117027911,
        "gap": 134604165812.03828,
        "worstSpacing": 0.09613079921438816,
        "worstRadial": 0.02027939227806219,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 1.3170111702792675,
        "gap": 134599693167.10498,
        "worstSpacing": 0.09616069699911167,
        "worstRadial": 0.02029355060370852,
        "contact": false
      }
    }
  },
  {
    "limit": 0.007,
    "radius": 4431265048342686.5,
    "lag": 0.005010010240903969,
    "result": {
      "minimum": 2159723572692769.5,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 1.4228521693811274,
        "gap": 131747929575.80095,
        "worstSpacing": 0.11522355917729676,
        "worstRadial": 0.024574705244028605,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 1.4228521693812972,
        "gap": 131741482085.48325,
        "worstSpacing": 0.11526665798804536,
        "worstRadial": 0.02455197096659123,
        "contact": false
      }
    }
  },
  {
    "limit": 0.01,
    "radius": 3934570399392235,
    "lag": 0.0056440136391612715,
    "result": {
      "minimum": 1917578272601243.2,
      "coarse": {
        "innerCycles": 24,
        "outerCycles": 1.7015869286736234,
        "gap": 2018680399.7421436,
        "worstSpacing": 5.541686984312732,
        "worstRadial": 1.1935418807636209,
        "contact": false
      },
      "fine": {
        "innerCycles": 24,
        "outerCycles": 1.7015869286738268,
        "gap": 1094488083.6058855,
        "worstSpacing": 516.9931093245617,
        "worstRadial": 262.9124666784962,
        "contact": false
      }
    }
  }
];
