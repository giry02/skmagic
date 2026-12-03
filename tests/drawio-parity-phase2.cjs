const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const now = new Date('2026-12-23T05:00:00Z').valueOf();
const context = vm.createContext({ window: {}, Date: class extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
} });
for (const name of ['scenarios', 'partner-cards', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
  const file = path.join(__dirname, '..', 'src', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
}
const { SKIXChat, SKIX_SCENARIOS } = context.window;
const address = '서울 영등포구 문래동';
const ownerPhone = '010-0000-1234';
const ownerName = '김매직';

function begin(no) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, values = {}) {
  const state = chat.getState();
  const action = state.actions.find((item) => item.label === label);
  assert.ok(action && !action.disabled, `Expected enabled ${state.scenario.no}:${state.screen.id} ${label}`);
  return chat.choose(action.id, values);
}

function sequence(chat, ...labels) {
  for (const label of labels) choose(chat, label);
}

function submitInput(chat, values) {
  const id = chat.getState().inputSubmitActionId;
  assert.ok(id, 'Expected freeform input to continue to a read-only review');
  return chat.choose(id, values, { echo: false });
}

function verifyPhone(chat, { phone = ownerPhone, name = ownerName, business } = {}) {
  const available = chat.getState().actions;
  const entry = available.find(({ label }) => /^(휴대폰 확인|휴대폰으로 확인)$/.test(label));
  if (entry) choose(chat, entry.label);
  choose(chat, business ? '개인사업자로 동의하고 계속' : '동의하고 계속');
  const { verification } = choose(chat, '인증번호 받기', { 이름: name, '휴대폰 번호': phone, 사업자등록번호: business });
  return choose(chat, '확인', { 인증번호: verification.code });
}

function verifyPass(chat) {
  return sequence(chat, 'PASS 본인인증', '본인인증 확인');
}

function items(state) {
  return Object.fromEntries(state.messages.at(-1).items.map(({ title, detail }) => [title, detail]));
}

test('DS18 C02/C04 verify different roles before opening the corresponding service', () => {
  const user = begin(18);
  sequence(user, '제품 설치 후', '제품 사용자', 'AS상담접수');
  assert.equal(verifyPhone(user, { name: '박가람', phone: '010-0000-1802' }).scenario.no, 12);

  const wrongRole = begin(18);
  sequence(wrongRole, '제품 설치 후', '제품 사용자', 'AS상담접수');
  assert.equal(verifyPhone(wrongRole, { name: '이하나', phone: '010-0000-1804' }).screen.id, 'contactRelationshipDenied');

  const payer = begin(18);
  sequence(payer, '제품 설치 후', '납부자 본인', '고객정보·결제정보 확인 / 변경', '배우자·성년 직계가족인 납부자 본인');
  assert.equal(verifyPhone(payer, { name: '이하나', phone: '010-0000-1804' }).screen.id, 'payerPaymentChange');
  assert.equal(choose(payer, '납부정보 변경 확인').scenario.no, 3);
});

test('DS28 C08/C13 require a matching business record and reuse verified registration', () => {
  const personal = begin(28);
  verifyPhone(personal);
  assert.equal(choose(personal, '상호변경').screen.id, 'tradeNameBusinessCheck');
  assert.equal(submitInput(personal, { 사업자등록번호: '123-45-67890' }).screen.id, 'customerBusinessIneligible');

  const business = begin(28);
  assert.equal(verifyPhone(business, { business: '000-00-00000' }).actions.length, 8);
  const representative = choose(business, '대표자만 변경');
  assert.equal(representative.screen.id, 'representativeEvidence');
  assert.doesNotMatch(JSON.stringify(representative.messages), /000-00-00000/);
});

test('DS29 allows a verified product user to find and update only their registered filter delivery', () => {
  const chat = begin(29);
  choose(chat, '제 필터 배송');
  assert.equal(verifyPhone(chat, { name: '박가람', phone: '010-0000-1802' }).screen.id, 'filterLookup');
  assert.equal(submitInput(chat, { '계약 또는 제품명': 'SK-261125-129', 주소: address }).screen.id, 'filterContractNotFound');
  choose(chat, '계약·주소 다시 입력');
  assert.equal(submitInput(chat, { '계약 또는 제품명': 'WPU-1000', 주소: address }).screen.id, 'filterIssue');
  sequence(chat, '다음 배송 주소만 변경', '제품 사용·필터 배송 주소만 변경');
  const saved = choose(chat, '주소 변경', { 주소: '서울 강서구 가양동' });
  assert.equal(items(saved)['다음 배송 주소'], '서울 강서구 가양동');
  chat.start(29);
  choose(chat, '제 필터 배송');
  submitInput(chat, { '계약 또는 제품명': '직수 정수기', 주소: '서울 강서구 가양동' });
  assert.equal(items(choose(chat, '등록 배송 주소 확인'))['등록 배송 주소'], '서울 강서구 가양동');
});

test('DS30 C01/C03 allows a verified product user only their registered contract', () => {
  const chat = begin(30);
  sequence(chat, '관계 확인', '제품 사용자');
  assert.equal(verifyPhone(chat, { name: '박가람', phone: '010-0000-1802' }).screen.id, 'careLookup');
  assert.equal(submitInput(chat, { '계약 또는 제품명': 'SK-261125-031', 주소: address }).screen.id, 'careContractNotFound');
  choose(chat, '계약·주소 다시 입력');
  submitInput(chat, { '계약 또는 제품명': 'SK-261125-029', 주소: address });
  sequence(chat, '당월 방문 일정 확인', '방문 담당자 연락 요청', '관할 지국 연락 요청');
  const review = submitInput(chat, { '요청 내용': '방문 시간을 확인하고 싶어요' });
  assert.equal(items(review)['대상 계약'], 'SK-••••-5029');
  assert.equal(items(review)['요청 대상'], '안심OK 관할 지국');
  assert.equal(items(review)['요청 사항'], '방문 시간을 확인하고 싶어요');
});

test('DS35 C04 explains cost criteria without asking the customer to judge warranty or fault', () => {
  const publicChat = begin(35);
  choose(publicChat, 'AS 점검');
  const guidance = submitInput(publicChat, { '제품명 또는 모델명': '직수 정수기' });
  assert.ok(guidance.actions.every(({ label }) => !/과실|하자보수기간 내/.test(label)));
  assert.ok(items(guidance)['보증 예외']);

  const registered = begin(35);
  choose(registered, '등록 제품 비용 확인');
  verifyPhone(registered, { name: '박가람', phone: '010-0000-1802' });
  submitInput(registered, { '제품명 또는 모델명': '직수 정수기', 주소: address });
  assert.equal(choose(registered, 'AS 점검').screen.id, 'serviceActiveCoverage');
});

test('DS34 and DS36 carry the selected visit into staff review without claiming delivery', () => {
  const visit = begin(34);
  verifyPhone(visit);
  submitInput(visit, { 주소: address });
  sequence(visit, '직수 정수기 접수 선택', '사전 연락 요청');
  const visitReview = submitInput(visit, { '요청 사항': '오전에 연락해 주세요' });
  assert.match(visitReview.messages.at(-1).text, /실제 전달.*운영 환경/);
  assert.equal(items(choose(visit, '상담 요청 안내'))['접수번호'], items(visitReview)['접수번호']);

  const pickup = begin(36);
  choose(pickup, '제품 회수');
  verifyPhone(pickup);
  submitInput(pickup, { '계약 또는 제품명': 'SK-261125-037' });
  sequence(pickup, '회수일·기사 연락', '회수일 변경', '방문 담당자에게 전달');
  const pickupReview = submitInput(pickup, { '요청 내용': '오후에 연락해 주세요' });
  assert.match(pickupReview.messages.at(-1).text, /실제 전달.*운영 환경/);
  assert.equal(items(pickupReview)['요청 사항'], '오후에 연락해 주세요');
  assert.equal(items(choose(pickup, '상담 요청 안내'))['대상 계약'], 'SK-••••-5037');
});

test('DS39 C04/C09 keeps the selected contract and displays the owner-account and source refund schedule', () => {
  const paid = begin(39);
  choose(paid, '이번 달 납부 결과');
  submitInput(paid, { '계약 또는 제품명': 'SK-261125-039' });
  verifyPass(paid);
  assert.equal(items(paid.getState())['대상 계약'], 'SK-••••-5039');
  assert.equal(items(paid.getState())['당월 납부 상태'], '납부 완료');
  assert.equal(items(paid.getState())['납부 금액·방법'], '상담 확인 필요');

  const arrears = begin(39);
  choose(arrears, '미납요금 조회·납부');
  submitInput(arrears, { '계약 또는 제품명': 'SK-261125-040' });
  verifyPass(arrears);
  const review = choose(arrears, '미납요금 납부');
  assert.equal(items(review)['대상 계약'], 'SK-••••-5040');
  assert.doesNotMatch(JSON.stringify(review.messages.at(-1)), /29,900원|직수 정수기/);

  const duplicate = begin(39);
  choose(duplicate, '이중 결제·가상계좌 입금');
  submitInput(duplicate, { '계약 또는 제품명': 'SK-261125-044' });
  verifyPass(duplicate);
  sequence(duplicate, '가상계좌 입금 처리 확인', '다음 달 구독료에 반영 요청', '반영하지 않고 환불 확인');
  const refund = choose(duplicate, '2026년 11월 중복 입금 선택');
  assert.equal(items(refund)['대상 계약'], 'SK-••••-5044');
  assert.match(items(refund)['정기 환불 기준'], /화요일.*금요일/);
  assert.match(items(refund)['환불 계좌'], /계약자 명의/);
  assert.equal(items(choose(duplicate, '환불 계좌 확인 상담'))['대상 계약'], 'SK-••••-5044');
});

test('DS42 C04/C06/C07 retains renewal information and the selected contract in the staff path', () => {
  const switchChat = begin(42);
  choose(switchChat, '연장 여부 확인');
  submitInput(switchChat, { '계약 또는 제품명': 'SK-261125-042' });
  verifyPass(switchChat);
  const review = choose(switchChat, '교체 구독 상담');
  assert.match(items(review)['요청 대상'], /관할 지국.*MC/);
  assert.equal(items(choose(switchChat, '교체 구독 상담 요청'))['멤버십 계약'], 'SK-••••-5042');

  const termination = begin(42);
  choose(termination, '멤버십 해약 문의');
  submitInput(termination, { '계약 또는 제품명': 'SK-261125-043' });
  verifyPass(termination);
  assert.equal(termination.getState().screen.id, 'membershipTerminationArrears');
  const date = choose(termination, '해약 희망일·사유 입력');
  assert.match(date.messages.at(-1).text, /만료 2개월 전.*알림톡/);
  const staff = submitInput(termination, { '해약 희망일': '2026-12-29', '해약 사유': '서비스 이용 계획 변경' });
  assert.equal(items(staff)['멤버십 계약'], 'SK-••••-5043');
  assert.equal(items(staff)['납입 예정금액'], '상담 확인 필요');
});

test('DS44 C07/C08 requests a visit only after the selected valve, date and phone have been reviewed', () => {
  const chat = begin(44);
  choose(chat, '재설치 방문');
  const installation = submitInput(chat, { '제품명 또는 모델명': '직수 정수기', '설치 장소': '주방 싱크대' });
  assert.equal(items(installation)['설치 장소'], '주방 싱크대');
  assert.ok(installation.actions.every(({ label }) => label !== '계속하기'));
  choose(chat, '재설치 방문 접수');
  const valve = submitInput(chat, { 이름: ownerName, 주소: address, '휴대폰 번호': ownerPhone });
  assert.equal(valve.screen.id, 'valveChoice');
  assert.equal(valve.fields.length, 0);
  assert.equal(items(valve)['접수번호'], undefined);
  const date = choose(chat, '조리수 밸브 함께 설치');
  assert.equal(date.screen.id, 's6');
  assert.ok(date.actions.every(({ label }) => label !== '재설치 방문 요청'));
  const review = submitInput(chat, { '희망 날짜': '2026-12-29', '방문 연락처': '' });
  assert.equal(items(review)['방문 연락처'], '010-••••-1234');
  assert.equal(items(review)['조리수 밸브'], '함께 설치');
  assert.equal(items(review)['설치 장소'], '주방 싱크대');
  assert.equal(items(review)['접수번호'], undefined);
  const booked = choose(chat, '재설치 방문 요청');
  assert.equal(booked.screen.id, 'valveBooked');
  assert.equal(items(booked)['설치 장소'], '주방 싱크대');
  assert.equal(items(choose(chat, '사전 연락 요청'))['대상 접수'], 'ES-261125-044');
});

test('DS49 C03 changes only the chosen preview consent and explains the real update boundary', () => {
  const chat = begin(49);
  verifyPhone(chat);
  choose(chat, '마케팅 활용');
  const withdrawn = choose(chat, '동의 철회');
  assert.match(withdrawn.messages.at(-1).text, /요청을 확인.*실제 반영은 운영 환경/);
  const state = choose(chat, '동의 상태 다시 보기');
  assert.equal(items(state)['마케팅 활용'], '미동의');
  assert.equal(items(state)['영리성 정보 수신'], '동의');
});
