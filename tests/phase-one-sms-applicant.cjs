const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sandbox = vm.createContext({ window: {} });
for (const file of ['scenarios.js', 'audit-01-17.js', 'audit-18-36.js', 'audit-37-50.js', 'engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), sandbox, { filename: file });
}
const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;

function begin(no, paired = false) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  if (no === 8 || no === 9) {
    chat.choose(paired ? '분리·재설치 접수' : no === 8 ? '분리 접수' : '재설치 접수');
    if (paired) chat.choose('휴대폰 확인');
  }
  if (no === 12) {
    for (const option of ['정수기 선택', '물·급수', '출수', '출수량이 줄었어요']) chat.choose(option);
  }
  return chat;
}

test('phase one callers use the same consent and private applicant card stages', () => {
  for (const [no, paired] of [[8], [8, true], [9], [9, true], [12], [13], [14], [15], [16], [17]]) {
    const chat = begin(no, paired);
    const consent = chat.getState();
    assert.equal(consent.smsApplicant?.stage, 'consent', `No.${no} consent`);
    assert.equal(consent.inputDisabled, true);
    assert.equal(consent.fields.length, 0);
    assert.ok(consent.actions.every(({ label }) => !label.includes('법인')));
    const intake = chat.choose('개인사업자로 동의하고 계속');
    assert.equal(intake.smsApplicant?.stage, 'intake');
    assert.equal(intake.smsApplicant?.type, 'business');
    assert.equal(intake.fields.map(({ label }) => label).join(', '), '이름, 휴대폰 번호, 사업자등록번호');
    assert.equal(intake.fields.at(-1).type, 'password');
    const before = Date.now();
    const issued = chat.choose('인증번호 받기', {
      이름: '이매직', '휴대폰 번호': '010-1111-5678', 사업자등록번호: '123-45-67890',
    });
    assert.equal(issued.smsApplicant?.stage, 'code');
    assert.equal(issued.smsApplicant?.type, 'business');
    assert.equal(issued.smsApplicant?.maskedPhone, '010-••••-5678');
    assert.ok(issued.smsApplicant.expiresAt >= before + 180_000);
    assert.equal(issued.smsApplicant?.attemptsRemaining, no >= 16 ? 3 : 5);
    assert.doesNotMatch(JSON.stringify(issued.smsApplicant), /이매직|010-1111-5678|123-45-67890/);
    assert.match(issued.verification.code, /^\d{6}$/);
  }
});

test('applicant cards distinguish declined consent, resend, exhausted attempts and completed verification', () => {
  const declined = begin(8, true).choose('동의하지 않음');
  assert.equal(declined.smsApplicant?.stage, 'declined');
  assert.equal(declined.verification, null);

  const paired = begin(8, true);
  const personal = paired.choose('동의하고 계속');
  assert.equal(personal.smsApplicant?.type, 'personal');
  assert.equal(personal.fields.map(({ label }) => label).join(', '), '이름, 휴대폰 번호');
  const issued = paired.choose('인증번호 받기', { 이름: '이매직', '휴대폰 번호': '010-1111-5678' });
  const wrong = issued.verification.code === '100000' ? '100001' : '100000';
  const invalid = paired.choose('확인', { 인증번호: wrong });
  assert.equal(invalid.smsApplicant?.attemptsRemaining, 4);
  assert.ok(invalid.fields.find(({ label }) => label === '인증번호')?.error);
  const resent = paired.choose('인증번호 재전송');
  assert.notEqual(resent.verification.code, issued.verification.code);
  assert.equal(resent.smsApplicant?.attemptsRemaining, 4);
  const ready = paired.choose('확인', { 인증번호: resent.verification.code });
  assert.equal(ready.screen.id, 'pairMoveStatus');
  assert.equal(ready.smsApplicant, null);
  assert.equal(ready.verification, null);

  const delivery = begin(17);
  delivery.choose('동의하고 계속');
  const otp = delivery.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' }).verification;
  const wrongDelivery = otp.code === '100000' ? '100001' : '100000';
  for (const attempts of [2, 1]) {
    assert.equal(delivery.choose('확인', { 인증번호: wrongDelivery }).smsApplicant?.attemptsRemaining, attempts);
  }
  const failure = delivery.choose('확인', { 인증번호: wrongDelivery });
  assert.equal(failure.smsApplicant?.stage, 'failed');
  assert.equal(failure.smsApplicant?.type, 'personal');
  assert.equal(failure.verification, null);
  assert.ok(failure.actions.some(({ label }) => label === '상담사 연결'));
});
