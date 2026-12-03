const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sandbox = vm.createContext({ window: {} });
for (const file of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', `${file}.js`), 'utf8'), sandbox, { filename: file });
}
const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;

function choose(chat, label, values) {
  const state = chat.getState();
  const selected = state.actions.find((entry) => entry.label === label);
  assert.ok(selected, `${state.scenario?.no}:${state.screen?.id} ${label}`);
  return chat.choose(selected.id, values);
}

function startEdit(phoneSuffix) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  if (phoneSuffix) {
    chat.start(8);
    choose(chat, '분리 접수');
    choose(chat, '동의하고 계속');
    const { verification } = choose(chat, '인증번호 받기', { 이름: '김매직', '휴대폰 번호': `010-0000-${phoneSuffix}` });
    choose(chat, '확인', { 인증번호: verification.code });
    chat.start(3);
  } else {
    chat.start(3);
    choose(chat, 'PASS 본인인증');
    choose(chat, '본인인증 확인');
  }
  return chat;
}

const cardInput = { 카드번호: '0000000000005678', 유효기간: '1230', 생년월일: '900101' };
const cmsInput = { 은행명: '신한은행', 계좌번호: '000000006789', 생년월일: '900101' };

function startAuthorization(chat, account) {
  choose(chat, '직수 정수기 선택');
  assert.equal(choose(chat, '결제정보 변경').screen.id, 'applyNextMonth');
  const methods = choose(chat, '결제정보 변경 진행');
  assert.deepEqual(Array.from(methods.actions, ({ label }) => label), ['카드', 'CMS']);
  if (account) {
    const form = choose(chat, 'CMS');
    assert.equal(form.screen.id, 'S05');
    assert.deepEqual(Array.from(form.fields, ({ label }) => label), ['은행명', '계좌번호', '생년월일']);
    return choose(chat, 'PASS 전자서명', cmsInput);
  }
  const form = choose(chat, '카드');
  assert.equal(form.screen.id, 'S04');
  assert.deepEqual(Array.from(form.fields, ({ label }) => label), ['카드번호', '유효기간', '생년월일']);
  assert.equal(form.fields[1].placeholder, 'MMYY');
  return choose(chat, 'PASS 본인인증', cardInput);
}

test('03 follows the Naver, billing-month and grouped-contract decisions in order', () => {
  const low = startEdit();
  assert.equal(choose(low, '비데 선택').screen.id, 'naverPaymentDetails');
  const naver = choose(low, '결제정보 변경');
  assert.equal(naver.screen.id, 'naverContract');
  assert.deepEqual(Array.from(naver.actions, ({ label }) => label), ['추가 문의', '상담 종료']);

  const high = startEdit('0019');
  choose(high, '비데 선택');
  assert.equal(choose(high, '결제정보 변경').screen.id, 'applyThisMonthSingle');
  assert.equal(choose(high, '결제정보 변경 진행').screen.id, 'S03');

  for (const [suffix, application] of [[undefined, 'applyThisMonth'], ['0020', 'applyNextMonthBundle']]) {
    const bundle = startEdit(suffix);
    choose(bundle, '정수기·공기청정기 묶음 선택');
    assert.equal(choose(bundle, '결제정보 변경').screen.id, application);
    assert.equal(choose(bundle, '결제정보 변경 진행').screen.id, 'S02');
    assert.equal(choose(bundle, '아니오').screen.id, '$handoff');
    bundle.goBack();
    assert.equal(choose(bundle, '일괄 변경').screen.id, 'S03');
  }
});

test('03 keeps lookup, authorization and save failures out of the completion path', () => {
  const lookupError = startEdit('0015');
  assert.equal(lookupError.getState().screen.id, 'paymentEditLookupFailure');
  assert.deepEqual(Array.from(lookupError.getState().actions, ({ label }) => label), ['처음으로', '상담사 연결']);
  for (const [suffix, account, operation] of [['0016', false, 'IF_AICC_P006'], ['0017', true, 'IF_AICC_P007']]) {
    const chat = startEdit(suffix);
    const authorization = startAuthorization(chat, account);
    assert.equal(authorization.screen.id, '$auth');
    assert.ok(!chat.context.paymentEditEvents.includes(operation));
    assert.equal(choose(chat, account ? '전자서명 확인' : '본인인증 확인').screen.id, 'paymentEditSaveFailure');
    assert.equal(chat.context.paymentEditEvents.at(-1), operation);
    assert.ok(!chat.context.paymentEditEvents.includes('IF_AICC_P021'));
  }

  const retry = startEdit('0018');
  startAuthorization(retry, false);
  assert.equal(choose(retry, '취소').screen.id, 'S04');
  choose(retry, 'PASS 본인인증', cardInput);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    assert.equal(choose(retry, '본인인증 확인').screen.id, 'commonPassRetry');
    assert.equal(choose(retry, '다시 인증하기').screen.id, '$auth');
  }
  assert.equal(choose(retry, '본인인증 확인').screen.id, 'commonPassRetryLimit');
  assert.ok(!retry.context.paymentEditEvents.includes('IF_AICC_P006'));
});

test('03 card and CMS success record the chosen operation and then the consultation history', () => {
  for (const [account, operation] of [[false, 'IF_AICC_P006'], [true, 'IF_AICC_P007']]) {
    const chat = startEdit();
    startAuthorization(chat, account);
    assert.equal(choose(chat, account ? '전자서명 확인' : '본인인증 확인').screen.id, 'S08');
    assert.deepEqual(Array.from(chat.context.paymentEditEvents.slice(-2)), [operation, 'IF_AICC_P021']);
    assert.equal(choose(chat, '다른 계약 보기').screen.id, 'changeContract');
    const detail = choose(chat, '직수 정수기 선택');
    assert.match(detail.messages.at(-1).items.find(({ title }) => title === '결제정보').detail, account ? /6789/ : /5678/);
  }
});

test('customer intents and later card inquiries enter the shared paths with the verified contract', () => {
  function approve(chat) {
    choose(chat, 'PASS 본인인증');
    return choose(chat, '본인인증 확인');
  }

  const monthly = new SKIXChat(SKIX_SCENARIOS);
  assert.equal(monthly.submit('이번 달 결제가 됐나요?').scenario.no, 1);
  assert.equal(approve(monthly).screen.id, 'monthlyPaymentList');
  choose(monthly, '직수 정수기 선택');
  const deposit = choose(monthly, '구독료 입금 내역 확인');
  assert.equal(deposit.scenario.no, 39);
  assert.equal(deposit.messages.at(-1).items.find(({ title }) => title === '납부 금액').detail, '29,900원');

  const penalty = new SKIXChat(SKIX_SCENARIOS);
  assert.equal(penalty.submit('위약금 확인').scenario.no, 7);
  assert.equal(approve(penalty).screen.id, 'S04');

  const refund = new SKIXChat(SKIX_SCENARIOS);
  refund.start(47);
  choose(refund, '제휴카드로 다시 결제');
  choose(refund, '계약 확인', { '계약 또는 제품명': '직수 정수기' });
  assert.equal(approve(refund).screen.id, 's5');
  const linkedEdit = choose(refund, '결제정보 변경');
  assert.equal(linkedEdit.scenario.no, 3);
  assert.equal(linkedEdit.screen.id, 'ordinaryPaymentDetails');
  assert.match(linkedEdit.messages.at(-1).items[0].detail, /WPU-1000/);
});

test('a confirmed CMS change is shared with later billing lookups and same-month registered payment', () => {
  const chat = startEdit();
  choose(chat, '공기청정기 선택');
  assert.equal(choose(chat, '결제정보 변경').screen.id, 'applyThisMonthSingle');
  choose(chat, '결제정보 변경 진행');
  choose(chat, 'CMS');
  choose(chat, 'PASS 전자서명', cmsInput);
  const change = choose(chat, '전자서명 확인');
  assert.match(change.messages.at(-1).items.find(({ title }) => title === '적용 시점').detail, /이번 달/);

  chat.start(1);
  choose(chat, '공기청정기 선택');
  const details = choose(chat, '결제정보 상세 조회');
  const billing = details.messages.at(-1).items.find(({ title }) => title === '결제정보').detail;
  assert.match(billing, /신한은행 · ••••-••••-6789/);
  assert.doesNotMatch(billing, /4321/);

  chat.start(4);
  choose(chat, '공기청정기 선택');
  choose(chat, '요금 납부');
  choose(chat, '미납요금과 당월 요금 납부');
  const picker = choose(chat, '등록 결제수단');
  assert.ok(!picker.actions.some(({ label }) => label === 'KB국민은행 선택'));
  const review = choose(chat, '신한은행 선택');
  assert.match(review.messages.at(-1).items[0].detail, /••••-••••-6789/);
  assert.ok(review.actions.some(({ label }) => label === 'PASS 전자서명'));
  assert.ok(!JSON.stringify(review.messages).includes(cmsInput.계좌번호));

  chat.start(5);
  choose(chat, '공기청정기 선택');
  choose(chat, '미납금 납부');
  const saved = choose(chat, '등록 결제수단');
  assert.equal(saved.screen.id, '$savedPicker');
  assert.ok(saved.actions.some(({ label }) => label === '신한은행 선택'));
});
