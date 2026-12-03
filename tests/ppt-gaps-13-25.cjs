const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const sandbox = vm.createContext({ window: {} });
for (const name of ["scenarios", "audit-01-17", "audit-18-36", "audit-37-50", "engine"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", name + ".js"), "utf8"), sandbox, { filename: name });
}

function start(no) {
  const chat = new sandbox.window.SKIXChat(sandbox.window.SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function choose(chat, label, fields) {
  const action = chat.getState().actions.find((entry) => entry.label === label);
  assert.ok(action, `Missing ${label} at ${chat.scenario.no}:${chat.screen.id}`);
  return chat.choose(action.id, fields);
}

function phone(chat, name = "김매직", number = "010-0000-1234") {
  if (chat.getState().actions.some(({ label }) => label === "휴대폰 확인")) choose(chat, "휴대폰 확인");
  choose(chat, "동의하고 계속");
  const requested = choose(chat, "인증번호 받기", { 이름: name, "휴대폰 번호": number });
  return choose(chat, "확인", { 인증번호: requested.verification.code });
}

function contract(chat, name) {
  return choose(chat, "계약 확인", { "계약 또는 제품명": name });
}

function row(state, title) {
  return state.messages.at(-1).items?.find((entry) => entry.title === title)?.detail;
}

test("AS and delivery lookup expose records only to modeled identities", () => {
  for (const [no, failure, success] of [
    [13, "S05", "S02"], [14, "missingCustomer", "S01"], [15, "missingCustomer", "S02"],
    [16, "S04", "S02"], [17, "S11", "S02"],
  ]) {
    assert.equal(phone(start(no), "김매직", "010-4444-9999").screen.id, failure);
    assert.equal(phone(start(no), "다른 고객").screen.id, failure);
    assert.equal(phone(start(no)).screen.id, success);
  }
  assert.equal(phone(start(16), "김매직", "010-0000-0005").screen.id, "pending5");
  assert.doesNotMatch(phone(start(16)).messages.at(-1).text, /오전 10시/);
  assert.match(phone(start(13), "김매직", "010-0000-0008").messages.at(-1).text, /오전 10시/);
});

test("wrong-contact lookup checks both the receiving number and the inquiry", () => {
  const chat = start(18);
  choose(chat, "오컨택·오전달");
  const missed = choose(chat, "확인", { "휴대폰 번호": "010-0000-1234", "요청 내용": "일치하지 않음" });
  assert.equal(missed.screen.id, "s6");
  const recognized = start(18);
  choose(recognized, "오컨택·오전달");
  assert.equal(choose(recognized, "확인", { "휴대폰 번호": "010-0000-0002", "요청 내용": "방문 안내를 받았어요" }).screen.id, "s4");
  assert.equal(choose(recognized, "관계가 없어요").screen.id, "replaceNumber");
});

test("18 checks installation stage, relationship, and identity before routing to the source topic", () => {
  assert.equal(choose(start(18), "제품 설치 전").scenario.no, 16);
  for (const [role, topic, target] of [
    ["계약자 본인", "계약기간·위약금 문의", 7],
    ["제품 사용자", "AS상담접수", 12],
    ["계약자 본인", "고객정보·결제정보 확인 / 변경", 28]
  ]) {
    const chat = start(18);
    choose(chat, "제품 설치 후");
    choose(chat, role);
    choose(chat, topic);
    assert.equal(phone(chat).scenario.no, target);
  }
  const denied = start(18);
  choose(denied, "제품 설치 후");
  choose(denied, "제품 사용자");
  assert.equal(choose(denied, "계약기간·위약금 문의").screen.id, "contactRelationshipDenied");
  const mismatch = start(18);
  choose(mismatch, "제품 설치 후");
  choose(mismatch, "계약자 본인");
  choose(mismatch, "AS상담접수");
  assert.equal(phone(mismatch, "다른 고객").screen.id, "contactRelationshipDenied");
  const payer = start(18);
  choose(payer, "제품 설치 후");
  choose(payer, "납부자 본인");
  choose(payer, "고객정보·결제정보 확인 / 변경");
  choose(payer, "배우자·성년 직계가족인 납부자 본인");
  assert.equal(phone(payer).screen.id, "payerContactReview");
});

test("delivery date changes preserve the reason and memo in the selected order preview", () => {
  const chat = start(17);
  phone(chat);
  choose(chat, "직수 정수기 주문 선택");
  choose(chat, "배송일정 수정");
  const looking = choose(chat, "예약 가능일자 확인", {
    "희망 배송일": chat.getState().fields[0].sample,
    "일정 변경 사유": "이사 일정 조정", "배송 변경 메모": "경비실에 먼저 들러 주세요.",
  });
  const date = looking.actions.find(({ label }) => /일\s*\([월화수목금토일]\) 선택$/u.test(label));
  assert.ok(date);
  choose(chat, date.label);
  const result = choose(chat, "확인");
  assert.equal(row(result, "일정 변경 사유"), "이사 일정 조정");
  assert.equal(row(result, "배송 변경 메모"), "경비실에 먼저 들러 주세요.");
});

test("billing document requests retain contract, date and individually selected calculation options", () => {
  assert.equal(phone(start(19), "다른 고객").screen.id, "s5");
  const chat = start(19);
  phone(chat);
  assert.equal(contract(chat, "공기청정기").screen.id, "s1");
  choose(chat, "수납");
  choose(chat, "일회성");
  choose(chat, "확인", { 시작일: "2026-11-01", 종료일: "2026-11-25" });
  choose(chat, "포함");
  choose(chat, "건별");
  choose(chat, "이메일");
  const receipt = choose(chat, "발송 요청", { "이메일 주소": "audit@example.com" });
  assert.equal(row(receipt, "대상 계약"), "공기청정기");
  assert.equal(row(receipt, "조회 기간"), "2026-11-01 ~ 2026-11-25");
  assert.equal(row(receipt, "선수금"), "포함");
  assert.equal(row(receipt, "부가세 기준"), "건별");
  assert.equal(choose(chat, "요금 납부로 이동").screen.id, "documentPaymentDecision");
  assert.equal(choose(chat, "현재 결제정보로 납부").screen.id, "paymentScope");
});

test("19 exposes nine source document choices after the selected contract is verified", () => {
  const formActions = [
    ["청구/청구상세", "invoiceFormats"], ["완납", "billPeriod"], ["구독계획표", "billPeriod"],
    ["수납", "receiptFrequency"], ["미납", "billProvisionalPeriod"], ["부채증명서", "billProvisional"],
    ["고객계약정보확인서", "s4"], ["계약서", "s3"], ["가상계좌확인서", "s4"]
  ];
  for (const [label, screen] of formActions) {
    const chat = start(19);
    phone(chat);
    const formats = contract(chat, "직수 정수기");
    assert.deepEqual(Array.from(formats.actions, ({ label }) => label), formActions.map(([name]) => name));
    const next = choose(chat, label);
    assert.equal(next.screen.id, screen);
    if (label === "고객계약정보확인서") {
      assert.deepEqual(Array.from(next.actions, ({ label }) => label), ["알림톡", "이메일", "FAX"]);
      assert.equal(choose(chat, "알림톡").fields[0].label, "휴대폰 번호");
      const sent = choose(chat, "발송 요청", { "휴대폰 번호": "010-0000-5555" });
      assert.equal(row(sent, "수신처"), "010-••••-5555");
      assert.equal(row(sent, "발송 문서"), "고객계약정보확인서");
      assert.ok(sent.actions.every(({ label }) => label !== "요금 납부로 이동"));
    }
  }
  const unknown = start(19);
  phone(unknown);
  assert.equal(contract(unknown, "없는 계약").screen.id, "s5");
});

test("19 separates registered contract delivery and recurring bills from an actual outstanding balance", () => {
  const changed = start(19);
  phone(changed);
  contract(changed, "SK-261125-019");
  const contractChannels = choose(changed, "계약서");
  assert.equal(contractChannels.screen.id, "reissuedSubscription");
  assert.deepEqual(Array.from(contractChannels.actions, ({ label }) => label), ["등록된 번호로 알림톡 받기", "이메일로 받기"]);
  assert.equal(row(contractChannels, "등록 휴대폰 번호"), "010-••••-1234");
  assert.equal(row(choose(changed, "등록된 번호로 알림톡 받기"), "수신처"), "010-••••-1234");

  const scheduled = start(19);
  phone(scheduled);
  contract(scheduled, "직수 정수기");
  choose(scheduled, "청구/청구상세");
  choose(scheduled, "상세 청구서");
  const scheduleDays = choose(scheduled, "정기성");
  assert.deepEqual(Array.from(scheduleDays.actions, ({ label }) => label), ["매월 3일", "매월 10일", "매월 20일", "매월 25일"]);
  choose(scheduled, "매월 20일");
  choose(scheduled, "총액");
  choose(scheduled, "이메일");
  const registered = choose(scheduled, "발송 요청", { "이메일 주소": "audit@example.com" });
  assert.equal(row(registered, "정기 발송일"), "매월 20일");
  assert.equal(row(registered, "발송 문서"), "상세 청구서");
  assert.deepEqual(Array.from(registered.actions, ({ label }) => label), ["추가 문의", "상담 종료"]);

  const settled = start(19);
  phone(settled);
  contract(settled, "직수 정수기");
  choose(settled, "부채증명서");
  choose(settled, "제외");
  choose(settled, "건별");
  choose(settled, "이메일");
  const sent = choose(settled, "발송 요청", { "이메일 주소": "audit@example.com" });
  assert.deepEqual(Array.from(sent.actions, ({ label }) => label), ["추가 문의", "상담 종료"]);
});

test("service treatment records require the applicant, product, type and processed date to match", () => {
  function intake(name) {
    const chat = start(22);
    choose(chat, "일반 서비스");
    choose(chat, "확인", { 이름: name, "휴대폰 번호": "010-0000-1234", 주소: "서울 영등포구 문래동" });
    return chat;
  }
  assert.equal(intake("다른 고객").screen.id, "s5");
  const chat = intake("김매직");
  choose(chat, "직수 정수기");
  choose(chat, "일반 AS");
  assert.deepEqual(Array.from(chat.getState().fields, ({ label }) => label), ["시작일", "종료일"]);
  assert.equal(choose(chat, "확인", {
    시작일: "1970-01-01", 종료일: "1970-01-02",
  }).screen.id, "serviceNoPeriodRecord");
  choose(chat, "조회 조건 변경");
  assert.equal(choose(chat, "확인", {
    시작일: "2026-11-01", 종료일: "2026-11-30",
  }).screen.id, "s4");
  choose(chat, "이메일");
  const request = choose(chat, "발송 요청", { "이메일 주소": "audit@example.com" });
  assert.equal(row(request, "대상 제품"), "직수 정수기 · WPU-1000");
  assert.equal(row(request, "서비스 처리일"), "2026-11-25");
  const linked = start(22);
  choose(linked, "계약 제품");
  phone(linked);
  assert.equal(contract(linked, "WPU-1000").screen.id, "s3");
  const date = choose(linked, "일반 AS");
  assert.deepEqual(Array.from(date.fields, ({ label }) => label), ["시작일", "종료일"]);
  assert.equal(choose(linked, "확인", { 시작일: "2026-11-01", 종료일: "2026-11-30" }).screen.id, "s4");
});

test("24 treats giro branches as outside public scope and collects the virtual account conditions", () => {
  for (const label of ["지로 재발송", "지로 발송 확인", "지로 발송 누락 확인"]) {
    assert.equal(choose(start(24), label).screen.id, "giroScopeExcluded");
  }
  const chat = start(24);
  choose(chat, "가상계좌 재발송");
  phone(chat);
  assert.equal(contract(chat, "직수 정수기").screen.id, "virtualAccountPaymentOptions");
  const issue = choose(chat, "가상계좌 발급");
  const due = issue.fields.find(({ label }) => label === "납부 마감일").sample;
  const invalid = choose(chat, "가상계좌 발급 요청", { "매출 회차": "미확인", "납부 마감일": "2000-01-01", 은행: "신한은행" });
  assert.equal(invalid.screen.id, "virtualAccountIssue");
  assert.ok(invalid.fields.filter(({ error }) => error).length >= 2);
  const preview = choose(chat, "가상계좌 발급 요청", { "매출 회차": "1회차", "납부 마감일": due, 은행: "신한은행" });
  assert.equal(preview.screen.id, "virtualAccountIssueReview");
  assert.equal(row(preview, "대상 계약"), "직수 정수기");
  assert.equal(row(preview, "납부 마감일"), due);
  assert.match(preview.messages.at(-1).text, /실제 계좌 발급과 전송은 운영 환경/);
});

test("card receipt Alimtalk accepts a supplied recipient and masks it in the request preview", () => {
  const chat = start(23);
  choose(chat, "카드 결제 이력 확인");
  contract(chat, "직수 정수기");
  phone(chat);
  choose(chat, "확인", { 시작일: "2026-11-01", 종료일: "2026-11-30" });
  choose(chat, "11월 카드 결제 내역 선택");
  choose(chat, "카드영수증");
  const recipient = choose(chat, "알림톡");
  assert.equal(recipient.fields[0].label, "휴대폰 번호");
  const result = choose(chat, "발송 요청", { "휴대폰 번호": "010-0000-4321" });
  assert.equal(row(result, "수신처"), "010-••••-4321");
  assert.equal(row(result, "납부 금액"), "29,900원");
});

test("25 shows noneligibility before exposing corporate-only giro combining or splitting inputs", () => {
  for (const action of ["지로 통합발행", "지로 분리발행"]) {
    const chat = start(25);
    const excluded = choose(chat, action);
    assert.equal(excluded.screen.id, "giroScopeExcluded");
    assert.deepEqual(Array.from(excluded.actions, ({ label }) => label), ["추가 문의", "상담 종료"]);
    assert.equal(excluded.fields.length, 0);
  }
});

test("19 previews and requests AlimTalk delivery to the new confirmed registered phone", () => {
  const chat = start(28);
  phone(chat);
  choose(chat, "계약자 휴대번호 변경");
  choose(chat, "PASS 본인인증", { "휴대폰 번호": "010-0000-2828" });
  assert.equal(row(choose(chat, "본인인증 확인"), "계약자 휴대폰 번호"), "010-••••-2828");
  assert.equal(chat.start(19).screen.id, "documentContractLookup");
  contract(chat, "직수 정수기");
  assert.equal(row(choose(chat, "계약서"), "등록 휴대폰 번호"), "010-••••-2828");
  assert.equal(row(choose(chat, "등록된 번호로 알림톡 받기"), "수신처"), "010-••••-2828");
});

test("19 and 24 route selected virtual-account contracts into DS03 without substituting another contract", () => {
  for (const no of [19, 24]) {
    const chat = start(no);
    if (no === 24) choose(chat, "가상계좌 재발송");
    phone(chat);
    const record = contract(chat, "SK-261125-058");
    const selected = no === 19 ? choose(chat, "가상계좌확인서") : record;
    assert.equal(row(selected, "대상 계약"), "SK-••••-5058");
    const preview = choose(chat, "결제정보 변경");
    assert.equal(preview.screen.id, "documentPaymentUnavailable");
    assert.equal(preview.scenario.no, 3);
    assert.equal(row(preview, "대상 계약"), "SK-••••-5058");
    assert.ok(preview.actions.some(({ label }) => label === "상담사 연결"));
  }
});

test("20 validates the offered inquiry choices and dates, and lists all distinct contracts on the request", () => {
  const chat = start(20);
  phone(chat);
  choose(chat, "계약 선택하기");
  const details = choose(chat, "확인", { "조회할 계약": "직수 정수기, WPU-1000，공기청정기" });
  assert.equal(row(details, "대상 계약"), "직수 정수기 · 공기청정기");
  const today = details.fields.find(({ label }) => label === "희망 회수일").sample;
  const invalid = choose(chat, "해약 사유와 회수일 확인", {
    "해약 유형": "없는 유형", "해약 사유": "분류되지 않은 사유", "희망 회수일": "2000-01-01"
  });
  assert.equal(invalid.screen.id, "s3");
  assert.ok(invalid.fields.every(({ error }) => error));
  const channel = choose(chat, "해약 사유와 회수일 확인", {
    "해약 유형": "구독 해약", "해약 사유": "이용 종료", "희망 회수일": today
  });
  assert.equal(channel.screen.id, "terminationInquiryCombinedChannel");
  choose(chat, "이메일");
  const request = choose(chat, "발송 요청", { "이메일 주소": "audit@example.com" });
  assert.equal(row(request, "대상 계약"), "직수 정수기 · 공기청정기");
  assert.equal(row(request, "해약 사유"), "제품 이용 종료");
  assert.equal(row(request, "희망 회수일"), today);
});

test("21 exposes each known contract status when finalization stages are mixed", () => {
  const chat = start(21);
  phone(chat);
  const review = contract(chat, "SK-261125-020, SK-261125-022, SK-261125-023");
  assert.equal(review.screen.id, "returnMixedStatus");
  assert.equal(row(review, "SK-••••-5020"), "해약 확정");
  assert.equal(row(review, "SK-••••-5022"), "제품 회수 완료 · 해약 미확정");
  assert.equal(row(review, "SK-••••-5023"), "제품 회수 전");
  assert.ok(review.actions.every(({ label }) => !["알림톡", "이메일", "팩스"].includes(label)));
  choose(chat, "계약 다시 선택");
  assert.equal(row(contract(chat, "직수 정수기, 공기청정기"), "대상 계약"), "직수 정수기 · 공기청정기");
});

test("26 obtains a specific identical-payment decision before the evidence step", () => {
  for (const [answer, destination] of [["동일한 납부정보로 진행", "s5"], ["기존 납부정보 유지", "mergeReselect"]]) {
    const chat = start(26);
    phone(chat);
    choose(chat, "계약 선택하기");
    const mismatch = choose(chat, "확인", {
      "첫 번째 계약": "직수 정수기", "두 번째 계약": "SK-261125-027", "대표 계약": "직수 정수기"
    });
    assert.equal(mismatch.screen.id, "s4");
    assert.equal(choose(chat, answer).screen.id, destination);
    if (destination === "mergeReselect") assert.equal(choose(chat, "계약 다시 선택").screen.id, "s2");
  }
});

test("26 scopes mismatch recovery to selected contracts and 27 distinguishes a nonrepresentative member", () => {
  const merge = start(26);
  phone(merge);
  choose(merge, "계약 선택하기");
  assert.equal(choose(merge, "확인", {
    "첫 번째 계약": "직수 정수기", "두 번째 계약": "SK-261125-027", "대표 계약": "직수 정수기"
  }).screen.id, "s4");
  const scope = choose(merge, "결제정보 변경");
  assert.deepEqual(Array.from(scope.actions, ({ label }) => label), ["직수 정수기 선택", "SK-••••-5027 선택", "뒤로"]);
  const unavailable = choose(merge, "SK-••••-5027 선택");
  assert.equal(unavailable.screen.id, "mergePaymentEditUnavailable");
  assert.equal(row(unavailable, "선택한 계약"), "SK-••••-5027");
  choose(merge, "다른 계약 선택");
  const edit = choose(merge, "직수 정수기 선택");
  assert.equal(edit.scenario.no, 3);
  assert.equal(edit.screen.id, "ordinaryPaymentDetails");
  assert.match(row(edit, "직수 정수기"), /WPU-1000/);

  const split = start(27);
  phone(split);
  assert.equal(contract(split, "ACL-1000").screen.id, "splitNotRepresentative");
  assert.equal(choose(split, "대표 계약 다시 입력").screen.id, "splitLookup");
  assert.equal(contract(split, "CT-250601-001").screen.id, "s2");
});
