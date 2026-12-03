const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const sandbox = vm.createContext({ window: {} });
for (const name of ["scenarios", "audit-01-17", "audit-18-36", "audit-37-50", "engine"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", name + ".js"), "utf8"), sandbox);
}
const { SKIXChat, SKIX_SCENARIOS } = sandbox.window;

function begin(no) {
  const chat = new SKIXChat(SKIX_SCENARIOS);
  if (no) chat.start(no);
  return chat;
}

function choose(chat, label, incoming = {}) {
  const state = chat.getState();
  const action = state.actions.find((entry) => entry.label === label);
  assert.ok(action, "Missing " + label + " at " + state.scenario?.no + "/" + state.screen?.id);
  const fields = state.fields.filter((field) => !field.readonly);
  const values = Object.fromEntries(fields.map((field) => [field.label, incoming[field.label] ?? field.sample ?? ""]));
  return chat.choose(action.id, values);
}

function pass(chat) {
  choose(chat, "PASS 본인인증");
  return choose(chat, "본인인증 확인");
}

function sms(chat, inputs) {
  choose(chat, "휴대폰 확인");
  choose(chat, "동의하고 계속");
  const { verification } = choose(chat, "인증번호 받기", inputs);
  return choose(chat, "확인", { 인증번호: verification.code });
}

function items(state) {
  return Object.fromEntries(state.messages.at(-1).items.map(({ title, detail }) => [title, detail]));
}

test("DS31-C01 separates authenticated management changes from device replacement and rejects wrong addresses", () => {
  const chat = begin(31);
  choose(chat, "관리유형 변경");
  assert.equal(sms(chat).screen.id, "managementContract");
  const address = "서울 강남구 역삼동";
  assert.equal(choose(chat, "관리 대상 확인", { 주소: address }).screen.id, "managementContractNotFound");
  choose(chat, "계약과 주소 다시 확인");
  const verified = choose(chat, "관리 대상 확인");
  assert.equal(verified.screen.id, "managementChangeHandoff");
  assert.equal(items(verified)["확인한 제품"], "직수 정수기 · WPU-1000");
  assert.ok(verified.actions.some((a) => a.label === "관리유형 변경 상담"));
});

test("DS31-C03/C04 separates a confirmed near-expiry replacement and the 130-intent before any termination", () => {
  for (const [suffix, id] of [["131", "replacementNearExpiry"], ["231", "replacementPenaltyReview"]]) {
    const chat = begin(31);
    choose(chat, "기존 제품 교체");
    choose(chat, "교체 제품 확인");
    choose(chat, "보유 제품으로 확인");
    sms(chat);
    const verified = choose(chat, "보유 제품 확인", { "계약 또는 제품명": "SK-261125-" + suffix });
    assert.equal(verified.screen.id, id);
    if (suffix === "231") {
      const review = choose(chat, "해약 신청 상담");
      assert.equal(review.scenario.no, 31);
      assert.equal(review.screen.id, "replacementTermination");
      assert.equal(items(review)["해약 문의 계약"], "SK-••••-5231");
      assert.ok(review.actions.some((a) => a.label === "해약 접수 상담 요청"));
    }
  }
});

test("DS31 lets the registered product user inquire about their device without opening an owner-only case", () => {
  const chat = begin(31);
  choose(chat, "기존 제품 교체");
  choose(chat, "교체 제품 확인");
  choose(chat, "보유 제품으로 확인");
  assert.equal(sms(chat, { 이름: "박가람", "휴대폰 번호": "010-0000-1802" }).screen.id, "replacementContract");
  const unauthorized = choose(chat, "보유 제품 확인", { "계약 또는 제품명": "SK-261125-231" });
  assert.equal(unauthorized.screen.id, "replacementContractNotFound");
  choose(chat, "보유 제품 다시 확인");
  const registered = choose(chat, "보유 제품 확인", { "계약 또는 제품명": "WPU-1000" });
  assert.equal(registered.screen.id, "replacementKnownProduct");
  assert.equal(items(registered)["등록 제품"], "직수 정수기 · WPU-1000");
});

test("DS32-C01/C02 verifies the registered serial before showing cost or the correct visiting coordinator path", () => {
  for (const [serial, id] of [["2022", "s3"], ["2023", "s5"], ["2024", "membershipNearExpiry"]]) {
    const chat = begin(32);
    choose(chat, "보유 제품 확인");
    assert.equal(choose(chat, "제품 제조번호 확인", { "제품 제조번호": "SKIX-" + serial + "-0123" }).screen.id, "membershipIdentity");
    assert.equal(sms(chat).screen.id, "membershipAddress");
    const incorrect = choose(chat, "사용 주소 확인", { 주소: "서울 강남구 역삼동" });
    assert.equal(incorrect.screen.id, "membershipAddressNotFound");
    choose(chat, "주소 다시 입력");
    const result = choose(chat, "사용 주소 확인");
    assert.equal(result.screen.id, id);
    if (id === "s5") {
      assert.equal(items(result)["월 멤버십료"], "제품·계약에 따라 확인");
      assert.equal(items(result)["전체 필터 교체비"], "제품 모델에 따라 확인");
      assert.equal(choose(chat, "가입 없이 다른 방법 확인").screen.id, "membershipAlternatives");
    }
  }
  const unknown = begin(32);
  choose(unknown, "보유 제품 확인");
  const result = choose(unknown, "제품 제조번호 확인", { "제품 제조번호": "SKIX-2026-0000" });
  assert.equal(result.screen.id, "membershipNotFound");
  assert.doesNotMatch(result.messages.at(-1).text, /신청이 중단/);
});

test("DS33 opens only screening callback requests and retains the outbound-only DS50 decision", () => {
  const callback = "구독 심사 전화 못 받았어요. 다시 전화해 주세요.";
  assert.equal(SKIXChat.screeningCallback(callback), true);
  assert.equal(begin().submit(callback).scenario.no, 33);
  for (const question of ["구독 체결 심사를 진행해 주세요.", "심사로 렌탈 계약 승인해 주세요.", "계약 심사 결과 알려주세요."]) {
    assert.equal(SKIXChat.screeningCallback(question), false);
    const result = begin().submit(question);
    assert.equal(result.scenario, null);
    assert.equal(result.actions.length, 0);
  }
  const operator = begin(50).getState();
  assert.equal(operator.screen.kind, "internal-only");
  assert.equal(operator.actions.length, 0);
});

test("DS43-C02 checks opening or use when a selected digital benefit is actually a verified physical gift", () => {
  for (const used of [true, false]) {
    const chat = begin(43);
    choose(chat, "사은품 변경");
    choose(chat, "포인트·네이버페이");
    choose(chat, "계약 확인", { "계약 또는 제품명": "SK-261125-062" });
    const found = pass(chat);
    assert.equal(found.screen.id, "giftPhysicalOpenedCheck");
    assert.equal(items(found)["사은품"], "휴대용 선풍기");
    const condition = used ? "개봉 또는 사용했어요" : "아직 개봉하거나 사용하지 않았어요";
    assert.equal(choose(chat, condition).screen.id, used ? "s5" : "giftReview");
  }
});

test("DS45-C09 keeps quoted or further payment/cancellation decisions on the verified selected prepayment", () => {
  for (const [code, label, target] of [
    ["059", "이 선납 건 결제하기", "prepaidPendingPayment"],
    ["058", "선납 다시 신청 문의", "prepaidRestartReview"],
  ]) {
    const chat = begin(45);
    choose(chat, "선납 견적서·영수증");
    choose(chat, "선납 상태 확인", { "계약 또는 제품명": "SK-261125-" + code });
    pass(chat);
    const status = choose(chat, "선납 영수증");
    assert.equal(items(status)["대상 계약"], "SK-••••-50" + code.slice(-2));
    const review = choose(chat, label);
    assert.equal(review.screen.id, target);
    assert.equal(items(review)["대상 계약"], "SK-••••-50" + code.slice(-2));
    assert.doesNotMatch(review.messages.at(-1).text, /결제됐|원 결제/);
  }
});

test("DS46-C05 and DS47-C03/C05/C08 show registration cutoffs, CMS guidance and same-day transfer", () => {
  const order = begin(46);
  choose(order, "선납 환불 확인");
  choose(order, "대상 주문 조회");
  choose(order, "직수 정수기 주문 선택");
  assert.match(items(choose(order, "이 주문이 맞아요"))["등록 시각 기준"], /목요일 정오.*월요일 정오.*화요일/);

  for (const [suffix, check] of [
    ["046", (state) => assert.ok(state.actions.some((a) => a.label === "상담사 연결"))],
    ["056", (state) => assert.match(state.messages.at(-1).text, /5일 이내/)],
  ]) {
    const chat = begin(47);
    choose(chat, "제휴카드로 다시 결제");
    choose(chat, "계약 확인", { "계약 또는 제품명": "SK-261125-" + suffix });
    check(pass(chat));
  }
  const pending = begin(47);
  choose(pending, "환불 일정·계좌 확인");
  choose(pending, "계약 확인");
  const schedule = items(pass(pending));
  assert.match(schedule["승인 요일 기준"], /금·토·일·월 승인 시 화요일/);
  assert.match(schedule["등록 시각 기준"], /목요일 정오/);
});

test("DS48-C03/C09 offers one-time delivery and retains the eligible contract with a masked separate receipt number", () => {
  const guide = begin(48);
  const information = choose(guide, "정기 발송 문의");
  assert.match(information.messages.at(-1).text, /정기 발송하지 않아요/);
  assert.equal(choose(guide, "영수증 받기").screen.id, "receiptLookup");

  for (const method of ["실시간 계좌이체", "가상계좌", "카드"]) {
    const payment = begin(48);
    choose(payment, "발행번호 안내");
    choose(payment, "계약 확인", { "계약 또는 제품명": "SK-261125-065" });
    assert.equal(items(pass(payment))["대상 계약"], "SK-••••-5065");
    choose(payment, "이 계약의 일회성 납부 확인");
    const entry = choose(payment, method);
    if (method === "카드") {
      assert.equal(entry.screen.id, "receiptOneTimeCard");
      assert.equal(entry.fields.length, 0);
      continue;
    }
    assert.ok(entry.inputSubmitActionId);
    const invalid = choose(payment, "발행번호 확인", { "발행용 휴대폰 번호": "1234" });
    assert.ok(invalid.fields[0].error);
    const review = choose(payment, "발행번호 확인", { "발행용 휴대폰 번호": "010-0000-5678" });
    assert.equal(review.scenario.no, 48);
    assert.equal(items(review)["대상 계약"], "SK-••••-5065");
    assert.equal(items(review)["납부 방법"], method);
    assert.equal(items(review)["현금영수증 발행번호"], "010-••••-5678");
    assert.doesNotMatch(JSON.stringify(review.messages), /010-0000-5678|결제 완료/);
    assert.ok(review.actions.some((a) => a.label === "이 계약의 납부 상담 요청"));
  }
});
