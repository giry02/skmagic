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

test('SR-08 shows the no-appointment notice without a scheduling action for an empty move window', () => {
  const chat = begin(8);
  choose(chat, '분리 접수');
  verify(chat, '010-0000-1234');
  choose(chat, '직수 정수기 선택');
  choose(chat, '이사 예정');
  const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' })
    .format(new Date(Date.now() + 86400000));
  choose(chat, '다음', { '이사 예정일': tomorrow });
  choose(chat, '등록 주소 사용');
  const unavailable = choose(chat, '예약 가능일자 확인', { '서비스 당일 연락받으실 휴대폰 번호': '010-0000-5678' });
  assert.equal(unavailable.screen.id, 'moveNoAppointments');
  assert.match(unavailable.messages.at(-1).text, /예약 가능한 방문일자가 없어요/);
  assert.equal(unavailable.actions.map(({ label }) => label).join(), '상담사 연결');
});

test('SR-09 offers contract address changes in a paired booking only for the recorded subscription product', () => {
  for (const [name, model, expected] of [
    ['이매직', '식기세척기 DWA-2000', 'pairInstallSchedule'],
    ['김매직', '식기세척기 DWA-2000', 'pairInstallSchedule'],
    ['김매직', '직수 정수기 WPU-1000', 'pairAddressConsent']
  ]) {
    const chat = begin(9);
    choose(chat, '분리·재설치 접수');
    choose(chat, '휴대폰 확인');
    verify(chat, '010-0000-1234', name);
    choose(chat, '이사·이동 완료');
    const visitPhone = '010-0000-5678';
    const options = choose(chat, '예약 가능일자 확인', {
      '제품명 또는 모델명': model, 주소: '서울 영등포구 문래동', '서비스 당일 연락받으실 휴대폰 번호': visitPhone,
    });
    chat.choose(options.actions.find(({ label }) => /\d+월.*선택/.test(label)).id);
    const installed = choose(chat, '예약 가능일자 확인', {
      주소: '서울 마포구 공덕동', '서비스 당일 연락받으실 휴대폰 번호': visitPhone,
    });
    assert.equal(installed.screen.id, expected);
  }
});

test('TR-02 routes both urgent entries through the shared operating-hours handoff', () => {
  const diagnosis = begin(11);
  choose(diagnosis, '정수기 선택');
  choose(diagnosis, '증상 직접 입력');
  const urgent = choose(diagnosis, '증상 확인', { '접수 증상': '타는 냄새가 나요' });
  assert.equal(urgent.actions.map(({ label }) => label).join(), '상담사 연결,서비스 접수');
  const booking = begin(12);
  const shortcut = choose(booking, '긴급 증상 안내');
  assert.equal(shortcut.actions.map(({ label }) => label).join(), '상담사 연결,뒤로');
  assert.equal(choose(booking, '상담사 연결').screen.id, '$handoff');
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

test('OC-02 and OC-06 offer counseling when payment is declined or no cancellable transfer remains', () => {
  const chat = begin(10);
  choose(chat, '명의변경 신청');
  choose(chat, 'PASS 본인인증');
  choose(chat, '본인인증 확인');
  choose(chat, '공기청정기 선택');
  assert.equal(choose(chat, '지금은 납부하지 않아요').screen.id, '$handoff');

  chat.start(10);
  choose(chat, '신청 취소');
  choose(chat, '직수 정수기 명의변경 신청 선택');
  choose(chat, '취소 요청');
  chat.start(10);
  const empty = choose(chat, '신청 취소');
  assert.equal(empty.screen.id, 'transferCancelEmpty');
  assert.equal(choose(chat, '상담사 연결').screen.id, '$handoff');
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

test('08, 09 and 12 preserve the two contract-address choices after ownership verification', () => {
  const address = { 주소: '서울 강서구 마곡동', '서비스 당일 연락받으실 휴대폰 번호': '010-0000-6543' };
  const configurations = [
    [8, ['분리 접수'], ['직수 정수기 선택', '이사·이동 완료', '다른 주소 입력'], 'moveAddressConsent', 'moveContractAddressConfirmed'],
    [9, ['재설치 접수'], ['직수 정수기 선택', '이사·이동 완료', '주소 입력'], 'moveAddressConsent', 'moveContractAddressConfirmed'],
    [12, ['정수기 선택', '물·급수', '출수', '출수량이 줄었어요'], ['새 주소'], 'serviceContractAddress', 'serviceContractAddressConfirmed']
  ];
  for (const [no, initial, intake, consentId, confirmationId] of configurations) {
    const continueFrom = (decision) => {
      const chat = begin(no);
      for (const step of initial) choose(chat, step);
      verify(chat, '010-0000-1234');
      for (const step of intake) choose(chat, step);
      let consent = choose(chat, '예약 가능일자 확인', address);
      if (consent.actions.some(({ label }) => label === 'PASS 본인인증')) {
        consent = choose(chat, 'PASS 본인인증');
        if (consent.screen.id === '$auth') consent = choose(chat, '본인인증 확인');
      }
      assert.equal(consent.screen.id, consentId);
      assert.match(consent.messages.at(-1).text, /계약자 주소도 함께 변경할까요/);
      const next = choose(chat, decision);
      if (decision === '아니오') return next.screen.id;
      assert.equal(next.screen.id, confirmationId);
      assert.match(next.messages.at(-1).text, /반영하도록 선택/);
      return choose(chat, '계속').screen.id;
    };
    assert.equal(continueFrom('네'), continueFrom('아니오'));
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

test('13–15 distinguish an unmatched applicant from zero visits and accept a correction', () => {
  for (const [no, mismatchId, emptyId] of [[13, 'S05', 'S06'], [14, 'missingCustomer', 'S09'], [15, 'missingCustomer', 'S06']]) {
    const chat = begin(no);
    const mismatch = verify(chat, '010-0000-1234', '이매직');
    assert.equal(mismatch.screen.id, mismatchId);
    assert.match(mismatch.messages.at(-1).text, /일치하는 고객 정보가 없어/);
    assert.equal(mismatch.messages.at(-1).items.length, 0);
    const retry = choose(chat, '다시 확인하기');
    assert.equal(retry.screen.id, '$nativeSmsConsent');
    const zero = verify(chat, '010-0000-0003');
    assert.equal(zero.screen.id, emptyId);
    assert.equal(zero.messages.at(-1).items.length, 0);
    assert.ok(zero.actions.some(({ label }) => label === '추가 문의'));
    assert.ok(zero.actions.some(({ label }) => label === '상담 종료'));
    if (no === 15) {
      assert.equal(choose(chat, '다시 확인하기').screen.id, '$nativeSmsConsent');
      assert.equal(verify(chat, '010-0000-1234').screen.id, 'S02');
    }
  }
});

test('16 returns both a selected delivery and an empty lookup to the added inquiry prompt', () => {
  for (const phone of ['010-0000-1234', '010-0000-0000']) {
    const chat = begin(16);
    const lookup = verify(chat, phone);
    if (lookup.screen.id === 'S02') choose(chat, '직수 정수기 주문 선택');
    const followUp = choose(chat, '추가 문의');
    assert.equal(followUp.screen.id, 'S07');
    assert.match(followUp.messages.at(-1).text, /다른 내용도 도와드릴까요/);
    assert.equal(choose(chat, '상담 종료').screen.kind, 'closed');
  }
});

test('17 keeps a package order and its current details through address and date confirmations', () => {
  const startPackage = () => {
    const chat = begin(17);
    const list = verify(chat, '010-0000-0007');
    assert.deepEqual(Array.from(list.actions, ({ label }) => label), ['정수기·비데 패키지 주문 선택']);
    return { chat, order: choose(chat, '정수기·비데 패키지 주문 선택') };
  };
  const packageOrder = (state) => {
    assert.equal(detail(state, '주문번호'), 'DL-261125-003');
    assert.equal(detail(state, '제품명'), '직수 정수기 · 비데');
  };
  const { chat, order } = startPackage();
  packageOrder(order);
  const warning = choose(chat, '배송주소 수정');
  assert.equal(warning.screen.id, 'packageAddressChange');
  assert.match(warning.messages.at(-1).text, /모든 제품의 배송주소/);
  packageOrder(warning);
  packageOrder(choose(chat, '확인'));
  const review = choose(chat, '주소 확인', { '배송 주소': '서울 종로구 청계천로 85' });
  assert.equal(review.screen.id, 'deliveryAddressConfirm');
  packageOrder(review);
  assert.ok(!chat.context.deliveryEvents.includes('IF_AICC_P004'));
  const address = choose(chat, '배송주소 변경 요청');
  packageOrder(address);
  assert.equal(detail(address, '배송일자'), detail(order, '배송일자'));
  assert.equal(detail(address, '변경 전 배송지'), detail(order, '배송지'));
  assert.equal(detail(address, '배송지'), '서울 종로구 •••');
  assert.doesNotMatch(JSON.stringify(address.messages), /청계천로\s+85/);

  const dated = startPackage();
  const dateWarning = choose(dated.chat, '배송일정 수정');
  assert.equal(dateWarning.screen.id, 'packageDateChange');
  assert.match(dateWarning.messages.at(-1).text, /모든 제품의 배송일/);
  const request = choose(dated.chat, '확인');
  packageOrder(request);
  const dates = choose(dated.chat, '예약 가능일자 확인', { '희망 배송일': request.fields[0].sample });
  packageOrder(dates);
  const selected = choose(dated.chat, dates.actions.find(({ label }) => /일\s*\([월화수목금토일]\) 선택$/u.test(label)).label);
  const date = choose(dated.chat, '확인');
  packageOrder(date);
  assert.equal(detail(date, '배송일자'), selected.selectedDate);
  assert.equal(detail(date, '변경 전 배송일자'), detail(dated.order, '배송일자'));
  assert.equal(detail(date, '배송지'), detail(dated.order, '배송지'));
  assert.equal(detail(date, '변경 전 배송지'), undefined);
});

test('17 discards an abandoned address when the customer starts a separate date change', () => {
  const chat = begin(17);
  verify(chat, '010-0000-0011');
  const original = choose(chat, '직수 정수기 주문 선택');
  choose(chat, '배송주소 수정');
  const resume = choose(chat, '주소 확인', { '배송 주소': '서울 종로구 청계천로 85' });
  assert.equal(resume.screen.id, 'requestedDeliveryDate');
  choose(chat, '뒤로');
  const request = choose(chat, '배송일정 수정');
  const dates = choose(chat, '예약 가능일자 확인', { '희망 배송일': request.fields[0].sample });
  assert.equal(detail(dates, '새 배송주소'), undefined);
  choose(chat, dates.actions.find(({ label }) => /일\s*\([월화수목금토일]\) 선택$/u.test(label)).label);
  const completed = choose(chat, '확인');
  assert.equal(detail(completed, '배송지'), detail(original, '배송지'));
  assert.equal(detail(completed, '변경 전 배송지'), undefined);
});

test('14 only asks for a move date on the address-change route for separation/reinstallation', () => {
  const change = (product) => {
    const chat = begin(14);
    verify(chat, '010-0000-0011');
    choose(chat, product);
    choose(chat, '접수내용 변경');
    const originalDate = detail(chat.getState(), '방문 예정일');
    choose(chat, '방문주소');
    const unavailable = choose(chat, '주소 확인', { 주소: '해외 미국 뉴욕' });
    assert.equal(unavailable.screen.id, 'S08');
    choose(chat, '주소 다시 입력');
    const next = choose(chat, '주소 확인', { 주소: '서울 종로구 청계천로 85' });
    return { chat, next, originalDate };
  };

  const as = change('직수 정수기 접수 선택');
  assert.equal(as.next.screen.id, 'S04');
  assert.equal(detail(as.next, '새 방문주소'), '서울 종로구');
  assert.ok(!as.next.actions.some(({ label }) => label === as.originalDate + ' 선택'));
  const day = as.next.actions.find(({ label }) => /일\([월화수목금토일]\) 선택$/u.test(label));
  assert.ok(day);
  choose(as.chat, day.label);
  assert.equal(detail(choose(as.chat, '변경 요청'), '방문 주소'), '서울 종로구');

  const split = change('비데 분리 접수 선택');
  assert.equal(split.next.screen.id, 'moveDateForChange');
  assert.equal(split.next.fields[0].label, '이사 예정일');
});

test('13 and 15 preserve a cancellation on a fresh lookup by the verified applicant only', () => {
  const chat = begin(15);
  verify(chat, '010-0000-1234');
  choose(chat, '직수 정수기 접수 선택');
  choose(chat, '접수취소');
  choose(chat, '기타');
  assert.equal(detail(choose(chat, '취소 요청'), '접수번호'), 'AS-261125-001');
  assert.equal(detail(chat.start(13), '접수번호'), 'ES-261125-002');

  chat.reset();
  chat.start(13);
  const fresh = verify(chat, '010-0000-0008');
  assert.equal(detail(fresh, '접수번호'), 'AS-261125-001');
});

test('17 applies only a reachable address and keeps the masked update for fresh 16 lookups', () => {
  const chat = begin(17);
  verify(chat, '010-0000-1234');
  choose(chat, '직수 정수기 주문 선택');
  choose(chat, '배송주소 수정');
  const unavailable = choose(chat, '주소 확인', { '배송 주소': '해외 미국 뉴욕' });
  assert.equal(unavailable.screen.id, 'S09');
  choose(chat, '주소 다시 입력');
  choose(chat, '주소 확인', { '배송 주소': '서울 종로구 청계천로 85' });
  const changed = choose(chat, '배송주소 변경 요청');
  assert.equal(detail(changed, '배송지'), '서울 종로구 •••');

  chat.start(16);
  assert.equal(detail(choose(chat, '직수 정수기 주문 선택'), '배송지'), '서울 종로구 •••');

  chat.start(17);
  choose(chat, '직수 정수기 주문 선택');
  choose(chat, '설치마스터 전달 요청');
  const memo = choose(chat, '전달 요청', { '전달 요청 사항': '010-1234-5678로 연락해 주세요.' });
  assert.equal(detail(memo, '요청사항'), '••••-5678로 연락해 주세요.');
  assert.doesNotMatch(JSON.stringify(memo.messages), /010-1234-5678/);
});
