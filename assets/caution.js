// 조심할 조합: 식약처 DUR '병용금기'에는 없지만 허가사항에서 함께 쓸 때 주의하라고 하는 대표 조합.
// /find/check/ 와 가족 약 지갑이 함께 씀. 성분 id는 drug-adr data/index.json. 고치면 신경과 전문의 감수를 받을 것.
(function () {
  var THIN = ['warfarin', 'apixaban', 'rivaroxaban', 'edoxaban', 'dabigatran', 'heparin', 'enoxaparin', 'dalteparin', 'nadroparin', 'bemiparin', 'fondaparinux',
    'aspirin', 'clopidogrel', 'ticagrelor', 'prasugrel', 'ticlopidine', 'cilostazol', 'triflusal'];
  var NSAID = ['ibuprofen', 'dexibuprofen', 'naproxen', 'loxoprofen', 'ketoprofen', 'dexketoprofen', 'zaltoprofen', 'pelubiprofen', 'aceclofenac', 'diclofenac',
    'meloxicam', 'piroxicam', 'piroxicam beta-cyclodextrin', 'celecoxib', 'etoricoxib', 'polmacoxib', 'ketorolac tromethamine', 'indometacin', 'sulindac',
    'nabumetone', 'etodolac', 'talniflumate', 'morniflumate'];
  var SLEEPY = ['zolpidem', 'eszopiclone', 'alprazolam', 'lorazepam', 'clonazepam', 'diazepam', 'bromazepam', 'flurazepam', 'flunitrazepam', 'etizolam',
    'triazolam', 'midazolam', 'phenobarbital', 'pentobarbital', 'codeine', 'dihydrocodeine', 'tramadol', 'oxycodone', 'morphine', 'fentanyl', 'hydromorphone', 'tapentadol'];
  var RULES = [
    { name: '피가 잘 멎지 않을 수 있는 조합', a: THIN, b: THIN.concat(NSAID),
      why: '피를 묽게 하는 약끼리, 또는 소염진통제와 함께 먹으면 위장 출혈 같은 출혈 위험이 커질 수 있어요. 약국에서 진통제를 살 때 먹는 약을 꼭 알려 주세요. 검은 변이나 멈추지 않는 피가 있으면 바로 병원에 가세요.' },
    { name: '졸림이 심해질 수 있는 조합', a: SLEEPY, b: SLEEPY,
      why: '수면제·안정제·마약성 진통제를 함께 먹으면 많이 졸리고 넘어지거나 숨이 약해질 수 있어요. 술은 마시지 마세요. 깨워도 잘 일어나지 못하거나 숨이 약하면 바로 119에 연락하세요.' },
    { name: '약효가 줄 수 있는 조합', a: ['clopidogrel'], b: ['omeprazole', 'esomeprazole'],
      why: '오메프라졸·에스오메프라졸은 클로피도그렐의 효과를 줄일 수 있어요. 다른 위장약으로 바꿀 수 있는지 의사에게 물어보세요.' }
  ];
  // items: [{ids:[...]}] → [{name, why, items:[걸린 약들]}] (서로 다른 약, 서로 다른 성분끼리만)
  window.LamplitCaution = function (items) {
    return RULES.map(function (r) {
      var hit = [];
      items.forEach(function (p, i) {
        items.forEach(function (q, j) {
          if (i === j) return;
          var ok = p.ids.some(function (x) { return r.a.indexOf(x) >= 0 && q.ids.some(function (y) { return x !== y && r.b.indexOf(y) >= 0; }); });
          if (ok) [p, q].forEach(function (z) { if (hit.indexOf(z) < 0) hit.push(z); });
        });
      });
      return { name: r.name, why: r.why, items: hit };
    }).filter(function (r) { return r.items.length; });
  };
})();
