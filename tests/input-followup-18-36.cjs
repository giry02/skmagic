const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sandbox = vm.createContext({ window: {} });
for (const name of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
  const file = path.join(__dirname, '..', 'src', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}

const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;
const serviceAddress = '서울 영등포구 문래동';
const registeredPhone = '010-0000-1234';

function begin(no) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, values) {
  const action = chat.getState().actions.find((item) => item.label === label);
  assert.ok(action && !action.disabled, 'Expected an enabled action: ' + label);
  return chat.choose(action.id, values);
}

function submitInput(chat, values) {
  const { inputSubmitActionId } = chat.getState();
  assert.ok(inputSubmitActionId, 'Expected the final input to advance automatically');
  return chat.choose(inputSubmitActionId, values, { echo: false });
}

function verifyPhone(chat) {
  choose(chat, '휴대폰 확인');
  choose(chat, '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: '김매직', '휴대폰 번호': registeredPhone });
  return choose(chat, '확인', { 인증번호: verification.code });
}

test('DS18 asks before recording a no-use request for a wrong recipient', () => {
  const chat = begin(18);
  choose(chat, '오컨택·오전달');
  submitInput(chat, { '휴대폰 번호': registeredPhone, '요청 내용': '배송 일정 문자' });

  const review = choose(chat, '관계가 없어요');
  assert.equal(review.screen.id, 'contactNumberReview');
  assert.doesNotMatch(review.messages.at(-1).text, /요청 내용을 확인했어요/);

  const result = choose(chat, '수신 번호 미사용 요청');
  assert.equal(result.screen.id, 's7');
  assert.match(result.messages.at(-1).text, /실제 번호 처리는 운영 환경/);
});

test('DS29 automatically looks up the wrong delivery before offering a pickup request', () => {
  const chat = begin(29);
  choose(chat, '다른 분의 택배를 받았어요');

  const review = submitInput(chat, { 주소: serviceAddress, '휴대폰 번호': registeredPhone });
  assert.equal(review.screen.id, 'thirdPartyFilterReview');
  assert.equal(review.actions[0].label, '회수 요청');
  assert.doesNotMatch(review.messages.at(-1).text, /요청 내용을 확인했어요/);

  const result = choose(chat, '회수 요청');
  assert.equal(result.screen.id, 's7');
  assert.match(result.messages.at(-1).text, /실제 회수는 담당자가 확인해요/);
});

test('DS29 automatically moves from a new address to the explicit recovery and reshipment request', () => {
  const chat = begin(29);
  choose(chat, '제 필터 배송');
  verifyPhone(chat);
  submitInput(chat, { '계약 또는 제품명': '직수 정수기', 주소: serviceAddress });
  choose(chat, '이사 전 주소에 배송됐어요');
  const form = choose(chat, '배송지 변경');
  assert.ok(!form.actions.some(({ label }) => label === '회수·재발송 요청'));

  const review = submitInput(chat, { 주소: '서울 종로구 청계천로 85' });
  assert.equal(review.screen.id, 'filterRecoveryReview');
  assert.match(review.messages.at(-1).items.find(({ title }) => title === '새 배송 주소').detail, /서울 종로구/);
  assert.equal(choose(chat, '회수·재발송 요청').screen.id, 's5');
});

test('DS31 moves directly from the callback date to the counseling request review', () => {
  const chat = begin(31);
  for (const label of ['신규 가입', '아직 상담을 신청하지 않았어요', '모델을 알고 있어요']) choose(chat, label);
  submitInput(chat, { '제품명 또는 모델명': '직수 정수기' });
  const date = choose(chat, '다시 통화할 날짜 선택');
  assert.ok(!date.actions.some(({ label }) => label === '재통화 상담 요청'));

  const weekdayInAWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const review = submitInput(chat, { '희망 재통화일': weekdayInAWeek });
  assert.equal(review.screen.id, 'subscriptionCallbackReview');
  assert.ok(review.messages.at(-1).items.some(({ title }) => title === '희망 재통화일'));
  assert.equal(choose(chat, '재통화 상담 요청').screen.id, '$handoff');
});
