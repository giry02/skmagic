const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function load(time) {
  const clock = { now: time };
  const sandbox = vm.createContext({ window: {}, Date: class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [clock.now]));
    }
  } });
  for (const name of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', `${name}.js`), 'utf8'), sandbox);
  }
  const chat = new sandbox.window.SKIXChat(sandbox.window.SKIX_SCENARIOS);
  return { chat, clock };
}

test('CM-END routes later work to the two after-hours options and retains the callback destination masked', () => {
  const { chat, clock } = load('2026-12-02T08:59:00Z');
  chat.start(23);
  const open = chat.submit('상담사 연결');
  assert.ok(open.actions.some(({ label }) => label === '채팅 상담 연결 요청'));

  clock.now = '2026-12-02T09:00:00Z';
  const outside = chat.choose('채팅 상담 연결 요청');
  assert.equal(outside.actions.map(({ label }) => label).join(', '), '서비스 접수, 상담사 전화 예약');
  assert.match(outside.messages.at(-1).text, /상담사 운영 시간이 아니에요.*서비스 접수.*전화 상담을 예약/);
  assert.equal(outside.messages.at(-1).items.at(-1).detail, '평일 09~18시');
  assert.equal(chat.choose('상담사 전화 예약').fields[0].label, '휴대폰 번호');
  const preview = chat.choose('전화 예약 요청', { '휴대폰 번호': '010-0000-1234' });
  assert.equal(preview.messages.at(-1).items[0].detail, '010-••••-1234');
  assert.doesNotMatch(JSON.stringify(preview.messages), /010-0000-1234/);
  assert.equal(chat.choose('상담 종료').screen.kind, 'closed');

  chat.start(23);
  chat.submit('상담사 연결');
  assert.equal(chat.choose('서비스 접수').scenario.no, 12);
});

test('DS34-C03 keeps the selected visit and masked request through chat or callback confirmation', () => {
  for (const afterHours of [false, true]) {
    const { chat, clock } = load('2026-12-03T00:00:00Z');
    chat.start(34);
    chat.choose('휴대폰 확인');
    chat.choose('동의하고 계속');
    const otp = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
    chat.choose('확인', { 인증번호: otp.verification.code });
    chat.choose('방문 주소 확인', { 주소: '서울 영등포구 문래동' });
    chat.choose('직수 정수기 접수 선택');
    chat.choose('사전 연락 요청');
    chat.choose('요청 내용 확인', { '요청 사항': '오전 9시에 연락해 주세요.' });
    chat.choose('상담 요청 안내');
    if (afterHours) {
      clock.now = '2026-12-03T09:00:00Z';
      assert.ok(chat.choose('채팅 상담 연결 요청').actions.some(({ label }) => label === '상담사 전화 예약'));
      chat.choose('상담사 전화 예약');
      chat.choose('전화 예약 요청', { '휴대폰 번호': '010-0000-6789' });
    } else {
      chat.choose('채팅 상담 연결 요청');
    }
    const final = Object.fromEntries(chat.getState().messages.at(-1).items.map(({ title, detail }) => [title, detail]));
    assert.equal(final['접수번호'], 'AS-261125-001');
    assert.equal(final['요청 사항'], '오전 9시에 연락해 주세요.');
    assert.equal(final['방문 연락처'], '010-••••-1234');
    if (afterHours) assert.equal(final['전화 예약 연락처'], '010-••••-6789');
    assert.equal(chat.choose('상담 종료').screen.kind, 'closed');
  }
});

test('CM-AUTH requires a separate confirmation for the later-phase verification code', () => {
  const { chat } = load('2026-12-02T04:00:00Z');
  chat.start(19);
  chat.choose('휴대폰 확인');
  chat.choose('동의하고 계속');
  const otp = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  assert.equal(otp.inputSubmitActionId, null);
  const wrong = otp.verification.code === '111111' ? '222222' : '111111';
  const failed = chat.choose('확인', { 인증번호: wrong });
  assert.equal(failed.fields[0].error, '인증번호를 다시 확인해 주세요. (남은 횟수 4회)');
  assert.notEqual(chat.choose('확인', { 인증번호: otp.verification.code }).smsApplicant?.stage, 'code');
});

test('CM-04 does not consume the PASS retry when a previously verified SMS identity cannot view billing', () => {
  const { chat } = load('2026-12-03T00:00:00Z');
  chat.start(13);
  chat.choose('동의하고 계속');
  const otp = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-2222-4321' });
  chat.choose('확인', { 인증번호: otp.verification.code });
  const denied = chat.start(1);
  assert.equal(denied.screen.id, 'S08');
  assert.ok(denied.actions.some(({ label }) => label === 'PASS 본인인증'));
  assert.ok(denied.actions.every(({ label }) => label !== '직수 정수기 선택'));

  assert.equal(chat.choose('PASS 본인인증').screen.id, '$auth');
  assert.equal(chat.choose('본인인증 확인').screen.id, 'S02');
  const next = chat.start(2);
  assert.equal(next.screen.id, 'S02');
  assert.ok(next.actions.every(({ label }) => label !== 'PASS 본인인증'));
});

test('EN-01 rechecks the closing time during phase-one advisor confirmation and masks the callback number', () => {
  const { chat, clock } = load('2026-12-03T08:59:00Z');
  chat.start(13);
  chat.choose('동의하고 계속');
  const otp = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-0002' });
  chat.choose('확인', { 인증번호: otp.verification.code });
  assert.ok(chat.choose('상담사 연결').actions.some(({ label }) => label === '채팅 상담 연결 요청'));

  clock.now = '2026-12-03T09:00:00Z';
  const afterHours = chat.choose('채팅 상담 연결 요청');
  assert.equal(afterHours.actions.map(({ label }) => label).join(', '), '서비스 접수, 상담사 전화 예약');
  chat.choose('상담사 전화 예약');
  const requested = chat.choose('전화 예약 요청', { '휴대폰 번호': '010-0000-6789' });
  assert.equal(requested.messages.at(-1).items[0].detail, '010-••••-6789');
  assert.doesNotMatch(JSON.stringify(requested.messages), /010-0000-6789/);
  assert.equal(chat.choose('상담 종료').screen.kind, 'closed');
});

test('DS36 shows the same modeled pickup date in the notice and the change screen', () => {
  const { chat } = load('2026-12-02T04:00:00Z');
  chat.start(36);
  chat.choose('제품 회수');
  chat.choose('휴대폰 확인');
  chat.choose('동의하고 계속');
  const otp = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  chat.choose('확인', { 인증번호: otp.verification.code });
  chat.choose('회수 계약 조회', { '계약 또는 제품명': 'SK-261125-035' });
  const notice = chat.choose('회수일·기사 연락');
  assert.match(notice.messages.at(-1).text, /12월 3일/);
  const date = notice.messages.at(-1).items.find(({ title }) => title === '회수 요청일').detail;
  chat.choose('계속하기');
  const change = chat.choose('회수일 변경');
  assert.equal(change.messages.at(-1).items.find(({ title }) => title === '현재 회수 요청일').detail, date);
});

test('CM-AUTH rejects letters in a mobile number before creating an OTP', () => {
  const { chat } = load('2026-12-03T00:00:00Z');
  chat.start(14);
  chat.choose('동의하고 계속');
  const invalid = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': 'abc010-0000-1234xyz' });
  assert.equal(invalid.verification, null);
  assert.match(invalid.fields.find(({ label }) => label === '휴대폰 번호').error, /휴대폰 번호/);
  const valid = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  assert.ok(valid.verification.code);
});

test('visit contact accepts a nine-digit Seoul number and keeps the replacement masked', () => {
  const { chat } = load('2026-12-03T00:00:00Z');
  chat.start(14);
  chat.choose('동의하고 계속');
  const { verification } = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  chat.choose('확인', { 인증번호: verification.code });
  chat.choose('직수 정수기 접수 선택');
  chat.choose('접수내용 변경');
  chat.choose('방문 연락처');
  const state = chat.choose('변경 요청', { 연락요청번호: '02-123-4567' });
  assert.equal(state.messages.at(-1).items.find(({ title }) => title === '방문 연락처')?.detail, '02-••••-4567');
  assert.doesNotMatch(JSON.stringify(state.messages), /02-123-4567/);
});

test('verified same-day visits retain their selected receipt in the advisor confirmation', () => {
  for (const no of [14, 15]) {
    const { chat } = load('2026-12-03T00:00:00Z');
    chat.start(no);
    chat.choose('동의하고 계속');
    const { verification } = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-0001' });
    chat.choose('확인', { 인증번호: verification.code });
    chat.choose('직수 정수기 접수 선택');
    chat.choose(no === 14 ? '접수내용 변경' : '접수취소');
    const handoff = chat.choose('상담사 연결');
    assert.equal(handoff.screen.id, '$handoff');
    assert.equal(handoff.messages.at(-1).items.find(({ title }) => title === '접수번호')?.detail, 'AS-261125-001');
    const submitted = chat.choose('채팅 상담 연결 요청');
    assert.ok(submitted.messages.at(-1).items.some(({ title, detail }) => title === '접수제품' && detail === '직수 정수기'));
    assert.doesNotMatch(JSON.stringify(submitted.messages.at(-1)), /010-0000-0001/);
  }
});

test('typed dates give a format or calendar error and moving samples advance with the clock', () => {
  const { chat } = load('2026-12-03T00:00:00Z');
  chat.start(7);
  chat.choose('PASS 본인인증');
  chat.choose('본인인증 확인');
  chat.choose('직수 정수기 선택');
  chat.choose('위약금 조회');
  chat.choose('직수 정수기 선택');
  const estimate = chat.getState().fields[0];
  assert.match(chat.validateFieldValue(estimate.id, '12월'), /YYYY-MM-DD/);
  assert.match(chat.validateFieldValue(estimate.id, '2026-02-30'), /달력에 있는 날짜/);

  for (const [no, label] of [[8, '분리 접수'], [9, '재설치 접수']]) {
    const { chat } = load('2027-01-02T00:00:00Z');
    chat.start(no);
    chat.choose(label);
    chat.choose('동의하고 계속');
    const { verification } = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
    chat.choose('확인', { 인증번호: verification.code });
    chat.choose('직수 정수기 선택');
    chat.choose('이사 예정');
    const moving = chat.getState().fields.find(({ label }) => label === '이사 예정일');
    assert.equal(moving.sample, '2027-01-07');
    assert.equal(chat.validateFieldValue(moving.id, moving.sample), '');
  }
});
