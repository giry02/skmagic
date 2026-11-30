const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createChat(day) {
  class SeoulFixtureClock extends Date {
    constructor(...args) { super(...(args.length ? args : [`2026-11-${day}T02:00:00.000Z`])); }
  }
  const sandbox = vm.createContext({ window: {}, Date: SeoulFixtureClock });
  const source = path.join(__dirname, '..', 'src');
  for (const file of ['scenarios', 'audit-01-17', 'audit-18-36', 'audit-37-50', 'engine']) {
    vm.runInContext(fs.readFileSync(path.join(source, file + '.js'), 'utf8'), sandbox);
  }
  return new sandbox.window.SKIXChat(sandbox.window.SKIX_SCENARIOS);
}

function choose(chat, label) {
  const state = chat.getState();
  const action = state.actions.find((candidate) => candidate.label === label);
  assert.ok(action, `${state.scenario.no}:${state.screen.id} has no ${label}`);
  return chat.choose(action.id);
}

function open(chat, no) {
  chat.start(no);
  choose(chat, 'PASS 본인인증');
  return choose(chat, '본인인증 확인');
}

function details(state) {
  return Object.fromEntries(state.messages.at(-1).items.map(({ title, detail }) => [title, detail]));
}

test('current month list shows statuses and an unsettled contract branches by payment date', () => {
  for (const [day, expected, guidance] of [
    [24, 'paymentBefore', /결제일 전/], [25, 'electricPaymentToday', /아직 시스템에 반영되지/], [26, 'S05', /결제일이 지났지만/]
  ]) {
    const chat = createChat(day);
    open(chat, 1);
    const list = choose(chat, '당월 납부 결과 조회');
    assert.equal(list.screen.id, 'monthlyPaymentList');
    assert.match(details(list)['직수 정수기'], /납부 완료/);
    assert.match(details(list).전기레인지, /납부 미완료/);
    const current = choose(chat, '전기레인지 선택');
    assert.equal(current.screen.id, expected);
    assert.match(current.messages.at(-1).text, guidance);
    assert.deepEqual(details(current), {
      '납부 대상': '전기레인지 · ERA-1000', '당월 납부 상태': '납부 미완료', '이체·결제 예정일': '매월 25일'
    });
    assert.equal(choose(chat, '다른 계약 확인').screen.id, 'monthlyPaymentList');
    assert.equal(choose(chat, '직수 정수기 선택').screen.id, 'S04');
  }
});

test('same-day unsettled membership and older arrears remain distinct reachable paths', () => {
  const chat = createChat(30);
  assert.equal(chat.submit('당월 납부 결과 확인').scenario.no, 1);
  choose(chat, 'PASS 본인인증');
  assert.equal(choose(chat, '본인인증 확인').screen.id, 'monthlyPaymentList');
  const pending = choose(chat, '정수기 멤버십 선택');
  assert.equal(pending.screen.id, 'S06');
  assert.equal(details(pending)['납부 대상'], '정수기 멤버십 · WPU-2000');
  assert.match(pending.messages.at(-1).text, /아직 반영되지/);
  choose(chat, '다른 계약 확인');
  const overdue = choose(chat, '공기청정기 선택');
  assert.equal(overdue.scenario.no, 5);
  assert.equal(overdue.screen.id, 'airArrears');
  assert.match(details(overdue)['청구·납부'], /59,700원/);
});

test('membership fee details and a selected term inquiry preserve available follow-up work', () => {
  const chat = createChat(30);
  open(chat, 2);
  const membership = choose(chat, '정수기 멤버십 선택');
  assert.match(details(membership).계약기간, /계약종료일/);
  assert.equal(details(membership)['당월 요금 납부 여부'], '납부 미완료');
  for (const label of ['결제정보 변경', '위약금 조회']) {
    assert.ok(membership.actions.some((candidate) => candidate.label === label));
  }
  assert.ok(membership.actions.every(({ label }) => label !== '미납금 납부'));

  const term = createChat(30);
  open(term, 7);
  const selected = choose(term, '공기청정기 선택');
  assert.equal(selected.screen.id, 'airContractPeriod');
  assert.match(details(selected).공기청정기, /ACL-1000/);
  assert.equal(choose(term, '위약금 조회').screen.id, 'crossPackageEstimate');
});
