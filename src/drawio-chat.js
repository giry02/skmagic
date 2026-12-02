(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const data = JSON.parse(byId("drawio-source").textContent);
  const scenarios = new Map(data.scenarios.map((scenario) => [scenario.no, scenario]));
  const phases = ["2차", "3차", "4차"];
  const mobile = matchMedia("(max-width: 840px)");
  const reviewed = new Set(data.scenarios.filter(({ phase }) => phase === "4차").map(({ no }) => no));
  const sensitive = /(?:성함|이름|주소|연락처|전화|휴대|생년월일|카드|계좌|인증번호|사업자등록번호|계약번호|고객명|사업자번호|이메일)/u;
  const formatNo = (number) => "DS-" + String(number).padStart(2, "0");
  const plainSearch = (value) => String(value).toLowerCase().replace(/[\s_/.·-]/gu, "");
  const catalog = byId("catalog");
  const scenarioList = byId("scenario-list");
  const phaseList = byId("phases");
  const search = byId("search");
  const log = byId("chat-log");
  const controls = byId("chat-controls");
  const scroll = byId("chat-scroll");
  const condition = byId("condition");
  const inspector = byId("inspector");
  const welcome = byId("welcome");
  const caseList = byId("case-list");
  const firstPhasePage = location.protocol === "file:"
    ? "https://giry02.github.io/skmagic/phase-1.html" : "./phase-1.html";
  let engine = new window.SKMagicDrawioChat(data);
  let phase = phases[0];
  let menuOpen = mobile.matches;
  let activeNo = null;
  let lastCaseNo = null;
  let renderedTranscript = [];
  let lastFocusKey = null;

  function node(tag, className = "", text = "") {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text) result.textContent = text;
    return result;
  }

  function button(label, css, action) {
    const result = node("button", css, label);
    result.type = "button";
    result.addEventListener("click", action);
    return result;
  }

  function renderCatalog() {
    phaseList.replaceChildren();
    for (const value of phases) {
      const control = button(value, "phase-button", () => {
        phase = value;
        search.value = "";
        renderCatalog();
        phaseList.querySelector('[aria-pressed="true"]')?.focus();
      });
      control.setAttribute("aria-pressed", String(value === phase));
      phaseList.append(control);
    }

    const query = plainSearch(search.value);
    const available = data.scenarios.filter((scenario) => query
      ? plainSearch(scenario.title).includes(query)
        || plainSearch(formatNo(scenario.no)).includes(query)
        || String(scenario.no) === query
      : scenario.phase === phase);
    scenarioList.replaceChildren();
    if (!available.length) {
      scenarioList.append(node("p", "scenario-empty", "검색 결과가 없습니다."));
      return;
    }
    for (const scenario of available) {
      const text = scenario.no === 50 ? scenario.title + " · 운영 검토" : scenario.title;
      const control = button("", "scenario", () => start(scenario.no));
      control.append(node("small", "", formatNo(scenario.no)), node("span", "", text));
      control.dataset.scenario = String(scenario.no);
      control.setAttribute("aria-current", String(scenario.no === activeNo));
      scenarioList.append(control);
    }
  }

  function renderMenu() {
    catalog.classList.toggle("is-open", menuOpen);
    byId("backdrop").hidden = !mobile.matches || !menuOpen;
    const toggle = byId("menu-toggle");
    toggle.setAttribute("aria-expanded", String(mobile.matches && menuOpen));
    toggle.setAttribute("aria-label", menuOpen ? "상담 메뉴 닫기" : "상담 메뉴 열기");
  }

  function setMenu(open, moveFocus = false) {
    menuOpen = open;
    renderMenu();
    if (moveFocus) (open ? search : byId("menu-toggle")).focus();
  }

  function start(no) {
    const scenario = scenarios.get(Number(no));
    if (!scenario) return;
    phase = scenario.phase;
    search.value = "";
    engine.start(scenario.no);
    if (mobile.matches) setMenu(false);
    render(true);
  }

  function runAction(action) {
    engine.select(action.id);
    render(true);
  }

  function actionList(actions = []) {
    const list = node("div", "actions");
    for (const action of actions) {
      const control = button(action.label, "action", () => runAction(action));
      control.dataset.action = action.id;
      list.append(control);
    }
    return list;
  }

  function rows(items) {
    const list = node("dl", "card-data");
    for (const item of items) {
      const [label, detail] = Array.isArray(item) ? item : [String(item), ""];
      const row = node("div", detail ? "" : "label-only");
      row.append(node("dt", "", label));
      if (detail) row.append(node("dd", "", detail));
      list.append(row);
    }
    return list;
  }

  function avatar() {
    const image = welcome.querySelector(".avatar").cloneNode(true);
    return image;
  }

  function message(entry) {
    const item = node("article", "message " + (entry.type === "user" ? "user" : "bot"));
    item.setAttribute("aria-label", entry.type === "user" ? "고객" : "챗봇");
    const bubble = node("div", "bubble");
    if (entry.title) bubble.append(node("h3", "", entry.title));
    if (entry.text) bubble.append(node("p", "", entry.text));
    if (entry.items?.length) bubble.append(rows(entry.items));
    if (entry.type !== "user") item.append(avatar());
    item.append(bubble);
    return item;
  }

  function renderLog(transcript) {
    const next = transcript.map((entry) => JSON.stringify(entry));
    let shared = 0;
    while (shared < next.length && renderedTranscript[shared] === next[shared]) shared++;
    while (log.childElementCount > shared) log.lastElementChild.remove();
    for (let index = shared; index < transcript.length; index++) log.append(message(transcript[index]));
    renderedTranscript = next;
  }

  function inputForm(stage) {
    const form = node("form", "entry-form");
    if (stage.title) form.append(node("h3", "", stage.title));
    const fields = node("div", "fields");
    const inputs = [];
    for (const field of stage.fields ?? []) {
      const label = node("label", "field");
      label.append(node("span", "", field.label));
      const input = node("input");
      input.type = field.type === "date" ? "date" : field.type === "password" || sensitive.test(field.label) ? "password" : "text";
      input.autocomplete = "off";
      input.maxLength = 180;
      input.placeholder = field.placeholder || "";
      input.required = field.required !== false && !field.optional;
      input.name = field.id;
      label.append(input);
      fields.append(label);
      inputs.push(input);
    }
    form.append(fields);
    if (stage.text) form.append(node("p", "", stage.text));
    const submit = node("button", "primary", stage.submitLabel || "보내기");
    submit.type = "submit";
    form.append(submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(inputs.map((input) => [input.name, input.value]));
      engine.submit(values);
      render(true);
    });
    if (stage.actions?.length) form.append(actionList(stage.actions));
    return form;
  }

  function caseEntry(test) {
    const item = node("details");
    item.append(node("summary", "", test.id + " " + test.title));
    for (const [label, detail] of [["재현 조건", test.condition], ["확인 결과", test.outcome]]) {
      if (!detail) continue;
      const content = node("p");
      content.append(node("strong", "", label), document.createTextNode(detail));
      item.append(content);
    }
    return item;
  }

  function renderInspector(scenario, stage) {
    inspector.hidden = !scenario;
    if (!scenario) {
      condition.replaceChildren();
      return;
    }
    const operator = scenario.no === 50;
    byId("inspector-title").textContent = operator ? "운영 검토" : "재현 조건";
    byId("run-reference").textContent = formatNo(scenario.no) + " · " + scenario.phase
      + (reviewed.has(scenario.no) ? " 별도 검토" : "");
    if (lastCaseNo !== scenario.no) {
      caseList.replaceChildren(...(scenario.cases ?? []).map(caseEntry));
      byId("case-count").textContent = String(scenario.cases?.length ?? 0);
      byId("case-details").open = false;
      lastCaseNo = scenario.no;
    }
    condition.replaceChildren();
    if (stage && (operator || ["condition", "review"].includes(stage.kind))) {
      if (stage.title) condition.append(node("h3", "", stage.title));
      if (stage.text) condition.append(node("p", "", stage.text));
      if (stage.actions?.length) condition.append(actionList(stage.actions));
    }
  }

  function renderControls(stage, scenario, transcript) {
    controls.replaceChildren();
    if (!stage || scenario?.no === 50 || ["condition", "review"].includes(stage.kind)) return;
    if (stage.kind === "input") {
      controls.append(inputForm(stage));
      return;
    }
    if (stage.title && transcript.at(-1)?.title !== stage.title) {
      controls.append(node("h3", "stage-title", stage.title));
    }
    if (stage.text) controls.append(node("p", "stage-note", stage.text));
    if (stage.kind === "external" && Number.isInteger(stage.target) && stage.target >= 1 && stage.target <= 17) {
      const href = node("a", "external-action", "1차 " + formatNo(stage.target) + " 업무 열기");
      href.href = firstPhasePage + "?scenario=" + stage.target;
      controls.append(href);
    }
    if (stage.actions?.length) controls.append(actionList(stage.actions));
  }

  function render(moveFocus = false) {
    const { scenario, transcript, stage } = engine.snapshot();
    const nextNo = scenario?.no ?? null;
    if (nextNo !== activeNo) {
      if (nextNo === null && mobile.matches) setMenu(true);
      activeNo = nextNo;
      if (scenario) phase = scenario.phase;
      renderCatalog();
    }
    welcome.hidden = transcript.length > 0 || !!scenario && scenario.no !== 50;
    if (scenario?.no === 50 && !transcript.length) {
      byId("welcome-title").textContent = "구독 체결 심사 운영 검토";
      welcome.querySelector("p").textContent = "운영 검토 영역에서 발신과 심사 경로를 확인할 수 있습니다.";
    } else {
      byId("welcome-title").textContent = "무엇을 도와드릴까요?";
      welcome.querySelector("p").textContent = "상담 메뉴에서 체험할 업무를 선택해 주세요.";
    }
    renderLog(transcript);
    renderControls(stage, scenario, transcript);
    renderInspector(scenario, stage);
    const focused = scenario?.no === 50 || ["condition", "review"].includes(stage?.kind) ? condition.querySelector("button")
      : controls.querySelector("input,button,a");
    const focusKey = (activeNo ?? "") + "|" + (stage?.kind ?? "") + "|" + (stage?.title ?? "");
    if (moveFocus && focusKey !== lastFocusKey) {
      (focused || (welcome.hidden ? null : byId("welcome-title")))?.focus({ preventScroll: true });
    }
    lastFocusKey = focusKey;
    scroll.scrollTop = scroll.scrollHeight;
  }

  byId("menu-toggle").addEventListener("click", () => setMenu(!menuOpen, true));
  byId("backdrop").addEventListener("click", () => setMenu(false, true));
  search.addEventListener("input", renderCatalog);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuOpen && mobile.matches) setMenu(false, true);
  });
  mobile.addEventListener("change", () => setMenu(mobile.matches && !activeNo));
  byId("reset").addEventListener("click", () => {
    engine = new window.SKMagicDrawioChat(data);
    phase = phases[0];
    activeNo = null;
    lastCaseNo = null;
    search.value = "";
    setMenu(mobile.matches);
    renderCatalog();
    render(true);
  });
  renderMenu();
  renderCatalog();
  const initial = Number(new URLSearchParams(location.search).get("scenario"));
  if (scenarios.has(initial)) start(initial);
  else render();
})();
