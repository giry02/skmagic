const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const build = path.join(__dirname, "..", "build.cjs");

function loadEdition(t, phase) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "skmagic-edition-"));
  const output = path.join(directory, "edition.html");
  t.after(() => {
    if (fs.existsSync(output)) fs.unlinkSync(output);
    fs.rmdirSync(directory);
  });
  execFileSync(process.execPath, [build, "--phase", String(phase), output]);

  const html = fs.readFileSync(output, "utf8");
  const appTag = html.match(/<[^>]+\bid="app"[^>]*>/)[0];
  const attributes = new Map([...appTag.matchAll(/\s(data-[\w-]+)(?:="([^"]*)")?/g)]
    .map(([, name, value = ""]) => [name, value]));
  assert.equal(attributes.get("data-edition-phase"), String(phase));

  const app = {
    dataset: { editionPhase: attributes.get("data-edition-phase") },
    getAttribute: (name) => attributes.get(name) ?? null,
    hasAttribute: (name) => attributes.has(name),
  };
  const runtime = vm.createContext({
    window: {},
    document: { getElementById: (id) => id === "app" ? app : null },
    location: { protocol: "file:", hostname: "", search: "" },
    matchMedia: () => ({ matches: false }),
  });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => script);
  const bootstrap = scripts.pop();
  for (const script of scripts) vm.runInContext(script, runtime);

  // Capture the inputs selected by the real browser bootstrap before it starts rendering.
  const { SKIXChat } = runtime.window;
  const rendered = new Error("Engine initialized");
  let engineArgs;
  runtime.window.SKIXChat = function (...args) {
    engineArgs = args;
    throw rendered;
  };
  assert.throws(() => vm.runInContext(bootstrap, runtime), (error) => error === rendered);
  return {
    create: () => new SKIXChat(...engineArgs),
    publicNumbers: Array.from(engineArgs[1].publicScenarios, ({ no }) => no),
  };
}

const phases = [
  { phase: 1, numbers: Array.from({ length: 17 }, (_, index) => index + 1),
    follow(chat) {
      chat.start(11);
      assert.equal(chat.choose("서비스 대행업체 확인").scenario.no, 41);
    } },
  { phase: 2, numbers: [18, 28, 30, 34, 35, 36, 39, 41, 42, 44, 49],
    follow(chat) {
      chat.start(18);
      assert.equal(chat.choose("제품 설치 전").scenario.no, 16);
    } },
  { phase: 3, numbers: [19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 37, 38, 40, 43, 45, 46, 47, 48],
    follow(chat) {
      chat.start(29);
      chat.choose("제 필터 배송");
      chat.choose("휴대폰 확인");
      chat.choose("동의하고 계속");
      const { verification } = chat.choose("인증번호 받기", { 이름: "김매직", "휴대폰 번호": "010-0000-1234" });
      chat.choose("확인", { 인증번호: verification.code });
      chat.choose("배송 조회", { "계약 또는 제품명": "직수 정수기", 주소: "서울 영등포구 문래동" });
      chat.choose("다음 배송 주소만 변경");
      assert.equal(chat.choose("계약자 주소도 변경").scenario.no, 28);
    } },
  { phase: 4, numbers: [31, 32, 33, 50],
    follow(chat) {
      chat.start(31);
      assert.equal(chat.choose("제휴카드 혜택").scenario.no, 6);
      chat.reset();

      const review = chat.start(50);
      assert.equal(review.screen.kind, "internal-only");
      assert.equal(review.inputDisabled, true);
      assert.equal(review.actions.length, 0);
      assert.equal(review.fields.length, 0);
      chat.reset();
      assert.equal(chat.submit("구독 체결 심사를 진행해 주세요.").scenario, null);
    } },
];

for (const { phase, numbers, follow } of phases) {
  test("phase " + phase + " scopes entry and search while preserving its linked workflows", (t) => {
    const { create, publicNumbers } = loadEdition(t, phase);
    assert.deepEqual(publicNumbers, numbers);

    const chat = create();
    for (let no = 1; no <= 50; no++) {
      chat.reset();
      const state = chat.start(no);
      assert.equal(state.scenario?.no ?? null, numbers.includes(no) ? no : null);
    }
    for (const query of ["배송", "납부", "현금영수증", "구독 체결 심사"]) {
      assert.ok(chat.find(query).every(({ no }) => numbers.includes(no)));
    }

    follow(create());
  });
}
