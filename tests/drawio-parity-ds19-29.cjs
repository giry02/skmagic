const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = path.join(__dirname, '..', 'src');
const registeredPhone = '010-0000-1234';
const recordedAddress = '서울 영등포구 문래동';
const draftAddress = '서울 종로구 청계천로 85';
const water = '직수 정수기';

function open(no, now = '2026-12-03T02:00:00Z') {
  class ScenarioClock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return new Date(now).getTime();
    }
  }
  const context = vm.createContext({ window: {}, Date: ScenarioClock });
  for (const name of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
    vm.runInContext(fs.readFileSync(path.join(source, name + '.js'), 'utf8'), context);
  }
  const chat = new context.window.SKIXChat(context.window.SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, values) {
  const state = chat.getState();
  const action = state.actions.find(({ label: name }) => name === label);
  assert.ok(action && !action.disabled, state.scenario.no + ':' + state.screen.id + ' ' + label);
  return chat.choose(action.id, values);
}

function input(chat, fields) {
  const { inputSubmitActionId } = chat.getState();
  assert.ok(inputSubmitActionId, 'Expected the last input to advance without a separate click.');
  return chat.choose(inputSubmitActionId, fields, { echo: false });
}

function verified(chat, number = registeredPhone) {
  choose(chat, '휴대폰 확인');
  choose(chat, '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: '김매직', '휴대폰 번호': number });
  return choose(chat, '확인', { 인증번호: verification.code });
}

const labels = (state) => Array.from(state.actions, ({ label }) => label);
const row = (state, key) => state.messages.at(-1).items?.find(({ title }) => title === key)?.detail;
const contract = (chat, value) => input(chat, { '계약 또는 제품명': value });

test('DS19 C11 offers the source FAX button and only the fax recipient field', () => {
  const chat = open(19);
  verified(chat);
  contract(chat, water);
  assert.deepEqual(labels(choose(chat, '고객계약정보확인서')), ['알림톡', '이메일', 'FAX']);
  const recipient = choose(chat, 'FAX');
  assert.deepEqual(Array.from(recipient.fields, ({ label }) => label), ['팩스 번호']);
  assert.equal(recipient.inputSubmitActionId, null);
  assert.equal(row(recipient, '발송 문서'), '고객계약정보확인서');
  assert.equal(row(recipient, '대상 계약'), water);
  assert.equal(row(recipient, '발송 방법'), '팩스');
  const requested = choose(chat, '발송 요청', { '팩스 번호': '02-123-4567' });
  assert.equal(row(requested, '대상 계약'), water);
  assert.equal(row(requested, '수신처'), '••-••••-4567');
});

test('DS19 shows the selected recurring document conditions before requesting delivery', () => {
  const chat = open(19);
  verified(chat);
  contract(chat, '공기청정기');
  for (const label of ['수납', '정기성', '매월 10일', '제외', '총액']) choose(chat, label);
  const recipient = choose(chat, '이메일');
  assert.equal(row(recipient, '발송 문서'), '수납내역서');
  assert.equal(row(recipient, '정기 발송일'), '매월 10일');
  assert.equal(row(recipient, '선수금'), '제외');
  assert.equal(row(recipient, '부가세 기준'), '총액');
  assert.equal(recipient.inputSubmitActionId, null);
});

test('DS22 identifies the matched service and date before selecting a recipient', () => {
  const chat = open(22);
  choose(chat, '계약 제품');
  verified(chat);
  contract(chat, water);
  choose(chat, '일반 AS');
  const channel = input(chat, { 시작일: '2026-11-01', 종료일: '2026-11-25' });
  assert.equal(row(channel, '발송 문서'), '서비스처리내역확인서');
  assert.equal(row(channel, '대상 제품'), '직수 정수기 · WPU-1000');
  assert.equal(row(channel, '서비스 처리일'), '2026-11-25');
  const recipient = choose(chat, '이메일');
  assert.equal(row(recipient, '대상 제품'), '직수 정수기 · WPU-1000');
  assert.equal(row(recipient, '서비스 종류'), '일반 AS');
  assert.equal(row(recipient, '서비스 처리일'), '2026-11-25');
  assert.equal(recipient.inputSubmitActionId, null);
});

test('DS20 and DS21 share one lifecycle and keep the source after-pickup handoff', () => {
  const chat = open(20);
  verified(chat);
  choose(chat, '계약 선택하기');
  assert.equal(input(chat, { '조회할 계약': water }).screen.id, 's3');
  assert.equal(chat.start(21).screen.id, 'returnContractLookup');
  assert.deepEqual(labels(contract(chat, 'WPU-1000')), ['추가 문의', '상담 종료']);

  chat.start(20);
  choose(chat, '계약 선택하기');
  assert.equal(input(chat, { '조회할 계약': 'SK-261125-020' }).screen.id, 's4');
  chat.start(21);
  assert.equal(contract(chat, 'SK-261125-020').screen.id, 's2');
  chat.start(21);
  assert.equal(contract(chat, 'SK-261125-020, SK-261125-021').screen.id, 'returnCombinedChannel');
  chat.start(21);
  assert.deepEqual(labels(contract(chat, 'SK-261125-022')), ['확정 상태 재확인 상담']);
  const handoff = choose(chat, '확정 상태 재확인 상담');
  assert.equal(handoff.screen.id, '$handoff');
  assert.match(row(handoff, '상담 사유'), /다음 날 재확인/);
  assert.ok(labels(choose(chat, '채팅 상담 연결 요청')).includes('상담 종료'));
});

test('DS22 and DS24 use common ending on failed authorization without changing task', () => {
  const other = open(22);
  choose(other, '계약 제품');
  assert.deepEqual(labels(verified(other, '010-0000-0000')), ['추가 문의', '상담 종료']);

  const chat = open(24);
  choose(chat, '가상계좌 재발송');
  verified(chat);
  const missing = contract(chat, '알 수 없는 계약');
  assert.equal(missing.screen.id, 'virtualAccountUnavailable');
  assert.match(missing.messages.at(-1).text, /가상계좌/);
  assert.doesNotMatch(missing.messages.at(-1).text, /지로|고지서/);
  assert.deepEqual(labels(missing), ['추가 문의', '상담 종료']);
  chat.start(25);
  assert.deepEqual(labels(choose(chat, '지로 통합발행')), ['추가 문의', '상담 종료']);
});

test('DS23 C04 checks the issued date range and C05 carries only masked delivery data through the actual request', () => {
  const chat = open(23);
  choose(chat, '카드 결제 이력 확인');
  contract(chat, water);
  const period = verified(chat);
  assert.deepEqual(Array.from(period.fields, ({ label, type }) => [label, type]), [['시작일', 'date'], ['종료일', 'date']]);
  assert.ok(input(chat, { 시작일: '2026-11-25', 종료일: '2026-11-24' }).fields[0].error);
  assert.equal(input(chat, { 시작일: '2026-11-01', 종료일: '2026-11-24' }).screen.id, 's5');
  choose(chat, '조회 조건 변경');
  input(chat, { 시작일: '2026-11-25', 종료일: '2026-11-25' });
  choose(chat, '11월 카드 결제 내역 선택');
  const channel = choose(chat, '카드매출전표');
  assert.equal(row(channel, '대상 계약'), '직수 정수기 · WPU-1000');
  const recipient = choose(chat, '팩스');
  assert.equal(row(recipient, '요청 문서'), '카드매출전표 · 상담사 확인');
  assert.equal(row(recipient, '조회 기간'), '2026-11-25 ~ 2026-11-25');
  assert.ok(recipient.inputSubmitActionId);
  const review = input(chat, { '팩스 번호': '02-123-4567' });
  assert.equal(review.screen.id, '$handoff');
  assert.equal(row(review, '수신처'), '••-••••-4567');
  assert.equal(row(review, '대상 계약'), '직수 정수기 · WPU-1000');
  assert.equal(row(review, '조회 기간'), '2026-11-25 ~ 2026-11-25');
  const sent = choose(chat, '채팅 상담 연결 요청');
  assert.equal(sent.screen.id, '$chatHandoffReview');
  assert.equal(row(sent, '수신처'), '••-••••-4567');
  assert.match(row(sent, '요청 문서'), /이지페이/);
  assert.doesNotMatch(JSON.stringify(sent.messages), /02-123-4567/);
});

test('DS26 validates canonical contracts and checks all selected methods before evidence', () => {
  const chat = open(26);
  verified(chat);
  const selection = choose(chat, '계약 선택하기');
  const first = selection.fields.find(({ label }) => label === '첫 번째 계약');
  const second = selection.fields.find(({ label }) => label === '두 번째 계약');
  assert.match(chat.validateFieldValue(second.id, 'WPU-1000', undefined, { [first.id]: water }), /첫 번째 계약과 다른 계약/);
  assert.equal(chat.validateFieldValue(second.id, 'ACL-1000', undefined, { [first.id]: water }), '');
  const repeated = input(chat, { '첫 번째 계약': water, '두 번째 계약': 'WPU-1000', '대표 계약': water });
  assert.ok(repeated.fields.find(({ label }) => label === '두 번째 계약').error);
  const incompatible = input(chat, { '첫 번째 계약': water, '두 번째 계약': 'ACL-1000', '대표 계약': 'WPU-1000' });
  assert.equal(incompatible.screen.id, 's4');
  assert.ok(!labels(incompatible).includes('증빙 정보도 변경'));
  assert.equal(choose(chat, '동일한 납부정보로 진행').screen.id, 's5');

  chat.start(26);
  const groupSelection = choose(chat, '3건 이상 통합하기');
  const group = groupSelection.fields.find(({ label }) => label === '통합할 계약');
  assert.match(chat.validateFieldValue(group.id, '직수 정수기, WPU-1000, ACL-1000'), /서로 다른 계약/);
  const options = { '통합할 계약': 'WPU-1000, SK-261125-027, ACL-1000', '대표 계약': water };
  assert.equal(input(chat, options).screen.id, 's4');

  chat.start(26);
  choose(chat, '3건 이상 통합하기');
  const unknown = input(chat, { '통합할 계약': 'WPU-1000, ACL-1000, BID-1000', '대표 계약': water });
  assert.equal(unknown.screen.id, 'mergePaymentUnknown');
  assert.ok(!labels(unknown).includes('동일한 납부정보로 진행'));

  chat.start(26);
  choose(chat, '계약 선택하기');
  const compatible = input(chat, { '첫 번째 계약': water, '두 번째 계약': 'SK-261125-026', '대표 계약': water });
  assert.equal(compatible.screen.id, 's3');
  assert.equal(choose(chat, '계속하기').screen.id, 's5');
});

test('DS27 opens partial allocation input directly and keeps one explicit split request', () => {
  const chat = open(27);
  verified(chat);
  contract(chat, water);
  const selection = choose(chat, '일부 계약만 나누기');
  assert.equal(selection.screen.id, 'splitSelection');
  assert.equal(selection.inputSubmitActionId, null);
  assert.deepEqual(labels(selection), ['분리 요청']);
  assert.equal(row(choose(chat, '분리 요청', { '분리할 계약': '비데' }), '분리한 계약'), '비데');
});

test('DS28 offers the three source name-change evidence channels and preserves the chosen route in 상담', () => {
  for (const channel of ['이메일', '카카오톡', '팩스']) {
    const chat = open(28);
    verified(chat);
    const evidence = choose(chat, '계약자 개명');
    assert.match(evidence.messages.at(-1).text, /신분증.*최근 3개월.*주민등록초본/);
    assert.deepEqual(labels(evidence), ['이메일', '카카오톡', '팩스', '뒤로']);
    const review = choose(chat, channel);
    assert.equal(row(review, '제출 방법'), channel);
    assert.equal(review.fields.length, 0);
    assert.equal(row(choose(chat, '상담사 연결'), '제출 방법'), channel);
    assert.equal(row(choose(chat, '채팅 상담 연결 요청'), '제출 방법'), channel);
  }
});

function filterLookup(chat, contractName = water, address = recordedAddress) {
  choose(chat, '제 필터 배송');
  if (chat.getState().screen.id === 'filterIdentity') verified(chat);
  return input(chat, { '계약 또는 제품명': contractName, 주소: address });
}

test('DS29 C04 reaches the pre-dispatch estimated arrival from customer inputs', () => {
  for (const [contractName, expected] of [
    [water, 's3'], ['SK-261125-029', 'filterUpcoming'], ['SK-261125-129', 'filterPreDispatch']
  ]) {
    const chat = open(29);
    filterLookup(chat, contractName);
    const answer = choose(chat, '배송 예정인데 아직 안 왔어요');
    assert.equal(answer.screen.id, expected);
    if (expected === 'filterUpcoming') assert.equal(row(answer, '배송 예정월'), '2027년 1월');
    if (expected === 'filterPreDispatch') {
      assert.equal(row(answer, '배송 상태'), '출고 전');
      assert.equal(row(answer, '도착 예정일'), '12월 6일(일)');
      assert.ok(!labels(answer).includes('택배사 확인'));
    }
  }
});

test('DS29 displays the masked entered pickup details before a third-party recovery request', () => {
  const chat = open(29);
  choose(chat, '다른 분의 택배를 받았어요');
  const preview = input(chat, { 주소: recordedAddress + ' 205호', '휴대폰 번호': '010-0000-9029' });
  assert.equal(preview.screen.id, 'thirdPartyFilterReview');
  assert.equal(row(preview, '회수할 주소'), '서울 영등포구 •••');
  assert.equal(row(preview, '회수 연락처'), '010-••••-9029');
  assert.doesNotMatch(JSON.stringify(preview.messages), /205호|010-0000-9029/);
  assert.equal(row(choose(chat, '회수 요청'), '회수 연락처'), '010-••••-9029');
});

test('DS29 saves approved delivery changes by canonical contract across session workflow restarts', () => {
  for (const recovery of [false, true]) {
    const chat = open(29);
    filterLookup(chat);
    if (recovery) {
      choose(chat, '이사 전 주소에 배송됐어요');
      choose(chat, '배송지 변경');
      input(chat, { 주소: draftAddress });
      chat.start(29);
      filterLookup(chat);
      assert.equal(row(choose(chat, '등록 배송 주소 확인'), '등록 배송 주소'), recordedAddress);
      chat.start(29);
      filterLookup(chat);
      choose(chat, '이사 전 주소에 배송됐어요');
      choose(chat, '배송지 변경');
      input(chat, { 주소: draftAddress });
      choose(chat, '회수·재발송 요청');
    } else {
      choose(chat, '다음 배송 주소만 변경');
      choose(chat, '제품 사용·필터 배송 주소만 변경');
      choose(chat, '주소 변경', { 주소: draftAddress });
    }
    chat.reset({ preserveIdentity: true });
    chat.start(29);
    if (!recovery) {
      assert.equal(filterLookup(chat, 'WPU-1000').screen.id, 'filterContractNotFound');
      choose(chat, '계약·주소 다시 입력');
      assert.equal(input(chat, { '계약 또는 제품명': 'WPU-1000', 주소: draftAddress }).screen.id, 'filterIssue');
    } else {
      assert.equal(filterLookup(chat, 'WPU-1000').screen.id, 'filterIssue');
      chat.start(29);
      assert.equal(filterLookup(chat, 'WPU-1000', draftAddress).screen.id, 'filterContractNotFound');
      choose(chat, '계약·주소 다시 입력');
      input(chat, { '계약 또는 제품명': 'WPU-1000', 주소: recordedAddress });
    }
    const stored = choose(chat, '등록 배송 주소 확인');
    assert.equal(row(stored, '등록 배송 주소'), '서울 종로구');
    assert.doesNotMatch(JSON.stringify(stored.messages), /청계천로 85/);
    chat.start(29);
    filterLookup(chat, 'SK-261125-129');
    assert.equal(row(choose(chat, '등록 배송 주소 확인'), '등록 배송 주소'), recordedAddress);
    chat.reset();
    chat.start(29);
    filterLookup(chat);
    assert.equal(row(choose(chat, '등록 배송 주소 확인'), '등록 배송 주소'), recordedAddress);
  }
});
