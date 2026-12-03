(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const app = byId("app");
  const phaseOne = app.hasAttribute("data-phase-one");
  const editionPhase = Number(app.dataset.editionPhase) || (phaseOne ? 1 : 0);
  const chatScroll = byId("chat-scroll");
  const log = byId("chat-log");
  const controls = byId("chat-controls");
  const scheduleSheet = byId("schedule-sheet");
  const scheduleSheetTitle = byId("schedule-sheet-title");
  const scheduleSheetContent = byId("schedule-sheet-content");
  const scheduleSheetFooter = byId("schedule-sheet-footer");
  const status = byId("chat-status");
  const assistantStatus = byId("assistant-status");
  const chatTime = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", hour12: true });
  const messageTimes = new WeakMap();
  const form = byId("message-form");
  const input = byId("message-input");
  const secureInput = byId("secure-input");
  const secureInputHint = byId("secure-input-hint");
  const inputLabel = byId("compose-input-label");
  const sendButton = byId("send-chat");
  const partnerCards = new Map((window.SKIX_PARTNER_CARDS ?? []).map((card) => [card.id, card]));
  const partnerBenefitsUrl = "https://www.skmagic.com/event/skmagic-card-benefits";
  const cardDetails = new Set([...partnerCards.values()].map((card) => card.href));
  cardDetails.add(partnerBenefitsUrl);
  cardDetails.add("https://www.skmagic.com/event/cardbenefit");
  const staticPage = location.protocol === "file:" || location.hostname.endsWith(".github.io");
  const timeoutMs = 100_000;
  const catalog = byId("catalog");
  const catalogList = byId("catalog-list");
  const catalogPhaseButtons = byId("catalog-phases");
  const catalogSearch = byId("catalog-search");
  const catalogToggle = byId("catalog-toggle");
  const catalogClose = byId("catalog-close");
  const catalogAll = byId("catalog-all");
  const catalogBackdrop = byId("catalog-backdrop");
  const chatPanel = byId("chat-panel");
  const mobileCatalog = matchMedia("(max-width: 840px)");
  const catalogPhases = [
    { id: 1, label: "1차", phase: "1차" },
    { id: 2, label: "2차", phase: "2차" },
    { id: 3, label: "3차", phase: "3차" },
    { id: 4, label: "4차", phase: "별도 검토", note: "별도 검토" },
  ].filter(({ id }) => !editionPhase || id === editionPhase);
  const publicScenarios = window.SKIX_SCENARIOS.filter(({ phase }) => !editionPhase || phase === catalogPhases[0].phase);
  const engine = new window.SKIXChat(window.SKIX_SCENARIOS, { publicScenarios });
  const scenarios = new Map(publicScenarios.map((scenario) => [scenario.no, scenario]));
  const recordPickers = new Map([
    [["1:S02", "1:monthlyPaymentList", "2:S02", "3:changeContract", "4:chargeContract", "5:arrearsContract", "7:S02", "7:S04", "10:S03"], ["contract", "계약 선택"]],
    [["13:S02", "14:S01", "15:S02", "34:visitList"], ["appointment", "방문 접수 선택"]],
    [["16:S02", "17:S02", "38:orderSelect", "46:virtualRefundOrder", "46:cardRefundOrder"], ["order", "배송·설치 주문 선택"]],
  ].flatMap(([keys, picker]) => keys.map((key) => [key, picker])));
  const documentPickers = new Set([
    "19:s1", "19:billDocuments", "19:contractDocuments", "23:s2", "24:s1", "37:s1", "45:prepaidDocuments",
  ]);
  const schedulePickers = new Set(["8:S05", "9:S05", "12:S05", "14:S04", "17:S05", "36:s6"]);
  const dateChoice = /^(\d{1,2}월\s+\d{1,2}일)\s*\(([월화수목금토일])\)(?:\s+선택)?$/u;
  const monthlyChoice = /^매월 \d{1,2}일$/u;
  const calendarDayLabel = new Intl.DateTimeFormat("ko-KR", {
    month: "long", day: "numeric", weekday: "long", timeZone: "UTC",
  });
  const deliveryChoice = /^(?:알림톡|이메일|팩스|FAX|이메일과 팩스|이메일\+팩스|우편|문자로 받기|등록된 번호로 받기|이메일로 받기)$/u;
  const pickerIcons = {
    "service-symptom": "tool", product: "bag", contract: "folder", appointment: "tool", order: "truck",
    address: "truck", date: "calendar", channel: "chat", document: "file", term: "file", consent: "lock",
    payment: "wallet", reason: "file",
  };
  const productIcons = [
    ["정수기", "water-purifier"],
    ["공기청정기", "air-purifier"],
    ["비데", "bidet"],
    ["식기세척기", "dishwasher"],
    ["전자레인지", "microwave"],
  ];
  const categoryIcons = {
    "결제·납부": "card", "계약·해약": "folder", "AS·케어": "tool", "배송·설치": "truck",
    "고객·명의": "user", "문서·증빙": "file", "가입·변경": "bag", "쿠폰·혜택": "wallet",
  };
  const defaultCatalogPhase = catalogPhases[0].id;
  const openPhases = new Set([defaultCatalogPhase]);
  let drawerOpen = false;

  let demoMode = staticPage || Boolean(editionPhase) || app.hasAttribute("data-standalone");
  let liveRows = [];
  let apiHistory = [];
  let offer = null;
  let workflow = false;
  let lastScenario = null;
  let activeRequest = null;
  let failedRequest = null;
  let renderedKeys = [];
  let inputProgress = null;
  let inputMessages = [];
  let revealedCode = null;
  let smsConsentDraft = null;
  let smsClockTimer;
  let calendarView = null;

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(label, className = "text-button") {
    const node = element("button", className, label);
    node.type = "button";
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  }

  function guideIcon(name) {
    const symbol = element("span", "guide-icon guide-" + name);
    symbol.setAttribute("aria-hidden", "true");
    return symbol;
  }

  function catalogItem(scenario) {
    const reviewOnly = scenario.screens[0]?.kind === "internal-only";
    const label = reviewOnly ? `${scenario.displayTitle} (운영 검토)` : scenario.displayTitle;
    const item = button("", "catalog-item");
    item.append(icon(categoryIcons[scenario.category] || "file"), element("span", "", label));
    item.dataset.scenario = String(scenario.no);
    const number = String(scenario.no).padStart(2, "0");
    const details = `No.${number} · ${scenario.phase} · 상담코드 ${scenario.consultationCode}`;
    item.title = [details, scenario.firstPhaseScenario].filter(Boolean).join("\n");
    return item;
  }

  function syncCatalogSelection(flow) {
    for (const item of catalogList.querySelectorAll("[data-scenario]")) {
      if (Number(item.dataset.scenario) === flow?.scenario?.no) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
      item.disabled = Boolean(activeRequest);
    }
  }

  function renderCatalog(focusPhase) {
    const term = catalogSearch.value.trim();
    const matches = term ? engine.find(term) : [...scenarios.values()];
    const shortcuts = document.createDocumentFragment();
    const content = document.createDocumentFragment();
    if (term) {
      const text = matches.length ? `검색 결과 ${matches.length}개` : "해당 업무를 찾지 못했어요.";
      const count = element("p", "catalog-results", text);
      count.setAttribute("role", "status");
      content.append(count);
    }
    for (const { id, label, phase, note } of catalogPhases) {
      const phaseMatches = matches.filter((scenario) => scenario.phase === phase);
      const expanded = term ? phaseMatches.length > 0 : openPhases.has(id);
      const groupId = `catalog-phase-${id}`;
      const shortcut = button(label, "catalog-phase-button");
      shortcut.dataset.phase = String(id);
      shortcut.setAttribute("aria-controls", groupId);
      shortcut.setAttribute("aria-expanded", String(expanded));
      if (note) shortcut.title = note;
      if (!editionPhase) shortcuts.append(shortcut);

      const section = element("section");
      section.id = groupId;
      section.setAttribute("aria-label", `${label} 상담 업무`);
      section.hidden = !expanded;
      if (expanded) {
        const heading = term || editionPhase ? element("h3", "catalog-group") : button("", "catalog-group");
        const mark = icon("folder");
        mark.classList.add("catalog-group-icon");
        heading.append(mark, element("span", "", label));
        if (note) heading.append(element("span", "catalog-phase-note", note));
        if (!term && !editionPhase) {
          heading.dataset.collapsePhase = String(id);
          heading.setAttribute("aria-label", `${label} 업무 접기`);
          heading.setAttribute("aria-expanded", "true");
          heading.setAttribute("aria-controls", `${groupId}-items`);
          const chevron = icon("chevron");
          chevron.classList.add("catalog-chevron");
          heading.append(chevron);
        }
        const items = element("div", "catalog-items");
        items.id = `${groupId}-items`;
        for (const scenario of phaseMatches) items.append(catalogItem(scenario));
        section.append(heading, items);
      }
      content.append(section);
    }
    catalogPhaseButtons.replaceChildren(shortcuts);
    catalogList.replaceChildren(content);
    catalogAll.textContent = !term && openPhases.size === catalogPhases.length ? "전체 접기" : "전체 펼치기";
    syncCatalogSelection(demoMode || workflow ? engine.getState() : null);
    if (focusPhase) {
      catalogPhaseButtons.querySelector(`[data-phase="${focusPhase}"]`)?.focus({ preventScroll: true });
      const section = byId(`catalog-phase-${focusPhase}`);
      if (section && !section.hidden) {
        catalogList.scrollTop += section.getBoundingClientRect().top - catalogList.getBoundingClientRect().top;
      }
    }
  }

  function setDrawer(open, restoreFocus = true) {
    const wasOpen = drawerOpen;
    drawerOpen = Boolean(mobileCatalog.matches && open);
    app.classList.toggle("catalog-open", drawerOpen);
    catalogToggle.setAttribute("aria-expanded", String(drawerOpen));
    catalogToggle.setAttribute("aria-label", drawerOpen ? "상담 메뉴 접기" : "상담 메뉴 열기");
    catalogBackdrop.hidden = !drawerOpen;
    catalog.inert = mobileCatalog.matches && !drawerOpen;
    chatPanel.inert = drawerOpen;
    if (drawerOpen) {
      catalog.setAttribute("role", "dialog");
      catalog.setAttribute("aria-modal", "true");
      if (!wasOpen) catalogClose.focus();
    } else {
      catalog.removeAttribute("role");
      catalog.removeAttribute("aria-modal");
      if (wasOpen && restoreFocus && mobileCatalog.matches) catalogToggle.focus();
    }
  }

  const recordWords = new RegExp([
    String.raw`(?:\d{4}년[ \t]+)?\d{1,2}월[ \t]+\d{1,2}일(?:[ \t]*\([^\s()]+\))?`,
    String.raw`\b\d{4}[./-]\d{1,2}[./-]\d{1,2}(?:[ \t]+\([^\s()]+\))?`,
    String.raw`[+-]?\d[\d,]*(?:\.\d+)?[ \t]+(?:[만억][ \t]*)?원(?![가-힣])`,
    String.raw`끝자리[ \t]+\d{2,6}(?!\d)`,
    String.raw`\s+|\S+`,
  ].join("|"), "gu");

  function appendGuidanceText(node, text, { formatted = false, wordPattern = /\s+|\S+/gu } = {}) {
    const parts = formatted ? text.split(/(\*\*[^*\n]{1,180}\*\*)/g) : [text];
    let word;
    for (const part of parts) {
      const bold = formatted && part.length > 4 && part.startsWith("**") && part.endsWith("**");
      const content = bold ? part.slice(2, -2) : part;
      for (const token of content.match(wordPattern) ?? []) {
        if (/^\s/u.test(token)) {
          node.append(token);
          word = undefined;
          continue;
        }
        if (!word) {
          word = element("span", "guidance-word");
          node.append(word);
        }
        word.append(bold ? element("strong", "", token) : token);
      }
    }
  }

  function cardImage(mediaKey) {
    const product = partnerCards.get(mediaKey);
    if (!product?.image) return null;
    const img = element("img", "card-art");
    img.src = product.image;
    img.alt = "";
    img.decoding = "async";
    return img;
  }

  function renderResultCards(items, title, compact = false, product) {
    const hasArtwork = items.some(({ mediaKey }) => Boolean(mediaKey));
    const group = element(title ? "section" : "div", hasArtwork ? "result-cards" : "result-cards result-records");
    if (!hasArtwork && (compact || items.length > 1)) group.classList.add("result-records-compact");
    if (title) {
      group.setAttribute("aria-label", title);
      const heading = element("h3", "result-record-title");
      if (product) heading.append(productIcon(product));
      const headingText = element("span");
      appendGuidanceText(headingText, String(title));
      heading.append(headingText);
      group.append(heading);
    }
    for (const item of items) {
      const card = element("article", "result-card");
      const art = cardImage(item.mediaKey);
      if (art) {
        card.classList.add("has-card-art");
        card.append(art);
      }
      if (item.title) {
        const label = element(title ? "h4" : "h3");
        appendGuidanceText(label, String(item.title));
        card.append(label);
      }
      if (item.detail) {
        const detail = element("p");
        appendGuidanceText(detail, String(item.detail), { wordPattern: recordWords });
        card.append(detail);
      }
      group.append(card);
    }
    return group;
  }

  function messageTime(message) {
    if (!messageTimes.has(message)) messageTimes.set(message, new Date());
    return messageTimes.get(message);
  }

  function renderTurn(message) {
    const user = message.role === "user";
    const turn = element("div", user ? "turn user" : "turn bot");
    if (!user) {
      const avatar = element("span", "bot-avatar");
      avatar.setAttribute("aria-hidden", "true");
      turn.append(avatar);
    }
    const content = element("div", "turn-content");
    content.append(element("span", "sr-only", user ? "고객" : "AI 상담"));
    const turnStatus = message.status;
    if (turnStatus) content.append(element("p", "turn-meta", turnStatus));
    if (message.text) {
      const bubble = element("p", "bubble");
      if (user) bubble.textContent = message.text;
      else appendGuidanceText(bubble, message.text, { formatted: message.source === "api" });
      content.append(bubble);
      const sentAt = message.sentAt || messageTime(message);
      const time = element("time", "turn-time", chatTime.format(sentAt));
      time.dateTime = sentAt.toISOString();
      content.append(time);
    }
    if (message.recordGroups?.length) {
      for (const { title, items, compact } of message.recordGroups) content.append(renderResultCards(items, title, compact));
    } else if (message.items?.length) content.append(renderResultCards(message.items));
    const details = (message.links ?? []).filter((link) => cardDetails.has(link.href));
    if (details.length) {
      const links = element("div", "card-detail-links");
      for (const link of details) {
        const target = element("a", "card-detail-link", link.label);
        target.href = link.href;
        target.target = "_blank";
        target.rel = "noopener noreferrer";
        target.append(icon("external"));
        links.append(target);
      }
      content.append(links);
    }
    turn.append(content);
    return turn;
  }

  function getEngineRows() {
    const rows = engine.getState().messages.slice(1);
    const firstVisible = workflow && rows[0]?.role === "user" ? 1 : 0;
    const visible = [];
    for (let index = firstVisible; index <= rows.length; index += 1) {
      if (index > firstVisible) {
        const message = rows[index - 1];
        visible.push({ ...message, source: "demo", sentAt: messageTime(message) });
      }
      for (const item of inputMessages) {
        if (item.after === index) visible.push(item.message);
      }
    }
    return visible;
  }

  function addInputMessage(role, text) {
    inputMessages.push({
      after: Math.max(0, engine.getState().messages.length - 1),
      message: { role, text, source: "demo" },
    });
  }

  function pendingField() {
    return inputProgress?.fields.find((field) => !Object.hasOwn(inputProgress.values, field.id));
  }

  function fieldCaption(field) {
    return field.label === "연락요청번호" ? "방문 연락처" : field.label;
  }

  function privateField(field) {
    return field && (field.type === "password" || field.type === "email" || field.type === "tel"
      || /이름|성함|성명|휴대폰|연락처|전화번호|팩스|FAX|이메일|주소|배송지|카드번호|계좌번호|생년월일|인증번호|유효기간|사업자등록번호/.test(field.label)
      || /(?:계약|주문|신청|접수)\s*번호(?!\s*(?:또는|\/))/.test(field.label));
  }

  function inputEcho(field, value) {
    if (!value) return field.skipLabel ?? "건너뛰기";
    return privateField(field) || identifyingInput(field, value) ? fieldCaption(field) + " 입력" : value;
  }

  function identifyingInput(field, value) {
    if (["전달 요청 사항", "배송 변경 메모"].includes(field.label) && /(?:\d[\s-]*){7,}|[^\s@]+@[^\s@]+\.[^\s@]+/u.test(value)) return true;
    return /계약|주문|신청|접수/.test(field.label) && /(?:\d[\s-]*){7,}|^(?:CT|DL|ORD|APP|AS|ES|NC)[-\d]/i.test(value);
  }

  function reviewedInput(field, value) {
    if (!value) return "입력하지 않았어요";
    const label = field.label;
    const digits = value.replace(/\D/g, "");
    if (/인증번호|생년월일|유효기간|비밀번호/.test(label)) return "••••••";
    if (/이름|성함|성명/.test(label)) return Array.from(value)[0] + "○○";
    if (field.type === "email" || /이메일/.test(label)) {
      const address = /^(\S)[^\s@]*@([^\s@]+)$/u.exec(value);
      return address ? `${address[1]}••@${address[2]}` : "••••";
    }
    if ((field.type === "tel" || /휴대폰|전화|연락처|팩스|FAX/.test(label)) && digits.length >= 9) {
      return `${digits.slice(0, digits.startsWith("02") ? 2 : 3)}-••••-${digits.slice(-4)}`;
    }
    if (/사업자등록번호|카드번호|계좌번호/.test(label) && digits.length >= 8) return "••••-" + digits.slice(-4);
    if (identifyingInput(field, value)) return digits.length > 4 ? "••••-" + digits.slice(-4) : "••••";
    if (/주소|배송지/.test(label)) {
      const locality = /^(?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|[가-힣]{2,7}(?:도|시))\s+)?[가-힣]{1,8}(?:시|군|구)(?:\s+[가-힣]{1,8}(?:구|읍|면|동|리|로|길))?(?=\s|$)/u.exec(value)?.[0];
      return locality ? locality + " •••" : "상세 주소 비공개";
    }
    if (privateField(field)) return "••••";
    return field.options?.find((option) => typeof option === "object" && option.value === value)?.label ?? value;
  }

  function promptForField(error) {
    const field = pendingField();
    if (!field) return;
    if (error) {
      addInputMessage("bot", error);
      return;
    }
    const label = fieldCaption(field);
    const particle = /[가-힣]$/.test(label) && (label.charCodeAt(label.length - 1) - 44032) % 28 !== 0 ? "을" : "를";
    const instruction = field.options?.length ? "선택해 주세요." : "입력해 주세요.";
    const optional = field.required ? "" : " 없으면 건너뛸 수 있어요.";
    addInputMessage("bot", `${label}${particle} ${instruction}${optional}`);
  }

  const fieldPromptAliases = {
    "이름": ["성함"],
    "계약 또는 제품명": ["계약번호", "제품명"],
    "제품명 또는 모델명": ["제품명", "모델명"],
    "전달 요청 사항": ["전달할 내용"],
    "요청 사항": ["알아야 할 사항", "알려야 할 내용"],
    "요청 내용": ["확인할 내용", "전달할 내용"],
  };

  function alreadyAsksForField(message, field, multiple) {
    if (message?.role !== "bot" || !message.text) return false;
    const labels = [fieldCaption(field), ...(fieldPromptAliases[field.label] ?? [])];
    if (field.type === "tel") labels.push("휴대폰 번호", "전화번호", "연락처", "연락받으실 번호");
    if (field.label.endsWith("제조번호")) labels.push("제조번호");
    const choices = /(?:선택해|골라)주/u;
    const request = /(?:입력해|알려|선택해|골라|말씀해)주/u;
    const directRequest = /^(?:을|를|은|는|부터)?(?:먼저)?(?:입력해|알려|선택해|골라|말씀해)주/u;
    return message.text.split(/[.!?。！？\n]+/u).some((sentence) => {
      const compact = sentence.replace(/\s+/g, "");
      if (!request.test(compact)) return false;
      if (!multiple && field.options?.length && choices.test(compact)) return true;
      return labels.some((label) => {
        const following = compact.split(label.replace(/\s+/g, "")).slice(1);
        return multiple ? following.some((suffix) => directRequest.test(suffix)) : following.length > 0;
      });
    });
  }

  function syncInputProgress(flow) {
    const fields = (flow?.fields ?? []).filter((field) => !field.readonly);
    if (!fields.length) {
      if (inputProgress) secureInput.value = "";
      inputProgress = null;
      return;
    }
    if (inputProgress?.screen === flow.screen) {
      inputProgress.fields = fields;
      return;
    }
    inputProgress = { screen: flow.screen, fields, values: Object.create(null) };
    input.value = "";
    secureInput.value = "";
    if (!alreadyAsksForField(flow.messages.at(-1), fields[0], fields.length > 1)) promptForField();
  }

  function composerEntry() {
    return privateField(pendingField()) ? secureInput : input;
  }

  function getRows() {
    if (demoMode) return getEngineRows();
    return workflow ? [...liveRows, ...getEngineRows()] : liveRows;
  }

  function renderLog(messages) {
    const keys = messages.map((message) => JSON.stringify(message));
    let prefix = 0;
    while (prefix < keys.length && prefix < renderedKeys.length && keys[prefix] === renderedKeys[prefix]) prefix += 1;
    while (log.children.length > prefix) log.lastElementChild.remove();
    for (const message of messages.slice(prefix)) log.append(renderTurn(message));
    renderedKeys = keys;
  }

  function renderStatus() {
    status.replaceChildren();
    status.hidden = !activeRequest && !failedRequest;
    status.classList.toggle("is-error", Boolean(failedRequest));
    log.setAttribute("aria-busy", String(Boolean(activeRequest)));
    if (activeRequest) {
      const dots = element("span", "typing");
      dots.setAttribute("aria-hidden", "true");
      dots.append(element("span"), element("span"), element("span"));
      status.append(dots, element("span", "", "답변을 준비하고 있어요."));
    }
    if (failedRequest) {
      const retry = button("다시 시도");
      const useDemo = button("안내형 상담");
      retry.addEventListener("click", () => requestReply(failedRequest.message, true));
      useDemo.addEventListener("click", () => {
        const question = failedRequest.message;
        clearConversation({ preserveIdentity: true });
        demoMode = true;
        engine.submit(question);
        update({ focus: true });
      });
      status.append(element("span", "", failedRequest.error), retry, useDemo);
    }
  }

  function renderInputTools(flow) {
    const section = element("div", "input-tools");
    for (const field of flow.fields.filter((field) => field.readonly && field.value)) {
      if (flow.smsApplicant?.stage === "code" && field.label === "휴대폰 번호") continue;
      const note = element("p", "input-readonly");
      note.append(element("strong", "", field.label), element("span", "", field.value));
      section.append(note);
    }
    const field = pendingField();
    const tools = element("div", "input-buttons");
    if (field?.sample) {
      const sample = button("값 채우기");
      sample.id = "fill-sample";
      sample.addEventListener("click", () => {
        const editor = composerEntry();
        editor.value = field.sample;
        resizeInput();
        editor.focus({ preventScroll: true });
      });
      tools.append(sample);
    }
    if (flow.verification?.kind === "sms") {
      const code = flow.verification.code;
      const notice = element("section", "verification-message");
      notice.id = "verification-message";
      notice.setAttribute("aria-label", "인증 문자");
      const number = element("strong", "verification-code", code);
      number.setAttribute("data-verification-code", "");
      notice.append(element("span", "verification-sender", "SK매직 인증 문자"), number,
        element("span", "verification-sender", "유효 시간 3분"));
      const sms = button("인증 문자 확인");
      sms.setAttribute("aria-controls", notice.id);
      const sync = () => {
        const expanded = revealedCode === code;
        sms.setAttribute("aria-expanded", String(expanded));
        notice.hidden = !expanded;
      };
      sms.addEventListener("click", () => {
        revealedCode = revealedCode === code ? null : code;
        sync();
      });
      sync();
      tools.prepend(sms);
      section.append(notice);
    }
    if (field && !field.required) {
      const skip = button(field.skipLabel ?? "건너뛰기");
      skip.addEventListener("click", () => captureInput(""));
      tools.append(skip);
    }
    if (field && Object.keys(inputProgress.values).length) tools.append(inputRestartButton());
    if (field?.options?.length) {
      const options = element("div", "input-choice-grid");
      options.setAttribute("role", "group");
      options.setAttribute("aria-label", field.label);
      for (const choice of field.options) {
        const label = typeof choice === "string" ? choice : choice.label;
        const option = button(label, "action");
        option.addEventListener("click", () => captureInput(typeof choice === "string" ? choice : choice.value));
        options.append(option);
      }
      section.append(options);
    }
    if (tools.childElementCount) section.append(tools);
    return section;
  }

  function inputRestartButton() {
    const restart = button("다시 입력");
    restart.addEventListener("click", () => {
      inputProgress.values = Object.create(null);
      input.value = "";
      secureInput.value = "";
      promptForField();
      update({ focus: true });
    });
    return restart;
  }

  function renderInputReview(title) {
    const review = element("div", title ? "input-review input-review-card" : "input-review");
    review.dataset.inputReview = "";
    if (title) review.append(element("h3", "", title));
    const fields = element("dl", "input-review-fields");
    for (const field of inputProgress.fields) {
      const row = element("div", "input-review-row");
      row.append(element("dt", "", fieldCaption(field)), element("dd", "", reviewedInput(field, inputProgress.values[field.id])));
      fields.append(row);
    }
    review.append(fields, inputRestartButton());
    return review;
  }

  function smsApplicantButton(action, primary = false) {
    const option = actionButton({ ...action, primary });
    option.addEventListener("click", () => {
      if (action.label === "인증번호 재전송") inputProgress = null;
      applyWorkflowAction(action);
    });
    return option;
  }

  function renderSmsConsent(flow, card) {
    if (smsConsentDraft?.screen !== flow.screen) {
      smsConsentDraft = { screen: flow.screen, type: "personal", accepted: false };
    }
    const draft = smsConsentDraft;
    const group = element("div", "sms-applicant-types");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "신청자 유형");
    const available = [["personal", "개인", "동의하고 계속"], ["business", "개인사업자", "개인사업자로 동의하고 계속"]]
      .filter(([, , label]) => flow.actions.some((action) => action.label === label));
    const types = available.map(([type, label]) => {
      const option = button(label, "sms-applicant-type");
      option.dataset.smsType = type;
      option.addEventListener("click", () => {
        if (draft.type !== type) {
          draft.type = type;
          draft.accepted = false;
        }
        sync();
      });
      group.append(option);
      return [type, option];
    });
    const consent = element("label", "sms-applicant-consent");
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.id = "sms-applicant-consent";
    checkbox.required = true;
    const copy = element("span", "", "개인정보 수집 및 이용에 동의해요");
    const scope = element("small", "sms-applicant-scope");
    checkbox.setAttribute("aria-describedby", "sms-applicant-consent-scope");
    scope.id = "sms-applicant-consent-scope";
    copy.append(element("span", "sms-applicant-required", "필수"), scope);
    consent.append(checkbox, copy);
    checkbox.addEventListener("change", () => {
      draft.accepted = checkbox.checked;
      confirm.disabled = !draft.accepted;
    });
    const actions = element("div", "action-list");
    const confirm = button("동의하고 계속", "action primary");
    confirm.addEventListener("click", () => {
      if (!draft.accepted) return;
      const label = draft.type === "business" ? "개인사업자로 동의하고 계속" : "동의하고 계속";
      const next = flow.actions.find((action) => action.label === label);
      if (next && !next.disabled) applyWorkflowAction(next);
    });
    actions.append(confirm);
    const decline = flow.actions.find(({ label }) => label === "동의하지 않음");
    if (decline) actions.append(smsApplicantButton(decline));
    function sync() {
      for (const [type, option] of types) option.setAttribute("aria-pressed", String(type === draft.type));
      const labels = draft.type === "business" ? ["이름", "휴대폰 번호", "사업자등록번호"] : ["이름", "휴대폰 번호"];
      scope.textContent = labels.join("·") + "를 휴대폰 확인에 이용해요.";
      checkbox.checked = draft.accepted;
      confirm.disabled = !draft.accepted;
    }
    sync();
    card.append(element("span", "sms-applicant-label", "신청자 유형"), group, consent, actions);
  }

  function renderSmsCountdown(expiresAt) {
    const duration = element("span", "sms-applicant-time");
    const remaining = element("strong");
    duration.append(element("span", "", "남은 시간"), remaining);
    function tick() {
      const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      remaining.textContent = seconds
        ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : "만료";
      duration.classList.toggle("is-expired", seconds === 0);
      if (seconds) smsClockTimer = setTimeout(tick, 250);
    }
    tick();
    return duration;
  }

  function renderSmsApplicant(flow) {
    const { stage, type, maskedPhone, expiresAt, attemptsRemaining } = flow.smsApplicant;
    const title = {
      consent: "신청자 정보 확인", intake: "신청자 정보 확인", code: "휴대폰 인증번호 확인",
      failed: "휴대폰 확인 실패", declined: "개인정보 이용 동의하지 않음",
    }[stage];
    const card = element("section", "sms-applicant-card");
    card.dataset.smsApplicant = stage;
    card.setAttribute("aria-labelledby", "sms-applicant-title");
    const header = element("div", "sms-applicant-header");
    const mark = icon("lock");
    const heading = element("h3", "", title);
    heading.id = "sms-applicant-title";
    header.append(mark, heading);
    card.append(header);
    if (stage === "consent") {
      renderSmsConsent(flow, card);
      return card;
    }
    smsConsentDraft = null;
    if (type && (stage === "intake" || stage === "code")) {
      const checked = element("div", "sms-applicant-verified");
      checked.append(element("strong", "", type === "business" ? "개인사업자" : "개인"), icon("check"),
        element("span", "", "개인정보 수집 및 이용 동의 완료"));
      card.append(checked);
    }
    if (stage === "code") {
      if (maskedPhone) {
        const destination = element("div", "sms-applicant-destination");
        destination.append(element("span", "", "수신 휴대폰 번호"), element("strong", "", maskedPhone));
        card.append(destination);
      }
      const stats = element("div", "sms-applicant-stats");
      if (expiresAt) stats.append(renderSmsCountdown(expiresAt));
      stats.append(element("span", "", `입력 가능 횟수 ${attemptsRemaining}회`));
      card.append(stats);
    }
    const tools = renderInputTools(flow);
    if (tools.childElementCount) card.append(tools);
    if (inputReviewReady(flow)) card.append(renderInputReview());
    const actions = element("div", "action-list");
    for (const action of flow.actions) {
      if (action.id === flow.inputSubmitActionId || !inputActionAvailable(action)) continue;
      const primary = ["인증번호 받기", "확인", "상담사 연결"].includes(action.label);
      actions.append(smsApplicantButton(action, primary));
    }
    if (actions.childElementCount) card.append(actions);
    return card;
  }

  function actionButton(action) {
    const card = action.card;
    const partner = card?.kind === "partner";
    const option = partner ? element("a", "action")
      : button(card ? "" : action.label, "action");
    if (!card && action.primary) option.classList.add("primary");
    if (partner) {
      option.href = partnerBenefitsUrl + (card.id ? "#:~:text=" + encodeURIComponent(card.title) : "");
      option.target = "_blank";
      option.rel = "noopener noreferrer";
      option.title = "SK매직몰 제휴카드 혜택 새 창";
    }
    option.dataset.action = action.id;
    if (action.disabled || action.requiresFields && pendingField() && !/주소 검색/.test(action.label)) option.disabled = true;
    if (!card) return option;

    option.classList.add("choice-card");
    option.dataset.cardKind = card.kind;
    option.setAttribute("aria-label", action.label);
    const selected = action.variant === "selected";
    if (card.kind === "reason" || selected) option.setAttribute("aria-pressed", String(selected));
    if (card.kind !== "date") {
      const image = cardImage(card.mediaKey);
      const mark = image || (card.kind === "product" ? productIcon(card.title || action.label) : element("span", "choice-card-icon"));
      if (!image && card.kind !== "product") {
        const symbols = { transfer: "transfer", virtual: "wallet", "payment-record": "file", symptom: "tool" };
        const symbol = card.icon === "tools" ? "tool" : card.icon;
        mark.append(icon(symbol || pickerIcons[card.kind] || symbols[card.kind] || "card"));
      }
      mark.setAttribute("aria-hidden", "true");
      option.append(mark);
    }
    const caption = element("span", "choice-card-copy");
    caption.append(element("strong", "", card.title || action.label));
    if (card.detail) {
      const detail = element("span", "choice-card-detail", card.detail);
      if (card.kind !== "partner") {
        detail.id = "choice-detail-" + action.id.replace(/[^a-z0-9-]/gi, "-");
        option.setAttribute("aria-describedby", detail.id);
      }
      caption.append(detail);
    }
    if (card.phone) caption.append(element("span", "choice-card-phone", `${card.phoneLabel || "카드사 문의"} ${card.phone}`));
    option.append(caption);
    if (selected || card.kind !== "partner" && card.kind !== "date") {
      const mark = selected ? icon("check") : guideIcon("next");
      mark.classList.add("choice-card-arrow");
      option.append(mark);
    }
    return option;
  }

  function productIcon(title) {
    const mark = element("span", "choice-card-icon");
    mark.dataset.productIcon = productIcons.find(([family]) => title.includes(family))?.[1] || "other-product";
    mark.setAttribute("aria-hidden", "true");
    return mark;
  }

  function renderCardOptions(actions, selection) {
    const partners = actions.every((action) => action.card.kind === "partner");
    const section = element("section", partners ? "card-picker partner-picker" : "card-picker");
    section.setAttribute("aria-label", selection?.title || (partners ? "제휴카드 선택" : "결제 옵션 선택"));
    const cards = element("div", partners ? "choice-cards partner-carousel" : "choice-cards");
    for (const action of actions) cards.append(actionButton(action));
    if (partners) {
      const toolbar = element("div", "partner-toolbar");
      toolbar.append(element("span", "", `제휴카드 ${actions.length}개`));
      const arrows = element("div", "partner-arrows");
      const prev = button("", "carousel-arrow previous");
      const next = button("", "carousel-arrow");
      prev.setAttribute("aria-label", "이전 제휴카드");
      next.setAttribute("aria-label", "다음 제휴카드");
      prev.append(icon("chevron"));
      next.append(icon("chevron"));
      const updateArrows = () => {
        prev.disabled = cards.scrollLeft <= 1;
        next.disabled = cards.scrollLeft >= cards.scrollWidth - cards.clientWidth - 1;
      };
      const scroll = (direction) => cards.scrollBy({
        left: direction * (cards.firstElementChild.offsetWidth + 10),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      prev.addEventListener("click", () => scroll(-1));
      next.addEventListener("click", () => scroll(1));
      cards.addEventListener("scroll", updateArrows, { passive: true });
      requestAnimationFrame(updateArrows);
      arrows.append(prev, next);
      toolbar.append(arrows);
      section.append(toolbar);
    }
    section.append(cards);
    return section;
  }

  function recordCard(action, kind, items, used) {
    const [name, ...details] = action.label.replace(/\s+(?:(?:접수|주문|계약|제품)\s+)?선택$/u, "").split(" · ");
    const key = name.replace(/[^가-힣\p{L}\d]/gu, "");
    const item = items.find(({ title, detail }) => {
      if (!title || !key) return false;
      const label = title === "조회 대상" ? detail : title;
      const candidate = (label ?? "").replace(/[^가-힣\p{L}\d]/gu, "");
      return candidate && (candidate.startsWith(key) || key.startsWith(candidate));
    });
    if (item) used.add(item);
    return {
      kind, title: item?.title && item.title !== "조회 대상" ? item.title : name,
      detail: item?.detail || details.join(" · "),
    };
  }

  function describeWorkflowPicker(flow) {
    if (!flow?.screen) return null;
    const { actions, selection, screen, messages } = flow;
    if (["service-product", "service-symptom"].includes(selection?.kind)) {
      return { selection, actions: actions.filter((action) => action.card), used: new Set() };
    }
    if (actions.some((action) => action.card)) return null;

    const screenKey = `${flow.scenario.no}:${screen.id}`;
    const items = messages.at(-1)?.items ?? [];
    const used = new Set();
    const picker = (kind, title, options, cardFor, detail = "") => ({
      selection: { kind, title, detail },
      actions: options.map((action) => ({ ...action, card: cardFor(action) })),
      used,
    });
    const record = recordPickers.get(screenKey);
    if (record) {
      const [kind, title] = record;
      const options = actions.filter(({ label }) => /선택$/u.test(label) || (kind === "order" && label.includes(" · ")));
      if (options.length) return picker(kind, title, options, (action) => recordCard(action, kind, items, used));
    }

    const dates = actions.filter(({ label }) => dateChoice.test(label) || monthlyChoice.test(label));
    const pairedSchedule = /^pair(Split|Install)Schedule$/u.test(screen.id);
    const currentDate = pairedSchedule || schedulePickers.has(screenKey) ? flow.selectedDate : "";
    if (dates.length || currentDate) {
      const availability = items.find(({ title }) => title === "선택 가능일");
      if (availability) used.add(availability);
      const monthly = dates.some(({ label }) => monthlyChoice.test(label));
      const title = screen.id === "pairSplitSchedule" ? "분리 방문일 선택"
        : screen.id === "pairInstallSchedule" ? "재설치 방문일 선택"
        : monthly ? "정기 발송일 선택" : flow.scenario.no === 17 ? "배송일 선택"
        : flow.scenario.no === 36 ? "회수일 선택" : "방문일 선택";
      const datePicker = picker("date", title, dates, ({ label }) => {
        const parsed = dateChoice.exec(label);
        return { kind: "date", title: parsed?.[1] || label, detail: parsed ? parsed[2] + "요일" : "" };
      });
      datePicker.selection.selectedDate = currentDate;
      return datePicker;
    }

    const channels = actions.filter(({ label }) => deliveryChoice.test(label));
    if (channels.length) return picker("channel", "받는 방법", channels, ({ label }) => ({
      kind: "channel", title: label, icon: /이메일|팩스|FAX|우편/u.test(label) ? "file" : "chat",
    }));
    if (documentPickers.has(screenKey)) return picker("document", "문서 선택", actions, ({ label }) => ({
      kind: "document", title: label,
    }));
    if (screenKey === "22:s3") return picker("appointment", "서비스 종류 선택", actions, ({ label }) => ({
      kind: "appointment", title: label,
    }));
    if (screenKey === "45:prepaidPaymentMethods") {
      const kinds = { 카드: "credit", "실시간 계좌이체": "transfer", 가상계좌: "virtual" };
      return picker("payment", "선납 결제수단 선택", actions, ({ label }) => ({ kind: kinds[label], title: label }));
    }
    if (screenKey === "15:S03") {
      const reasons = actions.filter(({ label }) => !["나가기", "취소 요청"].includes(label));
      return picker("reason", "접수 취소 사유", reasons, ({ label }) => ({ kind: "reason", title: label }));
    }
    if (screenKey === "4:paymentScope") {
      const options = actions.filter(({ label }) => items.some(({ title }) => title === label));
      return picker("payment", "납부 범위 선택", options, ({ label }) => {
        const item = items.find(({ title }) => title === label);
        used.add(item);
        return { kind: "payment", title: label, detail: item.detail };
      });
    }
    if (screenKey === "8:addressOptions" || screenKey === "12:serviceCases") {
      const address = items.find(({ title }) => title === "등록 주소");
      if (address) used.add(address);
      return picker("address", "방문 주소 선택", actions, ({ label }) => ({
        kind: "address", title: label, detail: label.startsWith("등록") ? address?.detail : "",
      }));
    }
    if (screenKey === "45:prepaidTerms") {
      const terms = actions.filter(({ label }) => /^\d년 금액 확인$/u.test(label));
      return picker("term", "선납 기간 선택", terms, ({ label }) => {
        const title = label.split(" ")[0];
        const item = items.find((entry) => entry.title.startsWith(title));
        if (item) used.add(item);
        return { kind: "term", title, detail: item?.detail ? item.detail + " 할인" : "" };
      });
    }
    if (screenKey === "49:consentItems") {
      const company = items.find(({ title }) => title === "회사");
      if (company) used.add(company);
      return picker("consent", "동의 항목 선택", actions.filter(({ label }) => label !== "현재 상태 유지"), ({ label }) => {
        const status = items.find(({ title }) => title === label);
        if (status) used.add(status);
        return { kind: "consent", title: label, detail: status?.detail };
      }, company?.detail);
    }
    return null;
  }

  function renderWorkflowPicker(actions, selection) {
    const symptom = selection.kind === "service-symptom";
    const product = selection.kind === "service-product";
    const section = element("section", "workflow-picker card-picker");
    section.dataset.workflowPicker = selection.kind;
    if (symptom || product) section.dataset.servicePicker = symptom ? "symptom" : "product";
    const header = element("div", "workflow-picker-header");
    const symbol = pickerIcons[selection.kind];
    if (symbol) {
      const mark = element("span", "choice-card-icon");
      mark.append(icon(symbol));
      header.append(mark);
    }
    const heading = element("h3", "", selection.title);
    heading.id = "workflow-picker-title";
    heading.tabIndex = -1;
    section.setAttribute("aria-labelledby", heading.id);
    const copy = element("div", "workflow-picker-copy");
    copy.append(heading);
    if (selection.detail) copy.append(element("p", "", selection.detail));
    header.append(copy);
    section.append(header);
    if (selection.selectedDate) {
      section.append(renderSelectedDate(selection.selectedDate));
    }

    if (symptom) {
      const progress = element("ol", "symptom-progress");
      progress.setAttribute("aria-label", "증상 분류 단계");
      for (const [index, label] of ["대분류", "중분류", "소분류"].entries()) {
        const current = index === selection.step;
        const value = selection.path?.[index];
        const step = element("li", current ? "is-current" : value ? "is-complete" : "");
        step.append(element("span", "", label));
        if (current) step.setAttribute("aria-current", "step");
        if (value) step.append(element("strong", "", value));
        progress.append(step);
      }
      section.append(progress);
    }

    if (actions.length) {
      const cards = element("div", "choice-cards workflow-picker-options");
      for (const action of actions) cards.append(actionButton(action));
      section.append(cards);
    }
    return section;
  }

  function renderSelectedDate(label) {
    const date = element("p", "selected-date");
    date.append(element("span", "", `선택한 날짜 · ${label}`), icon("check"));
    return date;
  }

  function calendarTrigger(flow, selection, label) {
    const trigger = button("", "action calendar-trigger");
    trigger.dataset.calendarTrigger = "";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", scheduleSheet.id);
    trigger.append(icon("calendar"), element("span", "", label), guideIcon("next"));
    trigger.addEventListener("click", () => {
      const calendar = flow.scheduleCalendar;
      const first = calendar.selected || (calendar.dates.includes(calendar.preferred) ? calendar.preferred : calendar.dates[0]);
      calendarView = { key: calendar.key, month: first.slice(0, 7) };
      syncScheduleSheet(flow, selection);
      scheduleSheet.showModal();
      scheduleSheetTitle.focus();
    });
    return trigger;
  }

  function closeScheduleSheet(restoreFocus = false) {
    calendarView = null;
    if (scheduleSheet.open) scheduleSheet.close();
    if (restoreFocus) controls.querySelector("[data-calendar-trigger]")?.focus();
  }

  function renderCalendarMonth(flow, selection) {
    const calendar = flow.scheduleCalendar;
    const month = calendarView.month;
    const [year, monthNumber] = month.split("-").map(Number);
    const first = new Date(Date.UTC(year, monthNumber - 1, 1));
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const monthLabel = `${year}년 ${monthNumber}월`;
    const wrapper = element("div", "schedule-month");
    const toolbar = element("div", "schedule-month-toolbar");
    const heading = element("p", "schedule-month-heading", monthLabel);
    heading.setAttribute("aria-live", "polite");
    const navigation = element("div", "schedule-month-navigation");
    for (const [offset, label, symbol, disabled] of [
      [-1, "이전 달", "back", month <= calendar.today.slice(0, 7)],
      [1, "다음 달", "next", month >= calendar.dates.at(-1).slice(0, 7)],
    ]) {
      const change = button("", "sheet-icon-button");
      change.dataset.calendarDirection = String(offset);
      change.setAttribute("aria-label", label);
      change.disabled = disabled;
      change.append(guideIcon(symbol));
      change.addEventListener("click", () => {
        calendarView.month = new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7);
        syncScheduleSheet(flow, selection);
      });
      navigation.append(change);
    }
    toolbar.append(heading, navigation);
    const dates = new Set(calendar.dates);
    const grid = element("table", "schedule-calendar-grid");
    grid.setAttribute("aria-label", monthLabel + " 달력");
    const weekdays = element("tr");
    for (const weekday of "일월화수목금토") {
      const header = element("th", "", weekday);
      header.scope = "col";
      weekdays.append(header);
    }
    const head = element("thead");
    head.append(weekdays);
    const body = element("tbody");
    for (let start = 1 - first.getUTCDay(); start <= lastDay; start += 7) {
      const row = element("tr");
      for (let day = start; day < start + 7; day += 1) {
        const cell = element("td");
        if (day >= 1 && day <= lastDay) {
          const iso = `${month}-${String(day).padStart(2, "0")}`;
          const selected = calendar.selected === iso;
          const available = dates.has(iso);
          const state = selected ? "selected" : available ? "available" : iso < calendar.today ? "past" : "unavailable";
          const name = { selected: "선택한 날짜", available: "예약 가능", past: "지난 날짜", unavailable: "예약 불가" }[state];
          const date = button(String(day), "schedule-calendar-day");
          date.dataset.calendarDay = iso;
          date.dataset.calendarState = state;
          date.setAttribute("aria-label", calendarDayLabel.format(new Date(iso + "T12:00:00Z")) + " · " + name);
          if (iso === calendar.today) date.setAttribute("aria-current", "date");
          if (available) date.setAttribute("aria-pressed", String(selected));
          date.disabled = !available;
          date.addEventListener("click", () => finishWorkflowAction(engine.chooseCalendarDate(iso)));
          cell.append(date);
        }
        row.append(cell);
      }
      body.append(row);
    }
    grid.append(head, body);
    wrapper.append(toolbar, grid);
    return wrapper;
  }

  function syncScheduleSheet(flow, selection) {
    if (!calendarView) return;
    const calendar = flow?.scheduleCalendar;
    if (calendar?.key !== calendarView.key) {
      closeScheduleSheet();
      return;
    }
    const active = document.activeElement;
    const activeDay = active?.dataset.calendarDay;
    const activeDirection = active?.dataset.calendarDirection;
    const wasInFooter = scheduleSheetFooter.contains(active);
    scheduleSheetTitle.textContent = selection?.title || "예약 가능일 선택";
    scheduleSheetContent.replaceChildren(renderCalendarMonth(flow, selection));
    if (calendar.selected) {
      scheduleSheetContent.append(renderSelectedDate(flow.selectedDate));
    } else {
      scheduleSheetContent.append(element("p", "schedule-calendar-hint", "예약할 날짜를 선택해 주세요."));
    }
    if (flow.bookingReview?.length) scheduleSheetContent.append(bookingReviewCard(flow.bookingReview));
    const request = flow.actions.find((action) => action.id === calendar.requestId);
    scheduleSheetFooter.replaceChildren();
    scheduleSheetFooter.hidden = !request;
    if (request) {
      const confirm = actionButton({ ...request, primary: true, disabled: !calendar.selected || request.disabled });
      confirm.addEventListener("click", () => applyWorkflowAction(request));
      scheduleSheetFooter.append(confirm);
    }
    if (scheduleSheet.open && (activeDay || activeDirection || wasInFooter)) {
      const restored = activeDay ? scheduleSheetContent.querySelector(`[data-calendar-day="${activeDay}"]`)
        : activeDirection ? scheduleSheetContent.querySelector(`[data-calendar-direction="${activeDirection}"]`)
          : scheduleSheetFooter.firstElementChild;
      (restored && !restored.disabled ? restored : scheduleSheetTitle).focus({ preventScroll: true });
    }
  }

  function bookingReviewCard(items) {
    const product = items.find(({ title }) => title === "제품")?.detail;
    return renderResultCards(items, "A/S 방문 예약 정보", true, product);
  }

  function singleFieldAction(actions) {
    const submissions = actions.filter((action) => action.requiresFields && action.label !== "주소 검색");
    return submissions.length === 1 && !submissions[0].disabled ? submissions[0] : null;
  }

  function inputActionAvailable(action) {
    if (!action.requiresFields || !pendingField()) return true;
    if (!/주소 검색/.test(action.label)) return false;
    const address = inputProgress.fields.find((field) => field.label === "주소");
    return Boolean(address && inputProgress.values[address.id]);
  }

  function inputReviewReady(flow) {
    return inputProgress && !pendingField()
      && flow.actions.some((action) => action.requiresFields && action.id !== flow.inputSubmitActionId);
  }

  function renderWorkflow(flow, picker) {
    const actions = flow.actions.filter((action) => action.id !== flow.inputSubmitActionId && inputActionAvailable(action));
    const choices = element("div", "controls");
    const visual = picker?.actions.filter((action) => action.id !== flow.inputSubmitActionId && inputActionAvailable(action))
      ?? actions.filter((action) => action.card);
    const visualIds = new Set(visual.map(({ id }) => id));
    const plain = actions.filter(({ id }) => !visualIds.has(id));
    if (flow.screen?.id === "$auth") {
      const request = element("div", "pass-request");
      const sign = actions.some((action) => action.label === "전자서명 확인");
      request.append(element("span", "pass-mark", "PASS"), element("strong", "", sign ? "전자서명" : "본인인증"));
      choices.append(request);
    }
    if (!picker && !visual.length && flow.selection?.detail) {
      const summary = element("div", "selection-summary");
      summary.append(element("strong", "", flow.selection.title), element("span", "", flow.selection.detail));
      choices.append(summary);
    }
    const inputTools = renderInputTools(flow);
    if (inputTools.childElementCount) choices.append(inputTools);
    if (inputReviewReady(flow)) choices.append(renderInputReview("입력 내용 확인"));
    if (picker && visual.length) choices.append(renderWorkflowPicker(visual, picker.selection));
    else if (visual.length) choices.append(renderCardOptions(visual, flow.selection));
    if (flow.bookingReview?.length) {
      choices.append(bookingReviewCard(flow.bookingReview));
    }
    if (plain.length) {
      const actionMenu = phaseOne ? flow.screen?.actionMenu : null;
      const list = element("div", actionMenu ? "action-list action-list--navigation" : "action-list");
      if (actionMenu) {
        list.setAttribute("role", "group");
        list.setAttribute("aria-label", "결제정보 관련 메뉴");
      }
      const isResult = ["result", "closed"].includes(flow.screen?.kind);
      const primary = plain.find(({ label, requiresFields }) => (!isResult || requiresFields)
        && /^(?:다음|계속|확인)(?: 단계)?$|(?:요청|접수|예약|납부|결제|발송|발급|변경|저장|인증 확인|전자서명 확인)$/u.test(label)
        && !/조회|다른|다시|내역|방법|없이|나중|유지|보기/u.test(label));
      for (const action of plain) {
        const calendar = flow.scheduleCalendar;
        const disabled = action.disabled || action.id === calendar?.requestId && !calendar.selected;
        const option = action.id === calendar?.moreActionId
          ? calendarTrigger(flow, picker?.selection, action.label)
          : actionButton({ ...action, primary: action === primary, disabled });
        if (actionMenu) {
          const mark = icon(actionMenu[action.label] ?? "arrow");
          const chevron = guideIcon("next");
          mark.classList.add("action-menu-icon");
          chevron.classList.add("action-menu-chevron");
          option.prepend(mark);
          option.append(chevron);
        }
        list.append(option);
      }
      choices.append(list);
    }
    if (flow.scheduleCalendar && !flow.scheduleCalendar.moreActionId) {
      choices.append(calendarTrigger(flow, picker?.selection, "달력 보기"));
    }
    choices.addEventListener("click", (event) => {
      const option = event.target.closest("[data-action]");
      const action = actions.find((item) => item.id === option?.dataset.action);
      if (!action || action.disabled) return;
      if (option.tagName === "A") {
        setTimeout(() => {
          if (option.isConnected) applyWorkflowAction(action);
        }, 0);
      } else {
        applyWorkflowAction(action);
      }
    });
    if (choices.childElementCount) controls.append(choices);

    if (flow.screen?.kind === "internal-only" && flow.detail) {
      const extras = element("div", "workflow-tools");
      extras.append(element("p", "", flow.detail));
      controls.append(extras);
    }
  }

  function renderControls(flow, picker) {
    clearTimeout(smsClockTimer);
    controls.replaceChildren();
    if (flow?.smsApplicant && (flow.smsApplicant.stage !== "intake" || inputReviewReady(flow))) {
      const workflow = element("div", "controls");
      workflow.append(renderSmsApplicant(flow));
      controls.append(workflow);
      return;
    }
    smsConsentDraft = null;
    if (flow) {
      renderWorkflow(flow, picker);
      return;
    }
    if (!offer || activeRequest || failedRequest) return;
    const action = button(offer.displayTitle + " 계속하기", "action");
    action.addEventListener("click", () => startWorkflow(offer));
    const tools = element("div", "workflow-tools");
    tools.append(action);
    controls.append(tools);
  }

  function applyWorkflowAction(action, automatic = false) {
    const progress = inputProgress;
    if (!inputActionAvailable(action)) {
      composerEntry().focus({ preventScroll: true });
      return;
    }
    const next = engine.choose(action.id, progress?.values ?? {}, { echo: !automatic });
    finishWorkflowAction(next, progress, action.requiresFields);
  }

  function finishWorkflowAction(next, progress = null, submitted = false) {
    const length = Math.max(0, next.messages.length - 1);
    inputMessages = inputMessages.filter((item) => item.after <= length);
    const failures = next.screen === progress?.screen ? next.fields.filter((field) => field.error) : [];
    if (failures.length && progress) {
      for (const field of failures) delete progress.values[field.id];
      promptForField(failures[0].error);
    } else if (next.screen !== progress?.screen || (submitted && !pendingField())) {
      inputProgress = null;
    }
    update({ focus: true });
  }

  function inputValue(field, text) {
    if (field.type !== "date") return text;
    const date = /^(\d{4})(?:\s*년\s*|[.\/-])(\d{1,2})(?:\s*월\s*|[.\/-])(\d{1,2})\s*일?$/.exec(text);
    return date ? `${date[1]}-${date[2].padStart(2, "0")}-${date[3].padStart(2, "0")}` : text;
  }

  function captureInput(text) {
    const field = pendingField();
    if (!field) return;
    const value = inputValue(field, String(text ?? "").trim());
    const error = engine.validateFieldValue(field.id, value, undefined, inputProgress.values);
    if (error) {
      promptForField(error);
      update({ focus: true });
      return;
    }
    inputProgress.values[field.id] = value;
    addInputMessage("user", inputEcho(field, value));
    if (pendingField()) {
      promptForField();
      update({ focus: true });
      return;
    }
    const flow = engine.getState();
    const automatic = flow.actions.find((action) => action.id === flow.inputSubmitActionId);
    if (automatic) {
      applyWorkflowAction(automatic, true);
      return;
    }
    const next = singleFieldAction(flow.actions);
    const instruction = next
      ? `입력하신 내용을 확인해 주세요. 맞으면 ‘${next.label}’ 버튼을 눌러 주세요.`
      : "입력하신 내용을 확인해 주세요.";
    addInputMessage("bot", instruction);
    update({ focus: true });
  }

  function resizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(136, Math.max(25, input.scrollHeight)) + "px";
    const editor = composerEntry();
    sendButton.disabled = editor.disabled || Boolean(activeRequest) || !editor.value.trim();
  }

  function update({ focus = false, scroll = true } = {}) {
    const flow = demoMode || workflow ? engine.getState() : null;
    const headerStatus = {
      "$chatHandoffReview": "상담 연결 요청 확인",
      "$callbackReview": "전화 상담 요청 확인",
    }[flow?.screen?.id] || "온라인 · 챗봇 상담";
    if (assistantStatus.textContent !== headerStatus) assistantStatus.textContent = headerStatus;
    if (flow?.verification?.code !== revealedCode) revealedCode = null;
    syncInputProgress(flow);
    const messages = getRows();
    const picker = describeWorkflowPicker(flow);
    if (picker?.used.size && messages.at(-1)?.items) {
      const last = messages.at(-1);
      messages[messages.length - 1] = { ...last, items: last.items.filter((item) => !picker.used.has(item)) };
    }
    const empty = !messages.length;
    app.classList.toggle("is-empty", empty);
    byId("welcome").hidden = !empty;
    byId("starters").hidden = !empty;
    renderLog(messages);
    renderControls(flow, picker);
    syncScheduleSheet(flow, picker?.selection);
    renderStatus();
    syncCatalogSelection(flow);

    const field = pendingField();
    const editor = composerEntry();
    const progressive = Boolean(inputProgress);
    const blocked = !progressive && Boolean(flow?.inputDisabled || flow?.secure);
    const privateEntry = editor === secureInput;
    form.hidden = blocked;
    byId("secure-message").hidden = !blocked;
    byId("secure-message").querySelector("span").textContent = flow?.screen?.kind === "internal-only"
      ? "이 업무의 고객 채팅 절차는 검토 중이에요."
      : flow?.screen?.kind === "closed" ? "상단의 초기화 버튼으로 새 대화를 시작할 수 있어요." : "대화 안의 안내에 따라 계속해 주세요.";
    input.hidden = privateEntry;
    secureInput.hidden = !privateEntry;
    const ready = progressive && !field;
    input.disabled = blocked || ready || privateEntry;
    secureInput.disabled = !privateEntry;
    secureInput.inputMode = field?.inputMode || "";
    input.inputMode = privateEntry ? "" : field?.inputMode || "";
    inputLabel.htmlFor = editor.id;
    inputLabel.textContent = field ? fieldCaption(field) + " 입력" : "질문 입력";
    input.maxLength = field ? 250 : 1500;
    const hint = field?.placeholder;
    editor.placeholder = field
      ? field.type === "date" ? "YYYY-MM-DD" : hint && !/예[:시]|example\.com|0000-0000/.test(hint) ? hint : fieldCaption(field) + " 입력"
      : ready ? "입력 내용을 확인해 주세요."
        : empty ? "궁금한 내용을 입력해 주세요." : (flow?.screen?.placeholder || "이어서 질문해 보세요");
    if (privateEntry && secureInputHint.textContent !== editor.placeholder) {
      secureInputHint.replaceChildren();
      appendGuidanceText(secureInputHint, editor.placeholder);
    }
    resizeInput();
    if (focus && !scheduleSheet.open) {
      const pickerHeading = controls.querySelector("#workflow-picker-title");
      const activeAction = controls.querySelector(".action.primary:not(:disabled)")
        || controls.querySelector(".action:not(:disabled), button:not(:disabled)");
      const target = pickerHeading || (blocked || ready ? activeAction || byId("new-chat") : editor);
      target?.focus({ preventScroll: true });
    }
    if (scroll) requestAnimationFrame(() => {
      chatScroll.scrollTop = empty ? 0 : chatScroll.scrollHeight;
    });
  }

  function clearWorkflowDraft() {
    inputProgress = null;
    revealedCode = null;
    input.value = "";
    secureInput.value = "";
  }

  function archiveWorkflow() {
    if (!workflow) return false;
    lastScenario = engine.getState().scenario?.no ?? lastScenario;
    liveRows.push(...getEngineRows());
    engine.reset({ preserveIdentity: true });
    inputMessages = [];
    clearWorkflowDraft();
    workflow = false;
    return true;
  }

  function startWorkflow(scenario, fromMenu = false) {
    if (!scenario || activeRequest) return;
    setDrawer(false, false);
    if (demoMode) {
      clearWorkflowDraft();
      engine.start(scenario.no);
    } else {
      if (!archiveWorkflow()) clearWorkflowDraft();
      workflow = true;
      lastScenario = scenario.no;
      engine.start(scenario.no);
      if (fromMenu && scenario.no !== 50) liveRows.push({ role: "user", text: scenario.displayTitle });
      offer = null;
      failedRequest = null;
    }
    update({ focus: true });
  }

  function clearConversation({ preserveIdentity = false } = {}) {
    if (activeRequest) {
      clearTimeout(activeRequest.timer);
      activeRequest.controller.abort();
      activeRequest = null;
    }
    liveRows = [];
    apiHistory = [];
    workflow = false;
    offer = null;
    failedRequest = null;
    lastScenario = null;
    inputMessages = [];
    clearWorkflowDraft();
    if (preserveIdentity) engine.reset({ preserveIdentity: true });
    else engine.reset();
  }

  function errorMessage(data) {
    return typeof data?.error === "string" && /[가-힣]/.test(data.error) && data.error.length <= 160
      ? data.error
      : "AI 응답을 받아오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }

  async function requestReply(message, retry = false) {
    if (activeRequest || demoMode) return;
    archiveWorkflow();
    if (!retry) liveRows.push({ role: "user", text: message });
    offer = null;
    failedRequest = null;
    const scopeReply = window.SKIXChat.corporateReply(message) || window.SKIXChat.inboundReviewReply(message);
    if (scopeReply) {
      liveRows.push({ role: "bot", text: scopeReply });
      apiHistory = [];
      lastScenario = null;
      update({ focus: true });
      return;
    }
    const controller = new AbortController();
    const request = { controller, timer: setTimeout(() => controller.abort(), timeoutMs) };
    activeRequest = request;
    update();
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ message, history: apiHistory.slice(-12), scenario: lastScenario ?? undefined })
      });
      const data = await response.json().catch(() => null);
      if (activeRequest !== request) return;
      if (!response.ok || typeof data?.reply !== "string" || !data.reply.trim()) {
        failedRequest = { message, error: errorMessage(data) };
      } else {
        const reply = data.reply.trim();
        liveRows.push({ role: "bot", text: reply, source: "api" });
        apiHistory.push({ role: "user", content: message }, { role: "assistant", content: reply });
        apiHistory = apiHistory.slice(-12);
        const suggested = scenarios.get(Number(data.scenarioId));
        offer = suggested?.screens[0]?.kind === "internal-only" ? null : suggested ?? null;
        lastScenario = offer?.no ?? lastScenario;
      }
    } catch (error) {
      if (activeRequest !== request) return;
      failedRequest = {
        message,
        error: error.name === "AbortError"
          ? "응답 시간이 길어지고 있어요. 다시 시도해 주세요."
          : "AI에 연결하지 못했어요. 다시 시도해 주세요."
      };
    } finally {
      clearTimeout(request.timer);
      if (activeRequest === request) {
        activeRequest = null;
        if (offer?.no === 6) startWorkflow(offer);
        else update();
      }
    }
  }

  function send(message) {
    const text = String(message ?? "").trim();
    if (!text || activeRequest) return;
    composerEntry().value = "";
    if (inputProgress) {
      captureInput(text);
    } else if (demoMode) {
      engine.submit(text);
      update({ focus: true });
    } else {
      requestReply(text);
      input.focus({ preventScroll: true });
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const editor = composerEntry();
    if (!editor.disabled) send(editor.value);
  });
  form.addEventListener("input", resizeInput);
  form.addEventListener("keydown", (event) => {
    if (event.target !== composerEntry()) return;
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!sendButton.disabled) form.requestSubmit();
  });
  byId("starters").addEventListener("click", (event) => {
    const starter = event.target.closest("[data-question]");
    if (starter) send(starter.dataset.question);
  });
  byId("new-chat").addEventListener("click", () => {
    clearConversation();
    openPhases.clear();
    openPhases.add(defaultCatalogPhase);
    catalogSearch.value = "";
    catalogList.scrollTop = 0;
    renderCatalog();
    setDrawer(mobileCatalog.matches, false);
    update({ focus: !drawerOpen });
  });
  byId("schedule-sheet-close").addEventListener("click", () => closeScheduleSheet(true));
  scheduleSheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeScheduleSheet(true);
  });
  scheduleSheet.addEventListener("click", (event) => {
    if (event.target === scheduleSheet) closeScheduleSheet(true);
  });
  scheduleSheet.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusable = [...scheduleSheet.querySelectorAll("button:not(:disabled)")]
      .filter((item) => item.getClientRects().length);
    const active = document.activeElement;
    const edge = event.shiftKey ? focusable[0] : focusable.at(-1);
    if (!focusable.includes(active) || active === edge) {
      event.preventDefault();
      (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
    }
  });

  catalogToggle.addEventListener("click", () => setDrawer(!drawerOpen));
  catalogClose.addEventListener("click", () => setDrawer(false));
  catalogBackdrop.addEventListener("click", () => setDrawer(false));
  mobileCatalog.addEventListener("change", () => setDrawer(app.classList.contains("is-empty"), false));
  catalogAll.addEventListener("click", () => {
    const collapse = !catalogSearch.value.trim() && openPhases.size === catalogPhases.length;
    openPhases.clear();
    if (!collapse) for (const { id } of catalogPhases) openPhases.add(id);
    catalogSearch.value = "";
    catalogList.scrollTop = 0;
    renderCatalog();
  });
  catalogSearch.addEventListener("input", () => {
    catalogList.scrollTop = 0;
    renderCatalog();
  });
  catalogSearch.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const [match] = engine.find(catalogSearch.value.trim());
    if (match) {
      event.preventDefault();
      catalogList.querySelector(`[data-scenario="${match.no}"]:not(:disabled)`)?.focus();
    }
  });
  catalogPhaseButtons.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-phase]");
    if (!toggle) return;
    const id = Number(toggle.dataset.phase);
    catalogSearch.value = "";
    openPhases.add(id);
    renderCatalog(id);
    if (event.detail === 0) {
      byId(`catalog-phase-${id}`).querySelector("[data-scenario]:not(:disabled)")?.focus({ preventScroll: true });
    }
  });
  catalogList.addEventListener("click", (event) => {
    const collapse = event.target.closest("[data-collapse-phase]");
    if (collapse) {
      const id = Number(collapse.dataset.collapsePhase);
      openPhases.delete(id);
      renderCatalog(id);
      return;
    }
    const item = event.target.closest("[data-scenario]");
    if (item) startWorkflow(scenarios.get(Number(item.dataset.scenario)), true);
  });
  document.addEventListener("keydown", (event) => {
    if (!drawerOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setDrawer(false);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...catalog.querySelectorAll("button:not(:disabled), input, a[href]")]
      .filter((item) => item.getClientRects().length);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first) return;
    const active = document.activeElement;
    if (!catalog.contains(active) || (event.shiftKey ? active === first : active === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });

  if (editionPhase) {
    catalogAll.hidden = true;
    catalogPhaseButtons.hidden = true;
    byId("catalog-title").textContent = catalogPhases[0].label + " 상담 메뉴";
  }
  renderCatalog();
  const scenarioParam = editionPhase ? new URLSearchParams(location.search).get("scenario") : null;
  const linkedScenario = /^\d{1,2}$/.test(scenarioParam ?? "") ? scenarios.get(Number(scenarioParam)) : null;
  if (linkedScenario) {
    startWorkflow(linkedScenario);
  } else {
    setDrawer(mobileCatalog.matches, false);
    update();
  }
})();
