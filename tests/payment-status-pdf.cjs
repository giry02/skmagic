const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createChat(day) {
  class SeoulFixtureClock extends Date {
    constructor(...args) { super(...(args.length ? args : [`2026-11-${day}T02:00:00.000Z`])); }
  }
  const sandbox = vm.createContext({ window: {}, Date: SeoulFixtureClock });
  const source = path.join(__dirname, '..', 'src');
  for (const file of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
    vm.runInContext(fs.readFileSync(path.join(source, file + '.js'), 'utf8'), sandbox);
  }
  return new sandbox.window.SKIXChat(sandbox.window.SKIX_SCENARIOS);
}

function choose(chat, label, values) {
  const state = chat.getState();
  const action = state.actions.find((candidate) => candidate.label === label);
  assert.ok(action, `${state.scenario.no}:${state.screen.id} has no ${label}`);
  return chat.choose(action.id, values);
}

function open(chat, no) {
  chat.start(no);
  choose(chat, 'PASS 본인인증');
  return choose(chat, '본인인증 확인');
}

function details(state) {
  return Object.fromEntries(state.messages.at(-1).items.map(({ title, detail }) => [title, detail]));
}

function chooseAirPay(chat, no) {
  open(chat, no);
  choose(chat, '공기청정기 선택');
  choose(chat, no === 4 ? '요금 납부' : '미납금 납부');
  if (no === 4) choose(chat, '미납요금과 당월 요금 납부');
}

test('eligible transfer and virtual payments preserve both receipt choices and the amount', () => {
  for (const no of [4, 5]) {
    for (const method of ['실시간 계좌이체', '가상계좌']) {
      const amount = no === 4 ? '79,600원' : '59,700원';
      for (const requested of [false, true]) {
        const chat = createChat(30);
        chooseAirPay(chat, no);
        choose(chat, '일회성 납부수단');
        const choice = choose(chat, method);
        assert.ok(choice.messages.at(-1).text.includes(amount));
        const input = choose(chat, requested ? '현금영수증 신청' : '신청 안 함');
        assert.match(input.messages.at(-1).text, requested ? /계약자 명의로 현금영수증을 신청/ : /현금영수증을 신청하지 않았어요/);
        assert.ok(input.fields.every(({ label }) => !/영수증|사업자등록번호/.test(label)));

        let result;
        if (method === '가상계좌') {
          result = choose(chat, '가상계좌 발급', { 은행: '신한은행', '휴대폰 번호': '010-0000-7788' });
          assert.equal(details(result)['납부 상태'], '입금 대기');
          assert.equal(details(result)['안내받을 연락처'], '010-••••-7788');
        } else {
          choose(chat, 'PASS 전자서명', { 은행: '신한은행', 계좌번호: '000000001234', 생년월일: '900101' });
          result = choose(chat, '전자서명 확인');
        }
        assert.equal(details(result)[method === '가상계좌' ? '입금할 금액' : '납부 금액'], amount);
        assert.equal(details(result)['납부 대상'], '공기청정기');
        assert.equal(details(result).현금영수증, requested ? '계약자 명의로 발행 신청' : '발행 신청 안 함');
      }
    }
  }
});

test('receipt choice returns to the eligible third-party tender guidance', () => {
  const chat = createChat(30);
  chooseAirPay(chat, 5);
  choose(chat, '등록 결제수단');
  assert.equal(choose(chat, '가상계좌').screen.id, 'otherPayerReceiptVirtual');
  assert.equal(choose(chat, '뒤로').screen.id, 'otherPayer');
});

test('payment rejection after approval has a separate result and PASS failure can return to the form', () => {
  for (const no of [4, 5]) {
    const chat = createChat(30);
    chooseAirPay(chat, no);
    choose(chat, '일회성 납부수단');
    choose(chat, '실시간 계좌이체');
    choose(chat, '현금영수증 신청');
    const sign = (계좌번호) => choose(chat, 'PASS 전자서명', { 은행: '신한은행', 계좌번호, 생년월일: '900101' });
    const amount = no === 4 ? '79,600원' : '59,700원';
    assert.equal(details(sign('000000000018'))['납부 금액'], amount);
    assert.equal(choose(chat, '전자서명 확인').screen.id, 'commonPassRetry');
    assert.equal(choose(chat, '정보 다시 입력').screen.id, no === 4 ? 'S05' : 'S05T');
    sign('000000000021');
    const failure = choose(chat, '전자서명 확인');
    assert.equal(failure.screen.id, 'paymentTransactionFailed');
    assert.equal(details(failure)['처리 상태'], '납부 실패');
    assert.equal(details(failure)['요청 금액'], amount);
    assert.equal(details(failure).현금영수증, undefined);
    assert.match(details(failure)['납부 방법'], /••••-••••-0021/);
    assert.ok(failure.actions.some(({ label }) => label === '상담 종료'));
    assert.equal(choose(chat, '다른 계약 보기').screen.id, no === 4 ? 'chargeContract' : 'arrearsContract');
  }

  const card = createChat(30);
  open(card, 4);
  choose(card, '직수 정수기 선택');
  choose(card, '요금 납부');
  choose(card, '일회성 납부수단');
  choose(card, '카드');
  choose(card, '신한카드');
  choose(card, 'PASS 본인인증', { 카드번호: '0000000000000021', 유효기간: '12 / 30', 생년월일: '900101' });
  assert.equal(choose(card, '본인인증 확인').screen.id, 'paymentTransactionFailed');
});

test('confirmed payments prevent a duplicate and retain only the unpaid portion across 04 and 05', () => {
  const water = createChat(25);
  open(water, 4);
  choose(water, '직수 정수기 선택');
  choose(water, '요금 납부');
  choose(water, '등록 결제수단');
  choose(water, '신한카드 선택');
  choose(water, 'PASS 본인인증');
  assert.equal(choose(water, '본인인증 확인').screen.id, 'S07');
  choose(water, '다른 계약 보기');
  const paid = choose(water, '직수 정수기 선택');
  assert.equal(paid.screen.id, 'billPaymentAlreadySettled');
  assert.equal(details(paid)['납부 상태'], '납부 완료');
  assert.ok(!paid.actions.some(({ label }) => label === '요금 납부'));

  const air = createChat(25);
  chooseAirPay(air, 5);
  choose(air, '일회성 납부수단');
  choose(air, '실시간 계좌이체');
  choose(air, '신청 안 함');
  choose(air, 'PASS 전자서명', { 은행: '신한은행', 계좌번호: '000000001234', 생년월일: '900101' });
  assert.equal(choose(air, '전자서명 확인').screen.id, 'S07');
  assert.match(details(choose(air, '다른 계약 보기')).공기청정기, /0원 \(당월 미포함\)/);
  assert.equal(choose(air, '공기청정기 선택').screen.id, 'billPaymentAlreadySettled');
  air.start(4);
  const currentOnly = choose(air, '공기청정기 선택');
  assert.equal(currentOnly.screen.id, 'chargeAirCurrent');
  assert.equal(details(currentOnly)['납부 금액'], '19,900원');
  choose(air, '등록 결제수단');
  choose(air, 'KB국민은행 선택');
  choose(air, 'PASS 전자서명');
  choose(air, '전자서명 확인');
  choose(air, '다른 계약 보기');
  assert.equal(choose(air, '공기청정기 선택').screen.id, 'billPaymentAlreadySettled');
});

test('virtual account issuance leaves the selected bill payable', () => {
  const chat = createChat(25);
  chooseAirPay(chat, 4);
  choose(chat, '일회성 납부수단');
  choose(chat, '가상계좌');
  choose(chat, '신청 안 함');
  const issued = choose(chat, '가상계좌 발급', { 은행: '신한은행', '휴대폰 번호': '010-0000-7788' });
  assert.equal(details(issued)['납부 상태'], '입금 대기');
  choose(chat, '다른 계약 보기');
  const selected = choose(chat, '공기청정기 선택');
  assert.equal(selected.screen.id, 'airChargeDetails');
  assert.ok(selected.actions.some(({ label }) => label === '요금 납부'));
});

test('the package triple and cross-package pair show their respective affected products', () => {
  for (const [phone, group, singleResult, affected] of [
    ['010-0000-0022', '패키지', 'packageTripleSingleResult', 2],
    ['010-0000-0023', '크로스 패키지', 'crossPairSingleResult', 1]
  ]) {
    const chat = createChat(30);
    chat.start(8);
    choose(chat, '분리 접수');
    choose(chat, '동의하고 계속');
    const { verification } = choose(chat, '인증번호 받기', { 이름: '김매직', '휴대폰 번호': phone });
    choose(chat, '확인', { 인증번호: verification.code });
    const list = chat.start(7, '위약금을 조회해 주세요');
    assert.equal(list.screen.id, 'S04');
    assert.equal(list.actions.length, 1);
    assert.match(details(list)['초소형 라이트 정수기'], new RegExp(group));
    choose(chat, '초소형 라이트 정수기 선택');
    choose(chat, '선택한 계약만 조회');
    choose(chat, '기준일 선택');
    const single = choose(chat, '위약금 조회', { '해약접수 예정일': '2026-12-02' });
    assert.equal(single.screen.id, singleResult);
    const values = details(single);
    assert.equal(values.제품명, '초소형 라이트 정수기');
    assert.equal(values.계약번호, 'CT26•••526');
    assert.equal(values['해약 예정일'], '12월 2일(수)');
    assert.equal(values.위약금, '129,000원');
    assert.equal(values.해약금, '149,000원');
    const affectedProducts = Object.entries(values).filter(([, detail]) => detail.includes('원복 구독료'));
    assert.equal(affectedProducts.length, affected);
    assert.match(affectedProducts[0][0], /ACL130Z0SABR.*관철동/);
    if (affected === 2) assert.match(affectedProducts[1][0], /WPU220PRE.*일산동/);

    choose(chat, '다른 계약 확인');
    choose(chat, '초소형 라이트 정수기 선택');
    choose(chat, `${group} 묶음 조회`);
    const total = choose(chat, '위약금 조회', { '해약접수 예정일': '2026-12-02' });
    assert.deepEqual(details(total), { '해약 예정일': '12월 2일(수)', '총 해약금': '249,000원' });
  }
});

test('current month list shows statuses and an unsettled contract branches by payment date', () => {
  for (const [day, expected, guidance] of [
    [24, 'paymentBefore', /시스템에 아직 반영되지|결제일 전/], [25, 'electricPaymentToday', /시스템에 아직 반영되지/], [26, 'S05', /결제일이 지났지만/]
  ]) {
    const chat = createChat(day);
    open(chat, 1);
    const list = choose(chat, '당월 납부 결과 조회');
    assert.equal(list.screen.id, 'monthlyPaymentList');
    assert.match(details(list)['직수 정수기'], /납부 완료/);
    assert.match(details(list).전기레인지, /납부 미완료/);
    const current = choose(chat, '전기레인지 선택');
    assert.equal(current.screen.id, expected);
    assert.match(current.messages.at(-1).text, guidance);
    assert.deepEqual(details(current), {
      '납부 대상': '전기레인지 · ERA-1000', '당월 납부 상태': '납부 미완료', '이체·결제 예정일': '매월 25일'
    });
    assert.equal(choose(chat, '다른 계약 확인').screen.id, 'monthlyPaymentList');
    assert.equal(choose(chat, '직수 정수기 선택').screen.id, 'S04');
  }
});

test('same-day unsettled membership and older arrears remain distinct reachable paths', () => {
  const chat = createChat(25);
  assert.equal(chat.submit('당월 납부 결과 확인').scenario.no, 1);
  choose(chat, 'PASS 본인인증');
  assert.equal(choose(chat, '본인인증 확인').screen.id, 'monthlyPaymentList');
  const pending = choose(chat, '정수기 멤버십 선택');
  assert.equal(pending.screen.id, 'S06');
  assert.equal(details(pending)['납부 대상'], '정수기 멤버십 · WPU-2000');
  assert.equal(details(pending)['이체·결제 예정일'], '매월 25일');
  assert.match(pending.messages.at(-1).text, /아직 반영되지/);
  choose(chat, '다른 계약 확인');
  const overdue = choose(chat, '공기청정기 선택');
  assert.equal(overdue.scenario.no, 5);
  assert.equal(overdue.screen.id, 'airArrears');
  assert.match(details(overdue)['청구·납부'], /59,700원/);
});

test('unsettled membership uses its fixed schedule before and after payment day', () => {
  for (const [day, guidance] of [[24, /결제일 전/], [26, /결제일이 지났지만/]]) {
    const chat = createChat(day);
    open(chat, 1);
    choose(chat, '당월 납부 결과 조회');
    const status = choose(chat, '정수기 멤버십 선택');
    assert.match(status.messages.at(-1).text, guidance);
    assert.equal(details(status)['이체·결제 예정일'], '매월 25일');
    assert.equal(status.actions.some(({ label }) => label === '상담사 연결'), day === 26);
  }
});

test('membership fee details and a selected term inquiry preserve available follow-up work', () => {
  const chat = createChat(30);
  open(chat, 2);
  const membership = choose(chat, '정수기 멤버십 선택');
  assert.match(details(membership).계약기간, /계약종료일/);
  assert.match(details(membership).결제정보, /매월 25일/);
  assert.equal(details(membership)['당월 요금 납부 여부'], '납부 미완료');
  for (const label of ['결제정보 변경', '위약금 조회']) {
    assert.ok(membership.actions.some((candidate) => candidate.label === label));
  }
  assert.ok(membership.actions.every(({ label }) => label !== '미납금 납부'));

  const term = createChat(30);
  open(term, 7);
  const selected = choose(term, '공기청정기 선택');
  assert.equal(selected.screen.id, 'airContractPeriod');
  assert.match(details(selected).공기청정기, /ACL-1000/);
  assert.equal(choose(term, '위약금 조회').screen.id, 'crossPackageEstimate');
});

test('confirmed payment records agree across billing detail, current-month history and duplicate protection', () => {
  const chat = createChat(26);
  chooseAirPay(chat, 4);
  choose(chat, '등록 결제수단');
  choose(chat, 'KB국민은행 선택');
  choose(chat, 'PASS 전자서명');
  choose(chat, '전자서명 확인');

  choose(chat, '다른 계약 보기');
  const repeat = details(choose(chat, '공기청정기 선택'));
  assert.equal(repeat['납부 금액'], '79,600원');
  assert.match(repeat['납부 방법'], /KB국민은행 · ••••-••••-4321/);

  assert.equal(chat.start(1).screen.id, 'S02');
  choose(chat, '공기청정기 선택');
  const summary = details(choose(chat, '결제정보 상세 조회'))['청구·납부'];
  assert.match(summary, /미납금\(당월 미포함\) 0원/);
  assert.match(summary, /당월 요금 납부 여부 납부 완료/);
  const receipt = details(choose(chat, '당월 납부 결과 확인'));
  assert.equal(receipt['납부 금액'], '19,900원');
  assert.equal(receipt['이전 미납금을 포함한 결제액'], '79,600원');
  assert.match(receipt['납부 방법'], /KB국민은행 · ••••-••••-4321/);
  const deposit = choose(chat, '구독료 입금 내역 확인');
  assert.equal(deposit.scenario.no, 39);
  assert.deepEqual(details(deposit), receipt);

  chat.start(1);
  const list = choose(chat, '당월 납부 결과 조회');
  assert.match(details(list).공기청정기, /납부 완료/);
  choose(chat, '직수 정수기 선택');
  const water = details(choose(chat, '구독료 입금 내역 확인'));
  assert.match(water['납부 대상'], /직수 정수기/);
  assert.equal(water['납부 금액'], '29,900원');
});

test('after only the prior arrears are paid, current-month inquiry shows the remaining current state', () => {
  const chat = createChat(26);
  chooseAirPay(chat, 5);
  choose(chat, '일회성 납부수단');
  choose(chat, '실시간 계좌이체');
  choose(chat, '신청 안 함');
  choose(chat, 'PASS 전자서명', { 은행: '신한은행', 계좌번호: '000000001234', 생년월일: '900101' });
  choose(chat, '전자서명 확인');
  chat.start(1);
  choose(chat, '당월 납부 결과 조회');
  const result = choose(chat, '공기청정기 선택');
  assert.equal(result.screen.id, 'airMonthlyUnpaid');
  assert.equal(details(result)['당월 납부 상태'], '납부 미완료');
});
