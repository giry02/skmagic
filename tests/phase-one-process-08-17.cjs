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

function begin(no) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, values) {
  const state = chat.getState();
  const action = state.actions.find((item) => item.label === label);
  assert.ok(action, `${state.scenario?.no}:${state.screen?.id} missing ${label}`);
  return chat.choose(action.id, values);
}

function verify(chat, phone, name = '김매직') {
  choose(chat, '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: name, '휴대폰 번호': phone });
  return choose(chat, '확인', { 인증번호: verification.code });
}

function detail(state, title) {
  return state.messages.at(-1).items?.find((item) => item.title === title)?.detail;
}

test('08 and 09 allow guest bookings without showing the unrelated registered address', () => {
  for (const [no, startLabel] of [[8, '분리 접수'], [9, '재설치 접수']]) {
    const chat = begin(no);
    choose(chat, startLabel);
    const guest = verify(chat, '010-0000-1234', '이매직');
    assert.equal(guest.screen.id, 'customMoveProduct');
    assert.ok(guest.actions.every(({ label }) => !/등록 주소|직수 정수기 선택/.test(label)));
    choose(chat, '다음', { '제품명 또는 모델명': '식기세척기 DWA-2000' });
    choose(chat, '이사·이동 완료');
    const available = choose(chat, '예약 가능일자 확인', {
      주소: '서울 영등포구 신길동', '서비스 당일 연락받으실 휴대폰 번호': '010-0000-5678',
    });
    assert.equal(available.screen.id, 'S05');
  }
});

test('08 and 09 let sole proprietors verify a paired booking without exposing the registration number', () => {
  for (const no of [8, 9]) {
    const chat = begin(no);
    choose(chat, '분리·재설치 접수');
    const consent = choose(chat, '휴대폰 확인');
    assert.ok(consent.actions.some(({ label }) => label === '동의하고 계속'));
    assert.ok(consent.actions.every(({ label }) => !label.includes('법인')));
    const intake = choose(chat, '개인사업자로 동의하고 계속');
    assert.equal(intake.fields.map(({ label }) => label).join(', '), '이름, 휴대폰 번호, 사업자등록번호');
    const registration = intake.fields.find(({ label }) => label === '사업자등록번호');
    assert.equal(registration.type, 'password');
    assert.equal(registration.required, true);

    const applicant = { 이름: '이매직', '휴대폰 번호': '010-0000-1234' };
    for (const values of [applicant, { ...applicant, 사업자등록번호: '12' }]) {
      const invalid = choose(chat, '인증번호 받기', values);
      assert.equal(invalid.verification, null);
      assert.ok(invalid.fields.find(({ label }) => label === '사업자등록번호').error);
    }

    const number = '123-45-67890';
    const otp = choose(chat, '인증번호 받기', { ...applicant, 사업자등록번호: number });
    assert.equal(otp.screen.id, '$auditSmsCode');
    const verified = choose(chat, '확인', { 인증번호: otp.verification.code });
    assert.equal(verified.screen.id, 'pairMoveStatus');
    assert.doesNotMatch(JSON.stringify(verified.messages), /123-45-67890|1234567890/);
  }
});

test('08 and 09 match duplicate product and address before handing the exact record to 13', () => {
  for (const [no, startLabel, record] of [[8, '분리 접수', 'ES-261125-003'], [9, '재설치 접수', 'ES-261125-002']]) {
    for (const [address, route] of [['서울 영등포구 신길동', 'S05'], ['서울 영등포구 문래동', 'customMoveDuplicate']]) {
      const chat = begin(no);
      choose(chat, startLabel);
      verify(chat, '010-0000-0004');
      choose(chat, '다른 제품');
      choose(chat, '다음', { '제품명 또는 모델명': '비데 BID-1000' });
      choose(chat, '이사·이동 완료');
      const state = choose(chat, '예약 가능일자 확인', {
        주소: address, '서비스 당일 연락받으실 휴대폰 번호': '010-0000-1234',
      });
      assert.equal(state.screen.id, route);
      if (route !== 'customMoveDuplicate') continue;
      assert.equal(detail(state, '접수번호'), record);
      const lookup = choose(chat, '접수내역 보기');
      assert.equal(lookup.scenario.no, 13);
      assert.equal(lookup.screen.id, 'S04');
      assert.equal(detail(lookup, '접수번호'), record);
    }
  }
});

test('10 routes the non-direct and unavailable known applications before transferee data intake', () => {
  const select = (number) => {
    const chat = begin(10);
    choose(chat, '명의변경 신청');
    choose(chat, 'PASS 본인인증');
    choose(chat, '본인인증 확인');
    choose(chat, '계약번호로 확인');
    return { chat, state: choose(chat, '계약 확인', { 계약번호: number }) };
  };
  const denied = select('CT-250601-007').state;
  assert.equal(denied.screen.id, 'transferEligibilityNotConfirmed');
  assert.equal(denied.screen.kind, 'handoff');
  assert.ok(denied.actions.some(({ label }) => label === '상담사 연결'));
  const { chat, state } = select('CT-250601-008');
  assert.equal(state.screen.id, 'transferAssistedDetails');
  const preview = choose(chat, '개인사업자');
  assert.equal(preview.fields.length, 0);
  assert.equal(detail(preview, '후속 안내 대상'), '현재 계약자');
  assert.equal(detail(choose(chat, '명의변경 접수 요청'), '전달 방법'), '알림톡');
});

test('12 checks the exact diagnosed model and symptom before reusing 13 service details', () => {
  for (const [issue, expected] of [['출수량이 줄었어요', 'S04'], ['물이 나오지 않아요', 'S03']]) {
    const chat = begin(12);
    for (const label of ['정수기 선택', '물·급수', '출수', issue]) choose(chat, label);
    if (expected === 'S03') choose(chat, '서비스 접수');
    const verified = verify(chat, '010-0000-0003');
    assert.equal(verified.screen.id, expected);
    if (expected === 'S04') continue;
    const number = detail(verified, '접수번호');
    assert.equal(number, 'AS-261125-001');
    const lookedUp = choose(chat, '접수내역 보기');
    assert.equal(lookedUp.scenario.no, 13);
    assert.equal(lookedUp.screen.id, 'S03');
    assert.equal(detail(lookedUp, '접수번호'), number);
  }
});

test('13–17 generic identity failures do not disclose order-count or shipment fixtures', () => {
  for (const [no, phone, denied, matched] of [
    [13, '010-0000-0003', 'S05', 'S06'], [14, '010-0000-0002', 'missingCustomer', 'S11'],
    [15, '010-0000-0003', 'missingCustomer', 'S06'], [16, '010-0000-0008', 'S04', 'S05'],
    [17, '010-0000-0004', 'S11', 'createdOrder'], [17, '010-0000-0005', 'S11', 'pending5'],
  ]) {
    assert.equal(verify(begin(no), phone, '권한없음').screen.id, denied);
    assert.equal(verify(begin(no), phone).screen.id, matched);
  }
});
