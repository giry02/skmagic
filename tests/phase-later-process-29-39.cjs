const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fixedTime = '2026-11-27T03:00:00Z';
class AuditDate extends Date {
  constructor(...args) { super(...(args.length ? args : [fixedTime])); }
  static now() { return new Date(fixedTime).getTime(); }
}
const sandbox = vm.createContext({ Date: AuditDate, window: {} });
for (const file of ['scenarios.js', 'audit-01-17.js', 'audit-18-36.js', 'audit-37-50.js', 'engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), sandbox, { filename: file });
}
const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;
const contract = { '계약 또는 제품명': '직수 정수기', 주소: '서울 영등포구 문래동' };

function begin(no) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, values) {
  const state = chat.getState();
  const action = state.actions.find((item) => item.label === label);
  assert.ok(action, `Missing ${label} at ${state.scenario?.no}:${state.screen?.id}`);
  return chat.choose(action.id, values);
}

function sms(chat, name = '김매직', phone = '010-0000-1234') {
  if (chat.getState().actions.some(({ label }) => label === '휴대폰 확인')) choose(chat, '휴대폰 확인');
  choose(chat, '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: name, '휴대폰 번호': phone });
  return choose(chat, '확인', { 인증번호: verification.code });
}

function item(state, title) {
  return state.messages.at(-1).items.find((row) => row.title === title)?.detail;
}

test('later service workflows can verify corrected applicant details after a cached identity fails', () => {
  const cases = [
    [29, ['제 필터 배송'], 's8', '다시 확인하기', 'filterLookup'],
    [30, ['관계 확인', '계약자 본인'], 's7', '신청자 정보 다시 확인', 'careLookup'],
    [31, ['기존 제품 교체', ['교체 제품 확인', { '제품명 또는 모델명': '직수 정수기' }], '보유 제품으로 확인'],
      'replacementUnverified', '보유 제품 다시 확인', 'replacementContract'],
    [34, [], 'visitUnverified', '휴대폰 다시 확인', 'visitDirectAddress'],
    [35, ['등록 제품 비용 확인'], 'serviceOwnedUnverified', '등록 제품 다시 확인', 'serviceOwnedLookup'],
    [36, ['제품 회수'], 'returnNotFound', '계약자 정보 다시 확인', 's2']
  ];
  for (const [no, entrance, mismatch, retryLabel, known] of cases) {
    const chat = begin(no);
    for (const step of entrance) {
      if (Array.isArray(step)) choose(chat, ...step);
      else choose(chat, step);
    }
    const rejected = sms(chat, '이매직');
    assert.equal(rejected.screen.id, mismatch);
    assert.equal(rejected.messages.at(-1).items.length, 0);
    const retry = choose(chat, retryLabel);
    assert.equal(retry.screen.id, '$auditSmsConsent');
    assert.equal(retry.smsApplicant.stage, 'consent');
    assert.equal(sms(chat).screen.id, known);
  }
});

test('known applicants can correct contract, address and date-related lookups without SMS again', () => {
  for (const [no, entrance, lookupLabel, missing, retryLabel, target] of [
    [29, ['제 필터 배송'], '배송 조회', 'filterContractNotFound', '계약·주소 다시 입력', 'filterIssue'],
    [30, ['관계 확인', '제품 사용자'], '계약 확인', 'careContractNotFound', '계약·주소 다시 입력', 'careVisitMonth'],
    [36, ['제품 회수'], '회수 계약 조회', 'returnContractNotFound', '회수 계약 다시 입력', 'returnInquiry']
  ]) {
    const chat = begin(no);
    for (const step of entrance) choose(chat, step);
    sms(chat);
    assert.equal(choose(chat, lookupLabel, { ...contract, '계약 또는 제품명': '없는 계약' }).screen.id, missing);
    const entry = choose(chat, retryLabel);
    assert.ok(entry.fields.some(({ label }) => label === '계약 또는 제품명'));
    assert.equal(entry.smsApplicant, null);
    assert.equal(choose(chat, lookupLabel, contract).screen.id, target);
  }
  const chat = begin(37);
  choose(chat, '사업자등록증');
  choose(chat, '계약자 본인');
  choose(chat, 'PASS 본인인증');
  choose(chat, '본인인증 확인');
  assert.equal(choose(chat, '계약 확인', { '계약 또는 제품명': '없는 계약' }).screen.id, 'documentContractNotFound');
  assert.equal(choose(chat, '계약 다시 입력').screen.id, 's3');
  assert.equal(choose(chat, '계약 확인', contract).screen.id, 's5');
});

test('34 distinguishes no visits from a mismatched user and keeps the additional lookup editable', () => {
  const empty = begin(34);
  sms(empty, '김매직', '010-0000-0003');
  const noVisits = choose(empty, '방문 주소 확인', { 주소: contract.주소 });
  assert.equal(noVisits.screen.id, 'visitNotFound');
  assert.ok(noVisits.actions.some(({ label }) => label === '상담 종료'));
  assert.equal(noVisits.messages.at(-1).items.length, 0);

  const shared = begin(34);
  assert.equal(sms(shared, '김매직', '010-0000-0002').screen.id, 'visitMultipleCustomers');
  choose(shared, '성함과 주소로 다시 확인');
  const wrong = choose(shared, '접수 확인', { 이름: '이매직', 주소: contract.주소 });
  assert.equal(wrong.screen.id, 'visitCustomerNotFound');
  assert.equal(choose(shared, '성함과 주소 다시 입력').screen.id, 'visitResolveCustomer');
  const found = choose(shared, '접수 확인', { 이름: '김매직', 주소: contract.주소 });
  assert.equal(item(found, '접수번호'), 'AS-261125-001');
});

test('33 displays the chosen intent without claiming a match to an unrelated contact record', () => {
  const intent = '주문 심사·해피콜을 못 받았어요';
  const chat = begin(33);
  choose(chat, intent);
  const lookup = choose(chat, '연락한 담당자 확인', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  assert.equal(item(lookup, '선택한 문의'), intent);
  assert.equal(item(lookup, '확인된 연락'), '최근 상담 통화');
  assert.match(lookup.messages.at(-1).text, /이 기록이 문의하신 건과 같은지/);
  const review = choose(chat, '재연락 요청');
  assert.equal(item(review, '선택한 문의'), intent);
  assert.equal(item(review, '재연락 번호'), '010-••••-1234');
});

test('39 reports closure on both inquiries and keeps the matched arrears contract through the fallback', () => {
  const enter = (intent, suffix) => {
    const chat = begin(39);
    choose(chat, intent);
    choose(chat, '계약 확인', { '계약 또는 제품명': `SK-261125-${suffix}` });
    choose(chat, 'PASS 본인인증');
    return { chat, state: choose(chat, '본인인증 확인') };
  };
  for (const intent of ['사용 기간', '이번 달 납부 결과']) {
    const { state } = enter(intent, '042');
    assert.equal(state.screen.id, 'contractClosed');
    assert.equal(item(state, '계약 종료일'), '2026년 10월 31일');
    assert.equal(item(state, '당월 구독료'), '0원');
    assert.equal(item(state, '사용 기간'), undefined);
  }
  for (const [action, title] of [['미납요금 납부', '미납 금액 및 납부 방법'], ['결제정보 변경', '결제정보 변경']]) {
    const { chat, state } = enter('미납요금 조회·납부', '040');
    assert.equal(item(state, '대상 계약'), 'SK-••••-5040');
    assert.equal(item(state, '미납 금액'), '상담사 확인 필요');
    const review = choose(chat, action);
    assert.equal(review.scenario.no, 39);
    assert.equal(item(review, '대상 계약'), 'SK-••••-5040');
    assert.equal(item(review, '확인할 내용'), title);
    const handoff = choose(chat, '선택한 계약 상담 요청');
    assert.equal(item(handoff, '대상 계약'), 'SK-••••-5040');
    assert.equal(item(handoff, '확인할 내용'), title);
  }
});
