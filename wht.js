// 프리랜서 3.3%·2.2%·8.8% 원천징수 계산 — 확인일 2026-12-08
// 사업소득 원천징수세율: 소득세법 129조①3호 100분의 3(현행). 2026-12-02 국회 본회의 통과 개정으로 2027-01-01 이후 '지급분'부터
//   인적용역 사업소득 100분의 2(보도: 국제뉴스·비건뉴스 2026-12-05). 보험판매·방문판매·음료품배달은 3% 유지(재경부 확정안, 택스넷).
//   shortcut: 개정 공포본 조문 미확인(law.go.kr 12-08 현재 개정 전 문구) → plan 35(12-31)에서 공포본으로 재확인.
// 기타소득: 129조①6호 라목 100분의 20, 필요경비 60%(시행령 87조 1의2호) → 지급액의 8% + 지방 0.8%.
//   과세최저한: 84조 — 기타소득금액(지급액−필요경비) 건별 5만원 이하면 과세 안 함(지급액 125,000원 이하).
// 소액부징수: 86조1호 — 원천징수세액 1천원 미만이면 징수 안 함. 단 계속·반복 인적용역 사업소득은 제외(시행령 149조의3, 2024-02-29 신설).
// 지방소득세: 지방세법 103조의13 — 소득세 원천징수액의 10%. 끝수: 10원 미만 버림(국고금 관리법 47조, 지방소득세도 같은 방식 — 가정).
var KINDS = {
  biz27: { name: '프리랜서 사업소득 (2027년 1월 1일 이후 지급)', bp: 200 },  // bp = 지급액 대비 소득세율 ×10000
  biz26: { name: '프리랜서 사업소득 (2026년 12월 31일까지 지급)', bp: 300 },
  keep: { name: '보험설계사·방문판매원·음료배달원 (3% 유지)', bp: 300 },
  other: { name: '기타소득 — 일시 강연료·원고료·심사료 (8.8%)', bp: 800 }  // 20% × (1−60%)
};
// pay = 지급액(원, 정수). oneOff = 일회성(계속·반복 아님)이라 소액부징수 대상인지
function withhold(pay, kind, oneOff) {
  pay = Math.floor(pay);
  var k = KINDS[kind], exempt = '';
  var tax = Math.floor(pay * k.bp / 100000) * 10;  // 정수 연산으로 10원 미만 버림
  if (kind === 'other' && pay * 4 <= 500000) { tax = 0; exempt = '과세최저한 (기타소득금액 5만원 이하)'; }
  else if (tax < 1000 && tax > 0 && (oneOff || kind === 'other')) { tax = 0; exempt = '소액부징수 (소득세 1천원 미만)'; }
  var local = Math.floor(tax / 100) * 10;
  return { pay: pay, tax: tax, local: local, total: tax + local, net: pay - tax - local, exempt: exempt,
    otherIncome: kind === 'other' ? pay * 0.4 : 0 };
}
// 세후 실수령액 net을 받으려면 얼마를 지급해야 하나(가장 작은 지급액). 끝수 때문에 정확히 그 금액이 안 나올 수 있다
function grossFor(net, kind, oneOff) {
  net = Math.floor(net);
  var eff = KINDS[kind].bp * 1.1 / 10000, g0 = Math.floor(net / (1 - eff)), cands = [net];
  for (var g = Math.max(net, g0 - 60); g <= g0 + 60; g++) cands.push(g);
  var exact = null, exactMax = null, over = null;
  cands.forEach(function (g) {
    var r = withhold(g, kind, oneOff).net;
    if (r === net && (exact === null || g < exact)) exact = g;
    if (r === net && (exactMax === null || g > exactMax)) exactMax = g;
    if (r >= net && (over === null || g < over)) over = g;
  });
  var gross = exact !== null ? exact : over;
  return { gross: gross, max: exactMax, exact: exact !== null, result: withhold(gross, kind, oneOff) };
}
if (typeof module !== 'undefined') module.exports = { KINDS: KINDS, withhold: withhold, grossFor: grossFor };

// 검증: node wht.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert');
  // 100만원: 3.3% → 30,000+3,000, 실수령 967,000 / 2.2% → 20,000+2,000, 978,000 (보도 예시 100만원당 1만1천원 차이)
  var x = withhold(1000000, 'biz26'); a.deepStrictEqual([x.tax, x.local, x.net], [30000, 3000, 967000]);
  x = withhold(1000000, 'biz27'); a.deepStrictEqual([x.tax, x.local, x.net], [20000, 2000, 978000]);
  a.strictEqual(withhold(1000000, 'biz27').net - withhold(1000000, 'biz26').net, 11000);
  // 끝수 버림: 1,234,567원 3% = 37,037.01 → 37,030, 지방 3,703 → 3,700
  x = withhold(1234567, 'biz26'); a.deepStrictEqual([x.tax, x.local], [37030, 3700]);
  x = withhold(1234567, 'biz27'); a.deepStrictEqual([x.tax, x.local], [24690, 2460]);  // 24,691.34 → 24,690, 2,469 → 2,460
  // 기타소득 100만원: 기타소득금액 40만 × 20% = 80,000 + 8,000 = 88,000(8.8%)
  x = withhold(1000000, 'other'); a.deepStrictEqual([x.tax, x.local, x.net], [80000, 8000, 912000]);
  // 과세최저한: 125,000원 → 기타소득금액 5만원 → 0원, 125,001원 → 50,000.4원 초과 → 10,000+1,000
  a.strictEqual(withhold(125000, 'other').total, 0); a.ok(withhold(125000, 'other').exempt);
  a.strictEqual(withhold(125001, 'other').total, 11000);
  // 소액부징수: 3만원 3% = 900원. 계속·반복이면 그대로 떼고(900+90), 일회성이면 0
  a.strictEqual(withhold(30000, 'biz26').total, 990);
  a.strictEqual(withhold(30000, 'biz26', true).total, 0);
  a.strictEqual(withhold(40000, 'biz26', true).total, 1200 + 120);  // 1,200원은 1천원 이상이라 징수
  a.strictEqual(withhold(49990, 'biz27', true).total, 0);           // 999.8 → 990원 < 1천원
  // 역산: 끝수 버림 때문에 실수령액 하나에 지급액이 여러 개 대응한다.
  // 3.3%: 999,980원도 29,990+2,990을 떼면 967,000원 → 999,980~1,000,000원
  var gr = grossFor(967000, 'biz26'); a.deepStrictEqual([gr.gross, gr.max], [999980, 1000000]);
  gr = grossFor(978000, 'biz27'); a.ok(gr.gross <= 1000000 && gr.max >= 1000000 && gr.exact);
  gr = grossFor(912000, 'other'); a.deepStrictEqual([gr.gross, gr.max], [999980, 1000000]);  // 79,990+7,990
  a.strictEqual(grossFor(100000, 'other').gross, 100000);  // 과세최저한 안이면 그대로
  // 본문 예시: 세후 100만원 → 2.2% 1,022,480원, 3.3% 1,034,120원
  a.strictEqual(grossFor(1000000, 'biz27').gross, 1022480); a.strictEqual(grossFor(1000000, 'biz26').gross, 1034120);
  // 역산 전수 대조: 무작위 실수령액마다 가장 작은 지급액을 완전 탐색과 비교
  var kinds = Object.keys(KINDS), seed = 7, rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (var i = 0; i < 300; i++) {
    var kd = kinds[i % 4], one = i % 3 === 0, t = 1000 + Math.floor(rnd() * 3000000), r = grossFor(t, kd, one), best = null, bestOver = null;
    for (var g = t; g <= t * 1.1 + 100; g++) { var v = withhold(g, kd, one).net; if (v === t && best === null) best = g; if (v >= t && bestOver === null) bestOver = g; if (best !== null) break; }
    a.strictEqual(r.gross, best !== null ? best : bestOver, kd + ' ' + t);
    a.ok(r.result.net >= t);
  }
  a.strictEqual(KINDS.biz27.bp, 200); a.strictEqual(KINDS.biz26.bp, 300); a.strictEqual(KINDS.other.bp, 800);
  console.log('ok 원천징수 검증 통과');
}
