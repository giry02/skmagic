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

function start(no, entry) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return [chat, chat.choose(entry)];
}

test('later phases use the shared SMS screen and keep business details within the approved work', () => {
  const [documents, consent] = start(19, '휴대폰 확인');
  assert.equal(consent.smsApplicant.stage, 'consent');
  assert.equal(consent.inputDisabled, true);
  const applicant = documents.choose('개인사업자로 동의하고 계속');
  assert.equal(applicant.smsApplicant.type, 'business');
  assert.equal(applicant.fields.map(({ label }) => label).join(', '), '이름, 휴대폰 번호, 사업자등록번호');
  assert.equal(applicant.fields.at(-1).type, 'password');
  const code = documents.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234', 사업자등록번호: '123-45-67890' });
  assert.equal(code.smsApplicant.stage, 'code');
  assert.match(code.smsApplicant.maskedPhone, /••••-1234$/);
  assert.equal(code.smsApplicant.attemptsRemaining, 5);
  assert.doesNotMatch(JSON.stringify(code.messages), /123-45-67890|010-0000-1234/);

  const [marketing, marketingConsent] = start(49, '휴대폰으로 확인');
  assert.equal(marketingConsent.smsApplicant.stage, 'consent');
  assert.ok(marketingConsent.actions.every(({ label }) => !label.includes('사업자')));
  assert.equal(marketing.choose('동의하지 않음').smsApplicant.stage, 'declined');
});

test('document access requires the matching business registration as well as the correct SMS code', () => {
  for (const [registration, allowed] of [['123-45-67890', false], ['000-00-00000', true]]) {
    const [chat] = start(19, '휴대폰 확인');
    chat.choose('개인사업자로 동의하고 계속');
    const { verification } = chat.choose('인증번호 받기', {
      이름: '김매직', '휴대폰 번호': '010-0000-1234', 사업자등록번호: registration
    });
    const afterCode = chat.choose('확인', { 인증번호: verification.code });
    assert.doesNotMatch(JSON.stringify(afterCode.messages), new RegExp(registration));

    if (allowed) {
      assert.equal(afterCode.screen.id, 'documentContractLookup');
      const contract = chat.choose(afterCode.inputSubmitActionId, { '계약 또는 제품명': '직수 정수기' });
      assert.ok(contract.actions.some(({ label }) => label === '고객계약정보확인서'));
    } else {
      assert.equal(afterCode.screen.id, 's5');
      assert.equal(afterCode.actions.map(({ label }) => label).join(', '), '추가 문의, 상담 종료');
      assert.equal(chat.start(19).screen.id, 'documentIdentity');
    }
  }
});

test('exhausted later-phase SMS attempts show a failure card and the common follow-up options', () => {
  const [chat] = start(19, '휴대폰 확인');
  chat.choose('동의하고 계속');
  const code = chat.choose('인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-1234' });
  const wrong = code.verification.code === '111111' ? '222222' : '111111';
  for (let attempt = 0; attempt < 5; attempt += 1) chat.choose('확인', { 인증번호: wrong });
  assert.equal(chat.getState().smsApplicant.stage, 'failed');
  assert.equal(chat.getState().actions.map(({ label }) => label).join(', '), '추가 문의, 상담 종료');
  const inquiry = chat.choose('추가 문의');
  assert.equal(inquiry.scenario, null);
  assert.equal(inquiry.verification, null);
});
