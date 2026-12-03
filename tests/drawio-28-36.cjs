const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ window: {} });
for (const file of ['scenarios.js', 'audit-01-17.js', 'audit-18-36.js', 'audit-37-50.js', 'engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context, { filename: file });
}
const { SKIXChat, SKIX_SCENARIOS } = context.window;
const serviceAddress = '서울 영등포구 문래동';
const match = { '계약 또는 제품명': '직수 정수기', 주소: serviceAddress };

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

function sms(chat, suffix = '1234') {
  choose(chat, '휴대폰 확인');
  choose(chat, '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: '김매직', '휴대폰 번호': '010-0000-' + suffix });
  return choose(chat, '확인', { 인증번호: verification.code });
}

function labels(state) { return Array.from(state.actions, ({ label }) => label); }
function rows(state) { return Object.fromEntries(state.messages.at(-1).items.map(({ title, detail }) => [title, detail])); }

test('DS28 S11 exposes the exact eight Draw.io selectors and separates landline from mobile', () => {
  const chat = begin(28);
  assert.ok(labels(chat.getState()).includes('계약 명의변경'));
  const verified = sms(chat);
  assert.deepEqual(labels(verified), [
    '계약자 휴대번호 변경', '계약자 개명', '대표자만 변경', '계약자 / 사용자 주소변경',
    '사용자 정보 변경', '계약자 전화번호 변경', '세금계산서 수신 이메일 변경', '상호변경'
  ]);
  choose(chat, '계약자 전화번호 변경');
  const wrong = choose(chat, '전화번호 변경', { '유선 전화번호': '010-0000-5432' });
  assert.equal(wrong.screen.id, 'customerLandline');
  assert.match(wrong.fields[0].error, /휴대폰 번호/);
  const landline = choose(chat, '전화번호 변경', { '유선 전화번호': '02-0000-5432' });
  assert.equal(landline.screen.id, 'landlineSaved');
  assert.match(rows(landline)['계약자 유선 전화번호'], /5432$/);
  assert.doesNotMatch(JSON.stringify(landline.messages), /02-0000-5432/);
  const menu = choose(chat, '다른 항목 변경');
  assert.equal(rows(menu)['계약자 휴대폰 번호'], '010-••••-1234');
  choose(chat, '사용자 정보 변경');
  choose(chat, '이름만 변경');
  const edited = choose(chat, '사용자 이름 변경', { 이름: '임나래' });
  assert.equal(edited.screen.id, 'userNameSaved');
  assert.equal(choose(chat, '재설치가 필요하지 않아요').screen.id, 'customerCareFollowup');
  assert.equal(choose(chat, '안심OK 방문 일정 확인').scenario.no, 30);
});

test('DS29 S11 and S14–S22 distinguish quantity, carrier, and old-address recovery', () => {
  function verifiedFilter() {
    const chat = begin(29);
    choose(chat, '제 필터 배송');
    sms(chat);
    choose(chat, '배송 조회', match);
    return chat;
  }
  const quantity = choose(verifiedFilter(), '받은 필터 수량이 달라요');
  assert.equal(quantity.screen.id, 'filterQuantityReview');
  assert.ok(labels(quantity).every((label) => !label.includes('재발송')));
  const missing = verifiedFilter();
  choose(missing, '배송 완료인데 미수령');
  assert.equal(choose(missing, '이미 택배사에 문의했어요').screen.id, 'filterUndeliveredReview');
  assert.equal(choose(missing, '재발송 요청').screen.id, 's5');
  const moved = verifiedFilter();
  assert.equal(choose(moved, '이사 전 주소에 배송됐어요').screen.id, 'filterOldAddress');
  choose(moved, '배송지 변경');
  const review = choose(moved, '새 배송지 확인', { 주소: '서울 종로구 청계천로 85' });
  assert.equal(review.screen.id, 'filterRecoveryReview');
  assert.match(rows(review)['새 배송 주소'], /서울 종로구/);
  assert.equal(choose(moved, '회수·재발송 요청').screen.id, 's5');
  const address = verifiedFilter();
  choose(address, '다음 배송 주소만 변경');
  const ownerAddress = choose(address, '계약자 주소도 변경');
  assert.equal(ownerAddress.scenario.no, 28);
  assert.equal(ownerAddress.screen.id, 'customerContractAddress');
  assert.equal(ownerAddress.smsApplicant, null);
});

test('DS30 S08 evaluates a visit-month change ahead of the current assignment and arrears', () => {
  const select = (suffix) => {
    const chat = begin(30);
    choose(chat, '관계 확인');
    choose(chat, '계약자 본인');
    sms(chat);
    return { chat, state: choose(chat, '계약 확인', { ...match, '계약 또는 제품명': `SK-261125-${suffix}` }) };
  };
  const overdue = select('031');
  assert.equal(overdue.state.screen.id, 'careVisitMonth');
  assert.equal(rows(overdue.state)['미납 요금'], undefined);
  choose(overdue.chat, '방문월 변경 요청');
  const review = choose(overdue.chat, '요청 내용 확인', { '요청 내용': '1월에 방문해 주세요' });
  assert.equal(review.screen.id, 'careRequested');
  assert.equal(rows(review)['요청 항목'], '방문월 변경');
  assert.equal(choose(select('031').chat, '당월 방문 일정 확인').screen.id, 's4');
  assert.equal(choose(select('030').chat, '당월 방문 일정 확인').screen.id, 's3');
  const appointed = select('029');
  choose(appointed.chat, '당월 방문 일정 확인');
  choose(appointed.chat, '연락처 변경');
  const contact = choose(appointed.chat, '연락처 변경 절차 확인');
  assert.equal(contact.screen.id, 's2');
  assert.equal(contact.scenario.no, 28);
  const pass = choose(appointed.chat, 'PASS 본인인증', { '휴대폰 번호': '010-0000-4321' });
  assert.equal(pass.screen.id, '$auth');
  choose(appointed.chat, '본인인증 확인');
  const returned = choose(appointed.chat, '안심OK 관할 지국 연락 요청');
  assert.equal(returned.scenario.no, 30);
  assert.equal(returned.screen.id, 's5');
  assert.match(rows(returned)['대상 계약'], /5029$/);
});

test('DS31 S04/S09/S16 exposes the exact four families and collects each applicable condition', () => {
  const noModel = () => {
    const chat = begin(31);
    choose(chat, '신규 가입');
    choose(chat, '아직 상담을 신청하지 않았어요');
    const family = choose(chat, '모델을 잘 모르겠어요');
    assert.deepEqual(labels(family), ['정수기', '공기청정기', '비데', '매트리스']);
    return chat;
  };
  const waterChat = noModel();
  const water = choose(waterChat, '정수기');
  assert.deepEqual(Array.from(water.fields, ({ label }) => label), ['주요 기능', '제품 크기', '원수 공급원', '사용 환경']);
  const waterResult = choose(waterChat, '추천 조건 확인', { '주요 기능': '얼음', '제품 크기': '카운터탑형', '원수 공급원': '상수도', '사용 환경': '가정' });
  assert.equal(rows(waterResult)['관심 제품'], '정수기');
  assert.equal(rows(waterResult)['주요 기능'], '얼음');
  assert.equal(rows(choose(waterChat, '가입 조건 확인'))['사용 환경'], '가정');
  const air = noModel();
  choose(air, '공기청정기');
  assert.ok(choose(air, '추천 조건 확인', { '사용 평수': '0' }).fields[0].error);
  assert.equal(rows(choose(air, '추천 조건 확인', { '사용 평수': '18' }))['사용 평수'], '18평');
  const bidet = choose(noModel(), '비데');
  assert.equal(bidet.screen.id, 'subscriptionBidetMatch');
  assert.equal(bidet.fields.length, 0);
  const mattress = noModel();
  choose(mattress, '매트리스');
  const mattressMatch = choose(mattress, '추천 조건 확인', { '매트리스 프레임': '수납형 프레임' });
  assert.equal(rows(mattressMatch)['매트리스 프레임'], '수납형 프레임');
});

test('DS32 S05 and S07 use the recognized record instead of asking the customer to set its status', () => {
  const recognized = (serial) => {
    const chat = begin(32);
    choose(chat, '보유 제품 확인');
    return { chat, result: choose(chat, '제품 제조번호 확인', { '제품 제조번호': serial }) };
  };
  const older = recognized('SKIX-2019-0123');
  assert.equal(older.result.screen.id, 's4');
  assert.equal(choose(older.chat, '신규 구독 상담').scenario.no, 31);
  const unresolved = recognized('SKIX-2026-0123').result;
  assert.equal(unresolved.screen.id, 'membershipContractReview');
  assert.ok(labels(unresolved).every((label) => !/계약 확정|년 경과|개월/.test(label)));
});

test('DS33 and DS34 validate the source applicant inputs before showing a matched record', () => {
  const callback = begin(33);
  choose(callback, '주문 심사·해피콜을 못 받았어요');
  const unknown = choose(callback, '연락한 담당자 확인', { 이름: '다른 고객', '휴대폰 번호': '010-0000-1234' });
  assert.equal(unknown.screen.id, 's4');
  assert.equal(rows(unknown)['선택한 문의'], '주문 심사·해피콜을 못 받았어요');

  const visit = begin(34);
  assert.equal(sms(visit).screen.id, 'visitDirectAddress');
  assert.equal(choose(visit, '방문 주소 확인', { 주소: '서울 강남구 역삼동' }).screen.id, 'visitAddressNotFound');
  choose(visit, '방문 주소 다시 입력');
  assert.equal(choose(visit, '방문 주소 확인', { 주소: serviceAddress }).screen.id, 'visitList');
});

test('DS35 S21 redirects split and reinstallation separately and DS36 keeps the two inquiry paths', () => {
  const cost = (label) => {
    const chat = begin(35);
    choose(chat, '이전설치');
    choose(chat, '제품 확인', { '제품명 또는 모델명': '직수 정수기' });
    choose(chat, '구독 제품');
    choose(chat, '서비스 비용 적용 기준 보기');
    choose(chat, '서비스 접수 안내');
    return choose(chat, label);
  };
  assert.equal(cost('분리·재설치 함께 접수').scenario.no, 8);
  assert.equal(cost('재설치만 접수').scenario.no, 9);
  const pickup = (suffix) => {
    const chat = begin(36);
    choose(chat, '제품 회수');
    sms(chat);
    assert.equal(choose(chat, '회수 계약 조회', { '계약 또는 제품명': `SK-261125-${suffix}` }).screen.id, 'returnInquiry');
    return chat;
  };
  assert.equal(choose(pickup('036'), '정산금 입금 여부').screen.id, 's3');
  const paid = pickup('035');
  assert.equal(choose(paid, '정산금 입금 여부').screen.id, 'returnSettled');
  const detail = choose(paid, '회수일도 확인');
  assert.equal(detail.screen.id, 's4');
  assert.ok(labels(detail).includes('방문 담당자에게 전달'));
  assert.ok(!labels(detail).includes('계속하기'));
  const dates = choose(paid, '회수일 변경');
  const first = labels(dates).find((label) => /일\([월화수목금토일]\) 선택$/.test(label));
  const selected = choose(paid, first);
  const request = choose(paid, '이 날짜로 요청');
  assert.equal(rows(request)['희망 회수일'], selected.selectedDate);
  assert.equal(choose(paid, '방문 담당자에게 전달').screen.id, 'returnNote');
});
