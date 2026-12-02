const assert = require("node:assert/strict");
const test = require("node:test");
const SKMagicDrawioChat = require("../src/drawio-chat-engine.js");
const data = require("../src/drawio-scenarios.json");

const start = (no) => {
  const chat = new SKMagicDrawioChat(data);
  chat.start(no);
  return chat;
};

function choose(chat, label) {
  const stage = chat.snapshot().stage;
  const action = stage.actions?.find((item) => typeof label === "string" ? item.label === label : label.test(item.label));
  assert.ok(action, stage.title + " " + String(label) + ": " + JSON.stringify(stage.actions));
  return chat.select(action.id);
}

function submit(chat, value = "테스트 값") {
  const stage = chat.snapshot().stage;
  assert.equal(stage.kind, "input");
  return chat.submit(Object.fromEntries(stage.fields.map(({ id }) => [id, value])));
}

function ownerConfirmed(chat, ownerLabel = "계약자 본인") {
  choose(chat, "개인 / 개인사업자");
  choose(chat, ownerLabel);
  submit(chat, "temporary synthetic private value");
  return choose(chat, "정보 일치");
}

test("all 33 official Draw.io scenarios have a usable entry", () => {
  assert.match(data.sourceHash, /^[0-9a-f]{64}$/u);
  assert.deepEqual(data.scenarios.map(({ no }) => no), [
    18, 28, 30, 34, 35, 36, 39, 41, 42, 44, 49,
    19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 37, 38, 40, 43, 45, 46, 47, 48,
    31, 32, 33, 50
  ]);
  for (const scenario of data.scenarios) {
    const state = start(scenario.no).snapshot();
    assert.equal(state.scenario.no, scenario.no);
    assert.ok(["choices", "condition", "input", "review"].includes(state.stage.kind), JSON.stringify(state.stage));
    assert.ok(!state.transcript.some(({ title = "" }) => /^(봇 인입|사용자 문의)/u.test(title)), scenario.no);
  }
});

test("DS-28 keeps all eight customer buttons and opens exactly their recorded steps", () => {
  const expected = [
    ["계약자 휴대번호 변경", "계약자 휴대번호 변경 확인"],
    ["계약자 개명", "계약자 개명 증빙 수령"],
    ["대표자만 변경", "대표자만 변경 시 법인 여부"],
    ["계약자 / 사용자 주소변경", "계약자·사용자 주소변경"],
    ["사용자 정보 변경", "사용자 정보 변경"],
    ["계약자 전화번호 변경", "계약자 전화번호 변경"],
    ["세금계산서 수신 이메일 변경", "세금계산서 수신 이메일 변경"],
    ["상호변경", "상호변경"]
  ];

  for (const [label, target] of expected) {
    const chat = start(28);
    assert.equal(chat.snapshot().stage.kind, "condition");
    ownerConfirmed(chat);
    choose(chat, "계약 명의변경 아님");
    const menu = choose(chat, "납부정보 변경 아님");
    assert.equal(menu.stage.kind, "choices");
    assert.deepEqual(menu.stage.actions.map((action) => action.label), expected.map(([button]) => button));
    const next = choose(chat, label);
    assert.equal(next.stage.title, target);
    assert.ok(!JSON.stringify(next).includes("temporary synthetic private value"));
  }
});

test("DS-18 distinguishes normal inquiry, cross-workflow navigation, and source review", () => {
  const direct = start(18);
  const external = choose(direct, "제품 설치 전: 배송 문의");
  assert.equal(external.stage.kind, "external");
  assert.equal(external.stage.target, 16);

  const chat = start(18);
  const installed = choose(chat, "제품 설치 후");
  assert.deepEqual(installed.stage.actions.map(({ label }) => label), [
    "계약기간·위약금 문의", "AS상담접수", "고객정보·결제정보 확인 / 변경"
  ]);
  const review = choose(chat, "고객정보·결제정보 확인 / 변경");
  assert.equal(review.stage.kind, "review");
  assert.match(review.stage.text, /별도 진입선이 없음/u);
  choose(chat, "검토 경로 보기");
  const { actions, kind } = chat.snapshot().stage;
  assert.equal(kind, "condition");
  assert.ok(actions.some(({ label }) => /개인/u.test(label)));
  choose(chat, "개인 / 개인사업자");
  choose(chat, "직계가족 또는 본인");
  choose(chat, /계약자 O/u);
  submit(chat);
  assert.equal(choose(chat, /105~107 고객정보변경/u).scenario.no, 28);

  const wrong = start(18);
  const fields = choose(wrong, "오컨택 / 오전달").stage.fields;
  assert.deepEqual(fields.map(({ label }) => label), ["수신 연락번호", "수신 내용"]);
  const empty = wrong.submit({});
  assert.equal(empty.stage.kind, "input");
  assert.match(empty.stage.text, /입력/u);
  submit(wrong, "샘플 비공개 정보");
  assert.ok(!JSON.stringify(wrong.snapshot()).includes("샘플 비공개 정보"));
});

test("DS-19 only asks for the recipient field associated with the exact FAX option", () => {
  const chat = start(19);
  ownerConfirmed(chat);
  const menu = chat.snapshot().stage;
  assert.deepEqual(menu.actions.map(({ label }) => label), [
    "청구/청구상세", "완납", "구독계획표", "수납", "미납", "부채증명서", "고객계약정보확인서", "계약서", "가상계좌확인서"
  ]);
  const range = choose(chat, "완납");
  assert.deepEqual(range.stage.fields.map(({ label, type }) => [label, type]),
    [["조회 시작일", "date"], ["조회 종료일", "date"]]);
  submit(chat);
  while (chat.snapshot().stage.title !== "발송 방법 선택") {
    const { stage } = chat.snapshot();
    assert.ok(stage.actions?.length);
    chat.select(stage.actions[0].id);
  }
  const destination = choose(chat, "FAX");
  assert.deepEqual(destination.stage.fields.map(({ label }) => label), ["팩스 번호"]);
  const payment = submit(chat).stage;
  assert.equal(payment.kind, "condition");
  assert.equal(payment.title, "결제 필요 여부");
  assert.equal(choose(chat, "결제 필요 없음").stage.kind, "end");
  assert.ok(!chat.snapshot().transcript.some(({ title = "" }) => title === "발송"));
});

test("DS-37 keeps dual-channel delivery and a dated recurring path distinct", () => {
  const chat = start(37);
  submit(chat);
  submit(chat);
  choose(chat, "개인·개인사업자");
  choose(chat, "계약자");
  submit(chat);
  choose(chat, "Y · 계약 정보 일치");
  assert.deepEqual(chat.snapshot().stage.actions.map(({ label }) => label), ["일회성", "정기성"]);
  const date = choose(chat, "정기성");
  assert.equal(date.stage.kind, "input");
  submit(chat, "15일");
  assert.deepEqual(chat.snapshot().stage.actions.map(({ label }) => label), ["이메일", "FAX", "이메일+팩스"]);
  const target = choose(chat, "이메일+팩스");
  assert.deepEqual(target.stage.fields.map(({ label }) => label), ["이메일 주소", "FAX 번호"]);
});

test("DS-32 represents the documented common 상담사 연결 path separately", () => {
  const chat = start(32);
  submit(chat);
  choose(chat, "N · 계약확정상태 아님");
  choose(chat, "Y · 만료 4개월 경과");
  choose(chat, "N · 제조년월 기준 6년 미경과");
  choose(chat, "N · 가입 미신청");
  choose(chat, /유상 필터교체/u);
  assert.equal(chat.snapshot().stage.kind, "handoff");
  assert.equal(choose(chat, "상담사 연결").stage.kind, "condition");
  assert.equal(choose(chat, "운영시간 외").stage.kind, "handoff");
  assert.equal(choose(chat, "서비스 접수").stage.target, 12);
});

test("DS-44 identifies an undocumented source connection instead of granting completion", () => {
  const chat = start(44);
  choose(chat, /싱크장 타공 가능 여부 항목/u);
  const { stage } = chat.snapshot();
  assert.equal(stage.kind, "source-gap");
  assert.match(stage.text, /미표기/u);
});

test("DS-50 remains outbound review without chatbot turns or customer inputs", () => {
  const chat = start(50);
  assert.equal(chat.snapshot().stage.kind, "review");
  const review = choose(chat, "아웃바운드 경로 검토");
  assert.equal(review.stage.kind, "condition");
  assert.equal(review.stage.title, "진계약컨택 대상 선정");
  choose(chat, /배정 대상 조회/u);
  choose(chat, /수량·해약/u);
  choose(chat, "RM 진행 조건 충족");
  choose(chat, "부재 또는 통화 불가");
  const end = choose(chat, /상담상태 등록/u);
  assert.equal(end.stage.kind, "end");
  assert.deepEqual(end.transcript, []);
});
