const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function begin(no, now) {
  const sandbox = vm.createContext({ window: {} });
  if (now) {
    const currentTime = typeof now === "function" ? now : () => now;
    sandbox.Date = class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [currentTime()]));
      }
      static now() {
        return Date.parse(currentTime());
      }
    };
  }
  for (const file of ["scenarios.js", "audit-01-17.js", "audit-18-36.js", "audit-37-50.js", "engine.js"]) {
    const source = fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");
    vm.runInContext(source, sandbox, { filename: file });
  }
  const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;
  const chat = new SKIXChat(SKIX_SCENARIOS);
  chat.start(no);
  return chat;
}

function go(chat, label, inputs = {}) {
  const { actions, fields, screen } = chat.getState();
  const action = actions.find((item) => item.label === label);
  assert.ok(action, `Missing ${label} at ${screen?.id}`);
  const values = Object.fromEntries(fields.filter((field) => !field.readonly)
    .map((field) => [field.label, inputs[field.label] ?? field.sample ?? ""]));
  return chat.choose(action.id, values);
}

function approve(chat) {
  go(chat, "PASS 본인인증");
  return go(chat, "본인인증 확인");
}

function value(state, title) {
  return state.messages.at(-1).items.find((item) => item.title === title)?.detail;
}

function companyDocument(name, now) {
  const chat = begin(37, now);
  assert.equal(go(chat, name).screen.id, "documentAuthority");
  assert.equal(go(chat, "계약자 본인").screen.id, "documentAuth");
  assert.equal(approve(chat).screen.id, "s3");
  assert.equal(go(chat, "계약 확인").screen.id, "s5");
  return chat;
}

test("37 checks Seoul issuance dates only for one-time certificates after contract verification", () => {
  for (const [name, cutoff, early] of [
    ["4대보험 완납증명서", 15, "insuranceAvailability"],
    ["건강·연금 완납증명서", 15, "insuranceAvailability"],
    ["국세 완납증명서", 5, "taxAvailability"],
    ["지방세 완납증명서", 5, "taxAvailability"]
  ]) {
    const time = (day) => `2026-12-${String(day).padStart(2, "0")}T00:00:00+09:00`;
    const before = companyDocument(name, time(cutoff - 1));
    const earlyState = go(before, "일회성");
    assert.equal(earlyState.screen.id, early);
    assert.match(earlyState.messages.at(-1).text, new RegExp(`12월 완납증명서는 ${cutoff}일 이후`));
    assert.equal(go(before, "전월분 받기").screen.id, "s7");
    go(before, "이메일");
    const mailed = go(before, "발송 요청", { "이메일 주소": "previous@example.com" });
    assert.equal(value(mailed, "서류 기간"), "전월분");
    assert.equal(value(mailed, "수신 이메일"), "p••@example.com");

    const boundary = companyDocument(name, time(cutoff));
    assert.equal(go(boundary, "일회성").screen.id, "documentSameDayReview");
    assert.ok(boundary.getState().actions.some(({ label }) => label === "오늘 발송 가능 여부 확인"));

    let now = time(cutoff - 1);
    const after = companyDocument(name, () => now);
    now = time(cutoff + 1);
    assert.equal(go(after, "일회성").screen.id, "s7");
    go(after, "FAX");
    assert.equal(value(go(after, "발송 요청", { "FAX 번호": "02-1234-9876" }), "서류 기간"), "당월분");
  }
});

test("37 offers regular schedules on early dates and requires the recipients for each chosen channel", () => {
  const channels = [
    ["이메일", ["이메일 주소"], ["a••@example.com", undefined]],
    ["FAX", ["FAX 번호"], [undefined, "••-••••-9876"]],
    ["이메일+팩스", ["이메일 주소", "FAX 번호"], ["a••@example.com", "••-••••-9876"]]
  ];
  for (const [channel, required, masked] of channels) {
    const chat = companyDocument("국세 완납증명서", "2026-12-02T10:00:00+09:00");
    go(chat, "정기성");
    assert.equal(go(chat, "이 날짜로 계속", { "정기 발송일": "29일" }).screen.id, "s6");
    assert.equal(go(chat, "이 날짜로 계속", { "정기 발송일": "28일" }).screen.id, "s7");
    const form = go(chat, channel);
    assert.deepEqual(Array.from(form.fields, ({ label }) => label), required);
    const blank = Object.fromEntries(required.map((label) => [label, ""]));
    assert.equal(go(chat, "발송 요청", blank).screen.id, form.screen.id);
    if (required.includes("FAX 번호")) {
      assert.match(go(chat, "발송 요청", { "FAX 번호": "1234" }).fields.find(({ label }) => label === "FAX 번호").error, /지역번호/);
    }
    const result = go(chat, "발송 요청", { "이메일 주소": "account@example.com", "FAX 번호": "02-1234-9876" });
    assert.equal(result.screen.id, "s8");
    assert.equal(value(result, "발송 방식"), channel);
    assert.equal(value(result, "정기 발송일"), "28일");
    assert.equal(value(result, "서류 기간"), undefined);
    assert.equal(value(result, "수신 이메일"), masked[0]);
    assert.equal(value(result, "수신 팩스"), masked[1]);
    assert.doesNotMatch(JSON.stringify(result.messages), /account@example\.com|02-1234-9876/);
  }
});

test("38 offers a memo only for verified pending-delivery orders without claiming cancellation", () => {
  const openOrder = (label) => {
    const chat = begin(38);
    go(chat, "주문 확인");
    go(chat, "주문 조회", { 이름: "김매직", "휴대폰 번호": "010-0000-1234", 주소: "서울 영등포구 문래동" });
    return [chat, go(chat, label)];
  };
  const [chat] = openOrder("직수 정수기 · 구독 · 납품대기");
  assert.equal(value(go(chat, "주문 메모로 남기기"), "주문번호"), "DL-261125-001");
  const preview = go(chat, "메모 요청 확인", { "주문에 남길 내용": "연락 가능한 시간을 확인해 주세요." });
  assert.equal(preview.screen.id, "pendingOrderMemoReview");
  assert.equal(value(preview, "배송 상태"), "납품대기");
  assert.equal(value(preview, "요청 사항"), "연락 가능한 시간을 확인해 주세요.");
  assert.ok(preview.actions.every(({ label }) => !/취소|설치 담당자/.test(label)));
  for (const text of ["비데 · 납품생성", "식기세척기 · 출고"]) {
    const [, state] = openOrder(text);
    assert.ok(state.actions.every(({ label }) => label !== "주문 메모로 남기기"));
  }
});

test("39 asks before carrying forward duplicate payment and keeps the same-day counselor fallback", () => {
  const deposit = (suffix) => {
    const chat = begin(39);
    go(chat, "이중 결제·가상계좌 입금");
    go(chat, "계약 확인", { "계약 또는 제품명": `SK-261125-${suffix}` });
    approve(chat);
    return [chat, go(chat, "가상계좌 입금 처리 확인")];
  };
  const [, today] = deposit("039");
  assert.equal(today.screen.id, "depositTomorrow");
  assert.ok(today.actions.some(({ label }) => label === "상담사 연결"));
  for (const [approval, target] of [["다음 달 구독료에 반영 동의", "depositCarryRequest"], ["반영하지 않고 환불 확인", "duplicateDepositPeriod"]]) {
    const [chat] = deposit("044");
    assert.equal(go(chat, "다음 달 구독료에 반영 요청").screen.id, "depositCarryDecision");
    assert.equal(go(chat, approval).screen.id, target);
  }
});

test("41 routes the excluded oven away from Kyungdong and masks the contact SMS recipient", () => {
  const excluded = begin(41);
  go(excluded, "모델명 입력");
  assert.equal(go(excluded, "모델명 확인", { "제품명 또는 모델명": "전기오븐레인지 EONB450" }).screen.id, "s7");
  const chat = begin(41);
  go(chat, "제품 유형으로 찾기");
  const partner = go(chat, "가스·전기·인덕션 레인지 또는 전기오븐레인지");
  assert.equal(value(partner, "고객센터"), "1588-1144");
  assert.equal(go(chat, "문자로 받기").screen.id, "providerTextUnavailable");
  go(chat, "휴대폰 확인");
  go(chat, "동의하고 계속");
  const { verification } = go(chat, "인증번호 받기", { "휴대폰 번호": "010-0000-5678" });
  const review = go(chat, "확인", { 인증번호: verification.code });
  assert.equal(value(review, "받는 번호"), "010-••••-5678");
  assert.equal(review.fields.length, 0);
  const confirmation = go(chat, "문자 발송 요청");
  assert.equal(value(confirmation, "받는 번호"), "010-••••-5678");
  assert.ok(confirmation.actions.some(({ label }) => label === "상담 종료"));
});

test("42 accepts a confirmed opt-out just before the Seoul expiry month and keeps the registered result available", () => {
  let now = "2026-11-30T14:59:59Z";
  const chat = begin(42, () => now);
  go(chat, "자동연장 거부");
  go(chat, "대상 계약 확인");
  assert.match(approve(chat).messages.at(-1).text, /되돌릴 수 없어요/);
  go(chat, "원복 불가 안내 확인");
  assert.equal(go(chat, "자동연장 거부에 동의").screen.id, "optOutReason");
  assert.equal(go(chat, "연장 거부 등록", { "연장 거부 사유": "" }).screen.id, "optOutReason");
  go(chat, "연장 거부 등록");
  assert.equal(value(go(chat, "멤버십 상태 확인"), "자동연장"), "제외");
  now = "2026-11-30T15:00:00Z";
  chat.start(42);
  go(chat, "연장 여부 확인");
  assert.equal(go(chat, "연장 상태 확인").screen.id, "optOutStatus");
});

test("42 shows the closed opt-out period at and after the Seoul expiry month", () => {
  for (const now of ["2026-11-30T15:00:00Z", "2026-12-31T15:00:01Z"]) {
    const chat = begin(42, now);
    go(chat, "자동연장 거부");
    go(chat, "대상 계약 확인");
    const closed = approve(chat);
    assert.equal(closed.screen.id, "optOutDeadline");
    assert.equal(value(closed, "만료 예정월"), "2026년 12월");
    assert.equal(value(closed, "거부 접수기간"), "종료");
    assert.equal(value(closed, "자동연장"), undefined);
    assert.deepEqual(Array.from(closed.actions, ({ label }) => label), ["상담사 연결", "다른 문의"]);
    assert.equal(closed.fields.length, 0);
    chat.start(42);
    go(chat, "연장 여부 확인");
    const renewal = go(chat, "연장 상태 확인");
    assert.equal(renewal.screen.id, "s3");
    assert.match(renewal.messages.at(-1).text, /최대 7년/);
    assert.equal(go(chat, "자동연장 거부 검토").screen.id, "optOutDeadline");
  }
});

test("42 rechecks the opt-out deadline on submission without registering a late request", () => {
  let now = "2026-11-30T14:59:59Z";
  const chat = begin(42, () => now);
  go(chat, "자동연장 거부");
  go(chat, "대상 계약 확인");
  approve(chat);
  go(chat, "원복 불가 안내 확인");
  assert.equal(go(chat, "자동연장 거부에 동의").screen.id, "optOutReason");
  now = "2026-11-30T15:00:00Z";
  assert.equal(go(chat, "연장 거부 등록").screen.id, "optOutDeadline");
  now = "2026-11-30T14:59:59Z";
  chat.start(42);
  go(chat, "연장 여부 확인");
  assert.equal(go(chat, "연장 상태 확인").screen.id, "s3");
});

test("42 blocks unknown membership and keeps the selected termination request", () => {
  const unknown = begin(42);
  go(unknown, "자동연장 거부");
  go(unknown, "대상 계약 확인", { "계약 또는 제품명": "UNKNOWN-777" });
  assert.equal(approve(unknown).screen.id, "s2");
  const chat = begin(42);
  go(chat, "멤버십 해약 문의");
  go(chat, "대상 계약 확인");
  approve(chat);
  const review = go(chat, "해약 상담 내용 확인", { "해약 희망일": "2026-12-10", "해약 사유": "이사 예정" });
  assert.equal(value(review, "해약 희망일"), "2026년 12월 10일(목)");
  assert.equal(value(review, "해약 사유"), "이사 예정");
  assert.equal(value(review, "납입 예정금액"), "상담 확인 필요");
  assert.match(review.messages.at(-1).text, /납부 후 해약/);

  const retaining = begin(42, "2026-11-25T09:00:00+09:00");
  go(retaining, "자동연장 거부");
  go(retaining, "대상 계약 확인");
  approve(retaining);
  go(retaining, "원복 불가 안내 확인");
  assert.match(go(retaining, "유지하기").messages.at(-1).text, /최대 7년/);
});

test("43 verifies the contract for benefits and unopened physical gift exchange without a defect time gate", () => {
  const chat = begin(43);
  go(chat, "혜택 종류·발송일");
  assert.equal(go(chat, "계약 확인", { "계약 또는 제품명": "SK-261125-061" }).screen.id, "giftAuth");
  assert.equal(value(approve(chat), "혜택 종류"), "네이버페이");
  const exchange = begin(43);
  go(exchange, "사은품 변경");
  assert.equal(go(exchange, "실물 사은품").screen.id, "s4");
  assert.equal(go(exchange, "아직 개봉하거나 사용하지 않았어요").screen.id, "giftChangeLookup");
  go(exchange, "계약 확인", { "계약 또는 제품명": "SK-261125-062" });
  const exchangeReview = approve(exchange);
  assert.equal(exchangeReview.screen.id, "giftReview");
  assert.equal(value(exchangeReview, "사은품"), "휴대용 선풍기");
  assert.ok(exchangeReview.actions.every(({ label }) => !/7일/.test(label)));
  for (const [target, benefit] of [["직수 정수기", "구독 포인트"], ["SK-261125-061", "네이버페이"]]) {
    const digital = begin(43);
    go(digital, "사은품 변경");
    go(digital, "포인트·네이버페이");
    go(digital, "계약 확인", { "계약 또는 제품명": target });
    const shown = approve(digital);
    assert.equal(shown.screen.id, "digitalGiftChange");
    assert.equal(value(shown, "혜택 종류"), benefit);
    assert.ok(shown.actions.every(({ label }) => !/개봉/.test(label)));
  }
  for (const label of ["사은품 변경", "불량 또는 판매처 문의"]) {
    const unknown = begin(43);
    go(unknown, label);
    if (label === "사은품 변경") go(unknown, "포인트·네이버페이");
    else go(unknown, "판매처 연락 요청");
    go(unknown, "계약 확인", { "계약 또는 제품명": "UNKNOWN-777" });
    assert.equal(approve(unknown).screen.id, "giftUnconfirmed");
    assert.ok(unknown.getState().actions.every(({ label: action }) => !/개봉|불량/.test(action)));
  }
});

test("43 separates the seven-day defective gift branch and checks all parcel recipient fields", () => {
  const support = (dateChoice) => {
    const chat = begin(43);
    go(chat, "불량 또는 판매처 문의");
    assert.equal(go(chat, "사은품 불량").screen.id, "giftReceivedDate");
    return [chat, go(chat, dateChoice)];
  };
  const [, late] = support("받은 지 7일이 지났어요");
  assert.equal(late.screen.id, "giftLate");
  assert.equal(late.fields.length, 0);
  const [eligible, lookup] = support("받은 지 7일 이내예요");
  assert.equal(lookup.screen.id, "giftSupportLookup");
  go(eligible, "계약 확인", { "계약 또는 제품명": "SK-261125-062" });
  const proof = approve(eligible);
  assert.equal(proof.screen.id, "giftEvidence");
  assert.match(value(proof, "준비할 사진"), /불량/);
  assert.equal(value(proof, "사은품"), "휴대용 선풍기");
  for (const [phone, address, expected] of [
    ["010-0000-0062", "서울 영등포구 문래동", "parcelGift"],
    ["010-0000-1234", "서울 영등포구 문래동", "parcelProduct"],
    ["010-0000-0062", "서울 영등포구 여의도동", "unmatchedParcel"]
  ]) {
    const chat = begin(43);
    go(chat, "주문하지 않은 택배");
    go(chat, "송장 정보로 주문 확인");
    const result = go(chat, "배송 정보 확인", { 이름: "김매직", "휴대폰 번호": phone, 주소: address });
    assert.equal(result.screen.id, expected);
    if (expected === "parcelGift") assert.equal(value(result, "제품코드"), "FRGMEGAICEFAN");
    if (expected === "parcelProduct") assert.equal(value(result, "주문번호"), "DL-261125-001");
    if (expected === "unmatchedParcel") assert.equal(value(result, "배송 구분"), undefined);
  }
});

test("44 checks a move-related site visit from the next business day and carries the appointment into callback", () => {
  const chat = begin(44, "2026-11-26T09:00:00+09:00");
  go(chat, "재설치 방문");
  go(chat, "설치 환경 확인", { "제품명 또는 모델명": "식기세척기" });
  go(chat, "이사 후 설치 환경 확인");
  go(chat, "설치 고객 확인", { 주소: "서울 영등포구 문래동 101호" });
  const form = go(chat, "이사 예정일 확인", { "이사 예정일": "2026-11-27" });
  assert.equal(value(form, "재설치할 제품"), "식기세척기");
  const tooSoon = go(chat, "일정과 연락처 확인", { "희망 날짜": "2026-11-28" });
  assert.match(tooSoon.fields.find((field) => field.label === "희망 날짜").error, /영업일/);
  go(chat, "일정과 연락처 확인");
  const appointment = go(chat, "재설치 방문 요청");
  assert.equal(value(appointment, "접수번호"), "ES-261125-044");
  assert.equal(value(appointment, "재설치할 제품"), "식기세척기");
  assert.equal(value(appointment, "방문 주소"), "서울 영등포구 •••");
  assert.doesNotMatch(JSON.stringify(appointment.messages), /101호/);
  const callback = go(chat, "사전 연락 요청");
  assert.equal(callback.scenario.no, 34);
  assert.equal(callback.screen.id, "visitCallbackNote");
  assert.equal(value(callback, "대상 접수"), "ES-261125-044");
  assert.equal(value(callback, "방문 희망일"), "11월 30일(월)");
  assert.ok(callback.fields.some(({ label }) => label === "요청 사항"));
});

test("44 carries the checked model into 09 without skipping phone verification", () => {
  for (const phone of ["010-0000-1234", "010-0000-0000"]) {
    const chat = begin(44, "2026-11-26T09:00:00+09:00");
    go(chat, "재설치 방문");
    go(chat, "설치 환경 확인", { "제품명 또는 모델명": "DWA-2000 식기세척기" });
    const entry = go(chat, "보유 제품으로 재설치 접수");
    assert.equal(entry.scenario.no, 9);
    assert.equal(entry.screen.id, "$nativeSmsConsent");
    assert.ok(!entry.actions.some(({ label }) => label === "앞서 확인한 제품 선택"));
    go(chat, "동의하고 계속");
    const { verification } = go(chat, "인증번호 받기", { "휴대폰 번호": phone });
    const lookup = go(chat, "확인", { 인증번호: verification.code });
    const previous = lookup.actions.find(({ label }) => label === "앞서 확인한 제품 선택");
    assert.equal(previous.card.title, "DWA-2000 식기세척기");
    assert.equal(go(chat, "앞서 확인한 제품 선택").screen.id, "customMoveStatus");
    go(chat, "이사 예정");
    go(chat, "다음", { "이사 예정일": "2026-11-27" });
    const dates = go(chat, "예약 가능일자 확인");
    assert.equal(dates.screen.id, "S05");
    assert.equal(dates.actions[0].label, "11월 28일(토) 선택");
    go(chat, dates.actions[0].label);
    assert.equal(value(go(chat, "접수 요청"), "접수제품"), "DWA-2000 식기세척기");
  }
});

test("44 separates uncertain standalone cost, contact reuse and masked notice", () => {
  const chat = begin(44, "2026-11-26T09:00:00+09:00");
  go(chat, "재설치 방문");
  go(chat, "설치 환경 확인", { "제품명 또는 모델명": "직수 정수기" });
  go(chat, "재설치 방문 접수");
  assert.equal(go(chat, "설치 고객 확인", { "휴대폰 번호": "010-0000-0009" }).screen.id, "installationMultipleCustomers");
  const valve = go(chat, "설치 환경 확인으로 계속");
  assert.equal(value(valve, "재설치할 제품"), "직수 정수기");
  assert.equal(value(valve, "방문 연락처"), undefined);
  go(chat, "조리수 밸브 필요 없음");
  const review = go(chat, "일정과 연락처 확인");
  assert.equal(value(review, "방문 연락처"), "010-••••-0009");
  const booked = go(chat, "재설치 방문 요청");
  assert.equal(value(booked, "재설치 예상 비용"), undefined);
  assert.match(value(booked, "재설치 비용"), /구독·멤버십·일시불/);
  const notice = go(chat, "접수 안내 알림톡 받기");
  assert.equal(value(notice, "받는 방법"), "알림톡");
  assert.equal(value(notice, "받는 번호"), "010-••••-0009");
  const callback = go(chat, "사전 연락 요청");
  assert.equal(callback.scenario.no, 34);
  assert.equal(callback.screen.id, "visitCallbackNote");
  assert.equal(value(callback, "대상 접수"), "ES-261125-044");
});

test("44 shows separate sink-top guidance and the sourced hose configurations without invented dimensions", () => {
  const chat = begin(44);
  const countertop = go(chat, "싱크대 상판 타공 가능 여부");
  assert.equal(countertop.screen.id, "countertopGuide");
  assert.equal(countertop.fields.length, 0);
  const guide = go(chat, "타공 크기·호스 안내");
  assert.equal(value(guide, "정수기 호스 구성"), "급수만 · 급수+배수 · 급수+배수+조리수 밸브");
  assert.equal(value(guide, "식기세척기"), "용량과 모델에 따라 확인");
  assert.doesNotMatch(JSON.stringify(guide.messages.at(-1)), /\d\s*(?:mm|cm|㎜)/);
});

test("44 resolves a shared verified number by registered address and carries the chosen product into 09", () => {
  const chat = begin(44, "2026-11-26T09:00:00+09:00");
  go(chat, "재설치 방문");
  go(chat, "설치 환경 확인", { "제품명 또는 모델명": "식기세척기" });
  go(chat, "재설치 방문 접수");
  go(chat, "설치 고객 확인", { "휴대폰 번호": "010-0000-0009" });
  go(chat, "등록 고객 확인");
  go(chat, "휴대폰 확인");
  go(chat, "동의하고 계속");
  const { verification } = go(chat, "인증번호 받기", { "휴대폰 번호": "010-0000-0009" });
  go(chat, "확인", { 인증번호: verification.code });
  const addressMismatch = go(chat, "등록 고객 조회", { "등록된 사용 주소": "서울 영등포구 여의도동 103호" });
  assert.equal(addressMismatch.screen.id, "installationAddressMismatch");
  assert.equal(value(addressMismatch, "보유 제품"), undefined);
  assert.doesNotMatch(JSON.stringify(addressMismatch.messages), /103호/);
  assert.equal(go(chat, "등록 주소 다시 입력").screen.id, "installationRegisteredAddress");
  const match = go(chat, "등록 고객 조회");
  assert.equal(value(match, "보유 제품"), "직수 정수기 · WPU-1000");
  assert.equal(value(match, "연락처"), "010-••••-0009");
  go(chat, "다른 주소 확인");
  const second = go(chat, "등록 고객 조회", { "등록된 사용 주소": "서울 영등포구 신길동" });
  assert.equal(value(second, "보유 제품"), "식기세척기 · DWA-2000");
  const reinstall = go(chat, "식기세척기 재설치 선택");
  assert.equal(reinstall.scenario.no, 9);
  assert.ok(reinstall.actions.every(({ label }) => !/휴대폰 확인|인증번호 받기/.test(label)));
  assert.equal(reinstall.actions.find(({ label }) => label === "앞서 확인한 제품 선택")?.card?.title, "식기세척기 DWA-2000");
});

test("44 allows correcting a rejected applicant only through a fresh SMS verification", () => {
  const chat = begin(44, "2026-11-26T09:00:00+09:00");
  go(chat, "재설치 방문");
  go(chat, "설치 환경 확인", { "제품명 또는 모델명": "식기세척기" });
  go(chat, "재설치 방문 접수");
  go(chat, "설치 고객 확인", { "휴대폰 번호": "010-0000-0009" });
  go(chat, "등록 고객 확인");
  go(chat, "휴대폰 확인");
  go(chat, "동의하고 계속");
  const rejected = go(chat, "인증번호 받기", { 이름: "김다른", "휴대폰 번호": "010-0000-0009" });
  const noMatch = go(chat, "확인", { 인증번호: rejected.verification.code });
  assert.equal(noMatch.screen.id, "installationCustomerMismatch");
  assert.equal(value(noMatch, "보유 제품"), undefined);
  assert.equal(go(chat, "등록 정보 다시 확인").screen.id, "$auditSmsConsent");
  go(chat, "동의하고 계속");
  const corrected = go(chat, "인증번호 받기", { "휴대폰 번호": "010-0000-0009" });
  assert.equal(go(chat, "확인", { 인증번호: corrected.verification.code }).screen.id, "installationRegisteredAddress");
  assert.equal(value(go(chat, "등록 고객 조회"), "보유 제품"), "직수 정수기 · WPU-1000");
});

test("45 calculates a nonstandard estimate but requires verified remaining months before payment", () => {
  const chat = begin(45, "2026-11-26T09:00:00+09:00");
  go(chat, "선납 금액·할인 확인");
  go(chat, "대상 계약 확인", { "계약 또는 제품명": "SK-261125-045" });
  approve(chat);
  assert.equal(go(chat, "선납 금액 확인", { "선납 개월 수": "0" }).screen.id, "specialPrepaid");
  assert.equal(value(go(chat, "선납 금액 확인"), "수납 예정금액"), "358,800원");
  go(chat, "개월 수 다시 입력");
  const estimate = go(chat, "선납 금액 확인", { "선납 개월 수": "9999" });
  assert.ok(estimate.actions.every(({ label }) => !/선납 진행|결제수단|가상계좌/.test(label)));
  const review = go(chat, "납부 가능 회차 확인");
  assert.equal(review.screen.id, "freeMonthsReview");
  assert.equal(review.screen.kind, "handoff");
  assert.ok(review.actions.every(({ label }) => !/선납 진행|결제수단|가상계좌/.test(label)));
});

test("45 regular contracts can issue an unpaid virtual account without a receipt", () => {
  const chat = begin(45, "2026-11-26T09:00:00+09:00");
  go(chat, "선납 금액·할인 확인");
  go(chat, "대상 계약 확인", { "계약 또는 제품명": "직수 정수기" });
  approve(chat);
  const quote = go(chat, "1년 금액 확인");
  assert.equal(value(quote, "할인율"), "4%");
  assert.equal(value(quote, "적용 회차 범위"), "12~23회차");
  assert.ok(quote.actions.every(({ label }) => label !== "계속하기"));
  go(chat, "선납 시작 회차 변경");
  assert.equal(value(go(chat, "13회차부터 적용"), "적용 회차 범위"), "13~24회차");
  go(chat, "선납 진행");
  go(chat, "발행하지 않기");
  go(chat, "가상계좌");
  const issued = go(chat, "가상계좌 발급");
  assert.equal(value(issued, "입금 금액"), "344,448원");
  assert.equal(value(issued, "적용 회차 범위"), "13~24회차");
  assert.equal(value(issued, "선납 상태"), "입금 대기");
  assert.equal(value(issued, "선납 적용 기간"), "12개월");
  assert.ok(!issued.actions.some((action) => action.label.includes("영수증")));
});

test("45 tax invoice lookup checks contract and issue date before resend", () => {
  for (const [contract, expected] of [["SK-261125-063", "prepaidTaxInvoice"], ["직수 정수기", "prepaidTaxApproved"]]) {
    const chat = begin(45);
    go(chat, "선납 견적서·영수증");
    go(chat, "선납 상태 확인", { "계약 또는 제품명": contract });
    approve(chat);
    go(chat, "세금계산서 재발송 문의");
    assert.equal(go(chat, "세금계산서 조회", { "세금계산서 발행일": "2026-11-24" }).screen.id, "prepaidTaxInvoiceNotFound");
    go(chat, "발행일 다시 입력");
    const matched = go(chat, "세금계산서 조회");
    assert.equal(matched.screen.id, expected);
    assert.equal(value(matched, "세금계산서 발행일"), "2026년 11월 25일");
    assert.equal(matched.actions.some(({ label }) => label === "등록된 이메일로 재발송"), expected === "prepaidTaxInvoice");
  }
});

test("45 shows the same payment and quote choices immediately after either invoice preference", () => {
  for (const [preference, status] of [["세금계산서 발행", "발행 요청"], ["발행하지 않기", "발행 안 함"]]) {
    const chat = begin(45);
    go(chat, "선납 금액·할인 확인");
    go(chat, "대상 계약 확인", { "계약 또는 제품명": "직수 정수기" });
    approve(chat);
    for (const label of ["1년 금액 확인", "선납 진행"]) go(chat, label);
    const methods = go(chat, preference);
    assert.equal(methods.screen.id, "prepaidPaymentMethods");
    assert.equal(value(methods, "세금계산서"), status);
    assert.deepEqual(Array.from(methods.actions, ({ label }) => label), ["카드", "실시간 계좌이체", "가상계좌", "견적서 먼저 받기"]);
    assert.equal(go(chat, "견적서 먼저 받기").inputSubmitActionId, null);
    assert.equal(chat.context.prepaidPaymentDate, undefined);
  }
});

test("45 retains the settled tender, selected term, and known payment date on its result and receipt", () => {
  for (const method of ["카드", "실시간 계좌이체"]) {
    const chat = begin(45, "2026-11-26T09:00:00+09:00");
    for (const label of ["선납 금액·할인 확인", "대상 계약 확인"]) go(chat, label);
    approve(chat);
    for (const label of ["2년 금액 확인", "선납 진행", "발행하지 않기"]) go(chat, label);
    go(chat, method);
    let settled;
    if (method === "카드") {
      go(chat, "다른 카드로 납부");
      go(chat, "카드 정보 확인", { 카드번호: "0000000000007788", 할부기간: "2개월" });
      settled = approve(chat);
      assert.equal(value(settled, "결제수단"), "카드 · 끝자리 7788");
      assert.equal(value(settled, "할부 기간"), "2개월");
    } else {
      go(chat, "다른 계좌로 이체");
      go(chat, "계좌 확인", { 은행: "신한은행", 계좌번호: "000000007788" });
      go(chat, "PASS 전자서명");
      settled = go(chat, "전자서명 확인");
      assert.equal(value(settled, "결제수단"), "실시간 계좌이체 · 신한은행 · 끝자리 7788");
    }
    assert.equal(value(settled, "대상 계약"), "직수 정수기 · WPU-1000");
    assert.equal(value(settled, "선납 적용 기간"), "24개월");
    assert.equal(value(settled, "결제일"), "2026년 11월 26일(목)");
    assert.equal(value(settled, "결제 금액"), "674,544원");
    go(chat, "선납 영수증 받기");
    go(chat, "이메일");
    assert.equal(value(go(chat, "발송 요청"), "결제 금액"), "674,544원");
  }
  const priorReceipt = begin(45);
  go(priorReceipt, "선납 견적서·영수증");
  go(priorReceipt, "선납 상태 확인");
  approve(priorReceipt);
  go(priorReceipt, "선납 영수증");
  go(priorReceipt, "이메일");
  const sent = go(priorReceipt, "발송 요청");
  assert.equal(value(sent, "대상 계약"), "직수 정수기 · WPU-1000");
  assert.equal(value(sent, "결제 금액"), undefined);
  assert.equal(value(sent, "결제일"), undefined);
});

test("45 separates a declined card PASS or electronic signature from payment success", () => {
  for (const account of [false, true]) {
    const chat = begin(45, "2026-11-26T09:00:00+09:00");
    for (const label of ["선납 금액·할인 확인", "대상 계약 확인"]) go(chat, label);
    approve(chat);
    for (const label of ["1년 금액 확인", "선납 진행", "발행하지 않기"]) go(chat, label);
    go(chat, account ? "실시간 계좌이체" : "카드");
    go(chat, account ? "다른 계좌로 이체" : "다른 카드로 납부");
    if (account) go(chat, "계좌 확인", { 은행: "신한은행", 계좌번호: "000000000018" });
    else go(chat, "카드 정보 확인", { 카드번호: "0000000000000018", 할부기간: "일시불" });
    go(chat, account ? "PASS 전자서명" : "PASS 본인인증");
    const declined = go(chat, account ? "전자서명 확인" : "본인인증 확인");
    assert.equal(declined.screen.id, "commonPassRetry");
    assert.equal(chat.context.prepaidPaymentDate, undefined);
    assert.ok(!declined.actions.some(({ label }) => label.includes("영수증")));
    assert.equal(go(chat, "정보 다시 입력").screen.id, account ? "prepaidNewAccount" : "prepaidNewCard");
  }
});

test("46 confirms the selected order before displaying the masked refund account", () => {
  const chat = begin(46);
  go(chat, "선납 환불 확인");
  go(chat, "대상 주문 조회");
  assert.equal(go(chat, "직수 정수기 주문 선택").screen.id, "confirmVirtualRefund");
  go(chat, "다른 주문 선택");
  go(chat, "직수 정수기 주문 선택");
  const result = go(chat, "이 주문이 맞아요");
  assert.equal(value(result, "주문번호"), "DL-261125-001");
  assert.equal(value(result, "납부 방법"), "가상계좌 선납");
  assert.equal(value(result, "환불 사유"), "계약접수취소");
  assert.equal(value(result, "환불 계좌"), "KB국민은행 · ••••-••••-1234");
  const card = begin(46);
  go(card, "선납 환불 확인");
  go(card, "대상 주문 조회", { "휴대폰 번호": "010-0000-0004" });
  go(card, "공기청정기 주문 선택");
  const cancelled = go(card, "이 주문이 맞아요");
  assert.equal(value(cancelled, "주문번호"), "DL-261125-002");
  assert.equal(value(cancelled, "납부 방법"), "카드 선납");
  assert.equal(value(cancelled, "처리 상태"), "카드 결제 취소");
  assert.equal(value(cancelled, "환불 예정일"), undefined);
});

test("46 will not offer any order or refund account unless all three identity fields match", () => {
  for (const inputs of [{ 이름: "임가람" }, { "휴대폰 번호": "010-0000-4321" }, { 주소: "서울 영등포구 문래동 777" }]) {
    const chat = begin(46);
    go(chat, "선납 환불 확인");
    const unknown = go(chat, "대상 주문 조회", inputs);
    assert.equal(unknown.screen.id, "refundOrderNotFound");
    assert.equal(value(unknown, "환불 계좌"), undefined);
    assert.ok(unknown.actions.every(({ label }) => !/주문 선택/.test(label)));
  }
});

test("46 explains ordinary cancellation with no prepayment and omits a refund account", () => {
  const chat = begin(46);
  go(chat, "선납 환불 확인");
  go(chat, "대상 주문 조회", { 이름: "김매직", "휴대폰 번호": "010-0000-0013", 주소: "서울 영등포구 문래동" });
  go(chat, "직수 정수기 주문 선택");
  const result = go(chat, "이 주문이 맞아요");
  assert.equal(result.screen.id, "refundNotApplicable");
  assert.equal(value(result, "주문번호"), "DL-261125-013");
  assert.equal(value(result, "선납 환불"), "대상 없음");
  assert.equal(value(result, "환불 계좌"), undefined);
});

test("47 separates same-day re-payment and matches all virtual deposit fields before evidence review", () => {
  const card = begin(47);
  go(card, "제휴카드로 다시 결제");
  go(card, "계약 확인", { "계약 또는 제품명": "SK-261125-046" });
  assert.equal(approve(card).screen.id, "s4");
  const deposit = begin(47);
  go(deposit, "가상계좌 오입금");
  go(deposit, "계약 확인");
  approve(deposit);
  assert.equal(go(deposit, "입금 정보 확인", { "입금 금액": "30,000원" }).screen.id, "depositNotFound");
  go(deposit, "입금 정보 다시 확인");
  const verified = go(deposit, "입금 정보 확인");
  assert.equal(verified.screen.id, "s8");
  assert.equal(value(verified, "대상 계약"), "직수 정수기 · WPU-1000");
  assert.equal(value(verified, "확인된 입금 계좌"), "••••-••••-1234");
  assert.equal(value(verified, "입금 금액"), "29,900원");
});

test("47 keeps unknown contracts away from refunds or card re-payment details", () => {
  for (const action of ["환불 일정·계좌 확인", "제휴카드로 다시 결제"]) {
    const unknown = begin(47);
    go(unknown, action);
    go(unknown, "계약 확인", { "계약 또는 제품명": "조회되지 않는 계약" });
    const denied = approve(unknown);
    assert.equal(denied.screen.id, "s2");
    assert.equal(value(denied, "환불 금액"), undefined);
    assert.equal(value(denied, "현재 결제수단"), undefined);
  }
  const complete = begin(47);
  go(complete, "환불 일정·계좌 확인");
  go(complete, "계약 확인", { "계약 또는 제품명": "SK-261125-048" });
  const refund = approve(complete);
  assert.equal(value(refund, "대상 계약"), "SK-••••-5048");
  assert.equal(value(refund, "입금 완료일"), "2026년 11월 24일");
});

test("47 sends completed filter work to cancellation and only refunds a matched charge without completed work", () => {
  for (const [suffix, expected] of [["053", "switchCancellation"], ["054", "switchRefundReview"], ["067", "switchRefundVerified"]]) {
    const chat = begin(47);
    go(chat, "교체·전환·명의변경");
    go(chat, "계약 확인", { "계약 또는 제품명": `SK-261125-${suffix}` });
    approve(chat);
    const result = go(chat, "전환 멤버십");
    assert.equal(result.screen.id, expected);
    if (suffix === "053") {
      assert.equal(value(result, "처리 내역"), "부품 사용 확인");
      assert.equal(value(result, "요청 대상"), "해약 담당 상담사");
      const handoff = go(chat, "해약 상담 요청");
      assert.equal(handoff.screen.id, "$handoff");
      assert.equal(handoff.scenario.no, 47);
    }
    if (suffix !== "067") continue;
    assert.equal(value(result, "처리 내역"), "전체 필터 교체·부품 사용 기록 없음");
    const account = go(chat, "2026년 11월 필터 교체비 선택");
    assert.equal(value(account, "대상 계약"), "SK-••••-5067");
    assert.equal(value(account, "필터 교체비 납부"), "2026년 11월 · 29,900원");
    const review = go(chat, "환불 정보 확인");
    assert.equal(review.screen.id, "switchRefundAccountReview");
    assert.equal(value(review, "환불 사유"), "전환 멤버십");
    assert.equal(value(review, "필터 교체비 납부"), "2026년 11월 · 29,900원");
    assert.equal(value(review, "처리 상태"), "계약자 명의 확인 필요");
    assert.ok(review.actions.every(({ label }) => label !== "해약 상담으로 이동"));
    const handoff = go(chat, "환불과 해약 상담 요청");
    assert.equal(handoff.screen.id, "$handoff");
    assert.equal(value(handoff, "요청 대상"), "필터 교체비 환불 확인 후 해약 담당 상담사");
  }
  const retry = begin(47);
  go(retry, "제휴카드로 다시 결제");
  go(retry, "계약 확인");
  const payment = approve(retry);
  const consultation = go(retry, "제휴카드 재결제 상담");
  assert.equal(value(consultation, "현재 결제수단"), value(payment, "현재 결제수단"));
  assert.equal(value(consultation, "다시 결제할 금액"), "29,900원");
});

test("47 checks the cancellation and payment dates for replacement subscription refunds", () => {
  for (const [suffix, expected] of [["068", "replacementRefundVerified"], ["069", "replacementRefundReview"]]) {
    const chat = begin(47);
    go(chat, "교체·전환·명의변경");
    go(chat, "계약 확인", { "계약 또는 제품명": `SK-261125-${suffix}` });
    approve(chat);
    const outcome = go(chat, "교체 구독");
    assert.equal(outcome.screen.id, expected);
    if (suffix === "068") {
      assert.equal(value(outcome, "해약 신청일"), value(outcome, "결제일"));
      const refund = go(chat, "2026년 11월 출금 건 선택");
      assert.equal(value(refund, "확인된 출금액"), "29,900원");
    } else {
      assert.equal(value(outcome, "확인된 출금액"), undefined);
      assert.equal(outcome.fields.length, 0);
    }
  }
});

test("48 approved transaction delivery masks the recipient and applies the 10th inclusive deadline", () => {
  const chat = begin(48);
  go(chat, "영수증 받기");
  go(chat, "계약 확인");
  approve(chat);
  go(chat, "11월 25일 승인 내역");
  go(chat, "팩스");
  assert.equal(value(go(chat, "발송 요청"), "수신처"), "••-••••-1234");
  for (const [day, target] of [["10", "s8"], ["11", "receiptNextMonth"]]) {
    const retroactive = begin(48, `2026-12-${day}T09:00:00+09:00`);
    go(retroactive, "전월분 소급 발행");
    go(retroactive, "계약 확인");
    assert.equal(approve(retroactive).screen.id, target);
    const [label, expected] = day === "10"
      ? ["발행 가능 여부 확인 요청", "receiptPriorMonthReview"]
      : ["신청월 발행 조건 확인", "receiptCurrentMonthReview"];
    assert.equal(go(retroactive, label).screen.id, expected);
  }
});

test("48 distinguishes card and tax limitations and offers authorized payment change without changing the receipt status", () => {
  for (const [suffix, expected] of [["049", "taxReceiptConflict"], ["051", "s3"]]) {
    const chat = begin(48);
    go(chat, "전월분 소급 발행");
    go(chat, "계약 확인", { "계약 또는 제품명": `SK-261125-${suffix}` });
    assert.equal(approve(chat).screen.id, expected);
    assert.equal(go(chat, "다음 달 현금영수증 발행 조건 확인").screen.id, "receiptPaymentChange");
    const change = go(chat, "결제정보 변경");
    assert.equal(change.scenario.no, 3);
    assert.equal(change.screen.id, "cashReceiptPaymentChangeReview");
    assert.equal(value(change, "대상 계약"), `SK-••••-5${suffix}`);
    assert.equal(change.fields.length, 0);
  }
  const taxNumber = begin(48);
  go(taxNumber, "발행번호 안내");
  go(taxNumber, "계약 확인", { "계약 또는 제품명": "SK-261125-049" });
  assert.match(approve(taxNumber).messages.at(-1).text, /이번 달에 발행된 세금계산서를 취소/);
});

test("48 protects receipt-number and retroactive lookup and checks approval date and suffix", () => {
  for (const label of ["발행번호 안내", "전월분 소급 발행"]) {
    const unknown = begin(48, "2026-12-08T09:00:00+09:00");
    go(unknown, label);
    go(unknown, "계약 확인", { "계약 또는 제품명": "UNKNOWN-777" });
    assert.equal(approve(unknown).screen.id, "s2");
  }
  const verified = begin(48);
  go(verified, "영수증 받기");
  go(verified, "계약 확인");
  approve(verified);
  go(verified, "발행일·인증값으로 찾기");
  assert.equal(go(verified, "발행 내역 조회", { "발행번호 끝 4자리": "9999" }).screen.id, "receiptTransactionNotFound");
  go(verified, "조회 정보 다시 입력");
  const matched = go(verified, "발행 내역 조회");
  assert.equal(matched.screen.id, "receiptTransactionFound");
  assert.equal(value(matched, "거래 상태"), "승인");
  assert.deepEqual(Array.from(matched.actions, ({ label }) => label), ["알림톡", "이메일", "팩스", "다른 승인 내역 확인"]);
  const input = go(verified, "이메일");
  assert.equal(input.inputSubmitActionId, null);
  const sent = go(verified, "발송 요청", { "이메일 주소": "verified@example.com" });
  assert.equal(value(sent, "승인번호"), "••••1234");
  assert.equal(value(sent, "수신처"), "v••@example.com");
});

test("48 confirms the old and new setting and only keeps the applied verified contract change until reset", () => {
  const chat = begin(48);
  const lookup = (contract = "SK-261125-048") => {
    chat.start(48);
    go(chat, "새로 발행 신청");
    return go(chat, "계약 확인", { "계약 또는 제품명": contract });
  };
  assert.equal(lookup().screen.id, "receiptAuth");
  const original = approve(chat);
  assert.equal(value(original, "대상 계약"), "SK-••••-5048");
  assert.equal(value(original, "현재 발행 상태"), "미발행");
  const review = go(chat, "발행으로 변경");
  assert.equal(value(review, "현재 발행 상태"), "미발행");
  assert.equal(value(review, "변경 후 발행 상태"), "발행");
  assert.equal(value(review, "적용 시점"), "신청월부터");
  assert.equal(lookup().screen.id, "s7");
  go(chat, "발행으로 변경");
  assert.equal(value(go(chat, "발행 변경 요청"), "발행 상태"), "발행");
  assert.equal(lookup("SK-261125-000").screen.id, "s2");
  const reopened = lookup();
  assert.equal(reopened.screen.id, "receiptSettingActive");
  assert.equal(value(reopened, "현재 발행 상태"), "발행");
  assert.ok(reopened.actions.every(({ label }) => !/승인 내역|영수증 받기/.test(label)));
  chat.reset();
  lookup();
  assert.equal(value(approve(chat), "현재 발행 상태"), "미발행");
});

test("49 changes one consent item and retains the other in the same conversation", () => {
  const chat = begin(49);
  go(chat, "휴대폰으로 확인");
  go(chat, "동의하고 계속");
  const { verification } = go(chat, "인증번호 받기");
  const matched = go(chat, "확인", { 인증번호: verification.code });
  assert.equal(matched.screen.id, "s4");
  assert.equal(value(matched, "마케팅 활용"), "동의");
  assert.equal(value(matched, "영리성 정보 수신"), "동의");
  assert.ok(matched.actions.every(({ label }) => label !== "SK매직 항목 확인"));
  assert.equal(value(go(chat, "마케팅 활용"), "현재 동의 상태"), "동의");
  assert.equal(value(go(chat, "동의 철회"), "회사"), "SK매직");
  const settings = go(chat, "동의 상태 다시 보기");
  assert.equal(value(settings, "마케팅 활용"), "미동의");
  assert.equal(value(settings, "영리성 정보 수신"), "동의");
  const commercial = go(chat, "영리성 정보 수신");
  assert.equal(value(commercial, "변경할 항목"), "영리성 정보 수신");
  assert.equal(value(commercial, "현재 동의 상태"), "동의");
  chat.start(49);
  assert.equal(value(go(chat, "휴대폰으로 확인"), "마케팅 활용"), "미동의");
  assert.equal(value(go(chat, "마케팅 활용"), "현재 동의 상태"), "미동의");
  chat.reset();
  chat.start(49);
  go(chat, "휴대폰으로 확인");
  go(chat, "동의하고 계속");
  const second = go(chat, "인증번호 받기");
  assert.equal(value(go(chat, "확인", { 인증번호: second.verification.code }), "마케팅 활용"), "동의");
});

test("49 SMS verification does not authorize unrelated customer consent data", () => {
  for (const inputs of [{ 이름: "임가람" }, { "휴대폰 번호": "010-0000-5678" }]) {
    const chat = begin(49);
    go(chat, "휴대폰으로 확인");
    go(chat, "동의하고 계속");
    const { verification } = go(chat, "인증번호 받기", inputs);
    const unknown = go(chat, "확인", { 인증번호: verification.code });
    assert.equal(unknown.screen.id, "consentCustomerNotFound");
    assert.deepEqual(Array.from(unknown.actions, ({ label }) => label), ["다른 문의", "여기서 마치기"]);
  }
});

test("50 has an operator preview without customer verification or approval controls", () => {
  const state = begin(50).getState();
  assert.equal(state.screen.kind, "internal-only");
  assert.equal(state.inputDisabled, true);
  assert.equal(state.actions.length, 0);
  assert.equal(state.fields.length, 0);
});
