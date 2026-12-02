(function (root) {
  "use strict";

  const text = (value) => typeof value === "string" ? value.trim() : "";
  const normalize = (value) => text(value).normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  const intakeKeys = new Set(["chat-bot-entry", "chat-customer-ask", "chatbot-intent"]);
  const customerDecision = new Set(["41:want", "42:consent"]);
  const profileLabels = /^(개인\s*사업자|개인|법인\s*사업자|법인|사업자)(?:\s+(정보|항목|확인))?$/u;
  const fieldHeading = /^(확인|입력|조회|수집|신청|변경)(?:\s*항목)?$|^필수 항목$/u;
  const operationsOnlyField = /^(OASYS|운영 화면|시스템 화면|화면 위치|업무 코드|전산 화면)/u;
  const channelFields = /^(알림톡|이메일|팩스|FAX)$/iu;
  const labelAlias = new Map([["fax", "팩스"], ["청구또는청구상세", "청구청구상세"]]);

  function fieldRows(items) {
    return (Array.isArray(items) ? items : [])
      .map((item) => Array.isArray(item) ? [text(item[0]), text(item[1])] : [text(item), ""])
      .filter(([label]) => label);
  }

  function sourceDescription(node) {
    return [text(node.message), ...fieldRows(node.items).map(([label, detail]) => detail ? label + " · " + detail : label), text(node.note)]
      .filter(Boolean).join("\n");
  }

  function edgeCaption(edge, fallBack) {
    return [...new Set([text(edge.label), text(edge.condition)].filter(Boolean))].join("\n") || fallBack;
  }

  function namesFor(edge) {
    const branches = Array.isArray(edge.branches) ? edge.branches : [];
    return [edge.label, ...branches.map((pair) => Array.isArray(pair) ? pair[0] : pair?.label)]
      .map(normalize).filter(Boolean).map((label) => labelAlias.get(label) || label);
  }

  function findButtonEdge(edges, label, target) {
    const key = normalize(label);
    const candidates = edges.filter((edge) => edge.to === target);
    const matched = candidates.find((edge) => namesFor(edge).includes(labelAlias.get(key) || key));
    return matched ?? candidates[0];
  }

  function profileFor(label) {
    if (/법인/u.test(label)) return "법인";
    if (/개인사업자/u.test(label) && !/개인\s*[\/·]/u.test(label)) return "개인사업자";
    if (/^개인(?:\s|$)/u.test(label) && !/개인사업자/u.test(label)) return "개인";
    return "";
  }

  function splitDetail(detail) {
    if (/(?:팩스|FAX) 번호 각각$/iu.test(detail)) return detail.split(/와\s+/u).map((part) => part.replace(/\s+각각$/u, ""));
    const parts = detail.split(/[,，·ㆍ]\s*/u).map(text).filter(Boolean);
    return parts.length > 1 && parts.length <= 7 && parts.every((part) => part.length <= 24 && !/또는|등의|가능/u.test(part))
      ? parts : [detail];
  }

  function inputFields(node, profile, lastChoice) {
    const items = fieldRows(node.items).filter(([label]) => !operationsOnlyField.test(label));
    const alternatives = items.length > 1 && items.every(([label]) => profileLabels.test(label));
    const profileItems = alternatives && profile ? items.filter(([label]) => label.includes(profile)
      && (profile !== "개인" || !label.includes("사업자"))) : [];
    const channel = labelAlias.get(normalize(lastChoice)) || normalize(lastChoice);
    const channelItems = items.length > 1 && items.every(([label]) => channelFields.test(label))
      ? items.filter(([label]) => (labelAlias.get(normalize(label)) || normalize(label)) === channel) : [];
    const selected = profileItems.length ? profileItems : channelItems.length ? channelItems : items;
    const fields = selected.flatMap(([label, detail]) => {
      const optional = (alternatives && !profileItems.length) || /선택\s*(사항|입력)|선택 입력/u.test(label);
      if (/^From\s*[~～~-]\s*To$/iu.test(detail)) {
        return [{ label: "조회 시작일", type: "date" }, { label: "조회 종료일", type: "date" }];
      }
      if (channelItems.length && /비활성화/u.test(detail)) {
        return [{ label: "등록 휴대폰 번호로 발송 신청", confirm: true }];
      }
      if (detail && (fieldHeading.test(label) || profileItems.length || channelItems.length)) {
        return splitDetail(detail).map((part) => ({ label: part, ...(optional ? { optional: true } : {}) }));
      }
      return [{ label, ...(detail && detail !== label ? { placeholder: detail } : {}), ...(optional ? { optional: true } : {}) }];
    });
    return (fields.length ? fields : [{ label: node.title }]).map((field, index) => ({ id: "field-" + (index + 1), ...field }));
  }

  class SKMagicDrawioChat {
    #graphs = new Map();
    #scenario = null;
    #graph = null;
    #transcript = [];
    #stage = null;
    #actions = new Map();
    #seq = 0;
    #pending = null;
    #operator = false;
    #profile = "";
    #lastChoice = "";

    constructor(data) {
      if (!data || !Array.isArray(data.scenarios)) throw new TypeError("Expected Draw.io scenario data.");
      for (const scenario of data.scenarios) {
        const no = Number(scenario.no);
        const nodes = new Map(scenario.nodes.map((node) => [node.key, node]));
        const routes = new Map();
        for (const edge of scenario.edges) {
          if (!routes.has(edge.from)) routes.set(edge.from, []);
          routes.get(edge.from).push(edge);
        }
        this.#graphs.set(no, { scenario, nodes, routes });
      }
    }

    start(no) {
      const graph = this.#graphs.get(Number(no));
      if (!graph) {
        this.#setStage("source-gap", "시나리오를 찾지 못했습니다.", "목록에서 업무를 다시 선택해 주세요.");
        return this.snapshot();
      }
      this.#transcript = [];
      this.#open(graph);
      return this.snapshot();
    }

    snapshot() {
      const stage = this.#stage;
      return {
        scenario: this.#scenario,
        transcript: this.#transcript.map((turn) => ({ ...turn, ...(turn.items ? { items: turn.items.map((pair) => [...pair]) } : {}) })),
        stage: stage ? {
          ...stage,
          ...(stage.actions ? { actions: stage.actions.map((action) => ({ ...action })) } : {}),
          ...(stage.fields ? { fields: stage.fields.map((field) => ({ ...field })) } : {})
        } : null
      };
    }

    select(id) {
      this.#actions.get(id)?.();
      return this.snapshot();
    }

    submit(values) {
      if (this.#stage?.kind !== "input" || !this.#pending) return this.snapshot();
      const fields = this.#stage.fields;
      const supplied = typeof values === "string" && fields.length === 1 ? { [fields[0].id]: values } : values;
      const filled = (field) => Boolean(text(supplied && Object.hasOwn(supplied, field.id) ? supplied[field.id] : ""));
      if (!fields.some(filled) || fields.some((field) => !field.optional && !filled(field))) {
        this.#stage = { ...this.#stage, text: "필수 항목을 입력해 주세요." };
        return this.snapshot();
      }
      const { node, edges } = this.#pending;
      this.#pending = null;
      this.#transcript.push({ type: "user", text: "확인 정보를 입력했습니다." });
      if (edges.length === 1) this.#follow(edges[0]);
      else if (edges.length > 1) this.#offer(node, edges, "condition");
      else this.#sourceGap(node);
      return this.snapshot();
    }

    #open(graph) {
      this.#graph = graph;
      this.#scenario = graph.scenario;
      this.#profile = "";
      this.#lastChoice = "";
      this.#operator = Number(this.#scenario.no) === 50;
      this.#pending = null;
      if (this.#operator) {
        this.#setStage("review", "아웃바운드 상담 흐름", "상담사가 발신한 뒤 계약 심사를 확인하는 운영 검토 경로입니다.", [
          { label: "아웃바운드 경로 검토", run: () => this.#walk(this.#scenario.entry) }
        ]);
      } else {
        this.#walk(this.#scenario.entry);
      }
    }

    #setStage(kind, title, body, routes = [], details = {}) {
      this.#actions.clear();
      const actions = routes.map(({ label, run }) => {
        const id = "next-" + ++this.#seq;
        this.#actions.set(id, run);
        return { id, label };
      });
      this.#stage = { kind, title, ...(body ? { text: body } : {}), ...(actions.length ? { actions } : {}), ...details };
    }

    #walk(first) {
      const seen = new Set();
      let key = first;
      while (key && !seen.has(key)) {
        seen.add(key);
        const node = this.#graph.nodes.get(key);
        if (!node) {
          this.#sourceGap({ title: "다음 단계" });
          return;
        }
        const edges = this.#graph.routes.get(key) || [];
        if (this.#operator) {
          if (edges.length) this.#offer(node, edges, "condition", sourceDescription(node));
          else this.#finishNode(node);
          return;
        }

        const generatedIntake = intakeKeys.has(key) || /^사용자 문의(?:\s|$)/u.test(node.title);
        const message = text(node.message);
        const items = fieldRows(node.items);
        const hasKnownButtons = Object.keys(node.buttons || {}).length > 0;
        if (!generatedIntake && (node.role === "result" || message || items.length && node.role === "choice")
          && node.role !== "operation" && !(node.role === "result" && / 진입$/u.test(node.title) && !message && !items.length)) {
          this.#transcript.push({ type: "bot", title: node.title, ...(message ? { text: message } : {}), ...(items.length ? { items } : {}) });
        }

        if (!generatedIntake && node.role === "input") {
          const fields = inputFields(node, this.#profile, this.#lastChoice);
          if (fields.length === 1 && fields[0].confirm && edges.length === 1) {
            this.#setStage("choices", node.title, "계약자 등록 휴대폰 번호를 사용합니다.", [
              { label: fields[0].label, run: () => this.#follow(edges[0]) }
            ]);
          } else {
            this.#pending = { node, edges };
            this.#setStage("input", node.title, "", [], { fields });
          }
          return;
        }
        if (edges.length && (hasKnownButtons || node.role === "choice" || customerDecision.has(Number(this.#scenario.no) + ":" + key))) {
          this.#offer(node, edges, node.lane === "system" ? "condition" : "choices");
          return;
        }
        if (edges.length && (node.role === "decision" || edges.length > 1)) {
          this.#offer(node, edges, "condition", sourceDescription(node));
          return;
        }
        if (!edges.length) {
          this.#finishNode(node);
          return;
        }
        const next = edges[0];
        if (next.review || /^[@#]/u.test(next.to)) {
          this.#follow(next);
          return;
        }
        key = next.to;
      }
      this.#sourceGap({ title: "다음 단계", note: "설계에서 같은 자동 단계가 반복됩니다." });
    }

    #offer(node, edges, kind, details) {
      const buttons = Object.entries(node.buttons || {});
      const mapped = buttons.map(([label, target]) => ({ label, edge: findButtonEdge(edges, label, target) }))
        .filter(({ edge }) => edge);
      const handled = new Set(mapped.map(({ edge }) => edge));
      const available = [...mapped, ...edges.filter((edge) => !handled.has(edge)).map((edge) => ({
        label: edgeCaption(edge, this.#targetName(edge.to)), edge
      }))];
      const duplicate = new Set(available.filter(({ label }, i) => available.findIndex((item) => item.label === label) !== i)
        .map(({ label }) => label));
      this.#setStage(kind, node.title, details || text(node.note), available.map(({ label, edge }) => ({
        label: duplicate.has(label) ? label + " → " + this.#targetName(edge.to) : label,
        run: () => {
          if (kind === "choices") {
            this.#lastChoice = label;
            this.#transcript.push({ type: "user", text: label });
          }
          if (kind === "condition") this.#profile = profileFor(label) || this.#profile;
          this.#follow(edge);
        }
      })));
    }

    #targetName(target) {
      if (target === "#END") return "추가 문의 및 상담 종료";
      if (target === "#HAND") return "상담사 연결";
      if (target.startsWith("@")) return this.#graphs.get(Number(target.slice(1)))?.scenario.title || "관련 업무 이동";
      return this.#graph.nodes.get(target)?.title || "계속";
    }

    #follow(edge) {
      if (edge.review) {
        this.#setStage("review", "원본 확인 필요", text(edge.condition) || "설계서에 별도 검토 표시가 있습니다.", [
          { label: "검토 경로 보기", run: () => this.#target(edge.to) }
        ]);
      } else {
        this.#target(edge.to);
      }
    }

    #target(target) {
      if (target === "#END") {
        this.#end();
      } else if (target === "#HAND") {
        this.#setStage("handoff", "상담사 연결", "상담사 연결 방법을 확인할 수 있습니다.", [
          { label: "상담사 연결", run: () => this.#agentAvailability() }
        ]);
      } else if (target.startsWith("@")) {
        const no = Number(target.slice(1));
        if (this.#graphs.has(no)) this.#open(this.#graphs.get(no));
        else this.#setStage("external", "관련 업무로 이동", "1차 챗봇에서 이어서 확인할 수 있습니다.", [], { target: no });
      } else if (target.startsWith("#")) {
        this.#sourceGap({ title: "공통 업무", note: "연결된 공통 업무의 다음 화면을 확인할 수 없습니다." });
      } else {
        this.#walk(target);
      }
    }

    #end() {
      this.#setStage("end", "추가 문의 및 상담 종료", "다른 문의가 있으신가요?", [
        { label: "다른 문의", run: () => {
          this.#scenario = null;
          this.#graph = null;
          this.#pending = null;
          this.#actions.clear();
          this.#stage = null;
        } },
        { label: "상담 종료", run: () => this.#setStage("end", "상담 종료", "상담을 종료했습니다.") }
      ]);
    }

    #finishNode(node) {
      const description = sourceDescription(node);
      if (/미표기|미기재|특정되지 않은|고객 문구는.+없음|후속 확인 필요/u.test(node.title + " " + description)) {
        this.#sourceGap(node);
      } else if (this.#operator && /원본 흐름이 끝난다/u.test(description)) {
        this.#setStage("end", node.title, description);
      } else if (node.role === "terminal" && /이관|전달 지점| Pro$/u.test(node.title)) {
        this.#setStage("handoff", node.title, description || "설계서의 담당 업무로 이관하는 경로입니다.");
      } else if (node.role === "terminal" || /종료$/u.test(node.title) || /운영 흐름은.+끝난다/u.test(description)) {
        this.#setStage("end", node.title, this.#operator ? description : text(node.message));
      } else {
        this.#sourceGap(node);
      }
    }

    #sourceGap(node) {
      this.#setStage("source-gap", node.title, [sourceDescription(node), "설계서에서 다음 처리 경로를 확인할 수 없습니다."].filter(Boolean).join("\n"));
    }

    #agentAvailability() {
      this.#setStage("condition", "상담사 연결 운영시간", "운영시간 여부에 따른 설계 경로를 확인합니다.", [
        { label: "운영시간 내", run: () => this.#setStage("handoff", "해피톡 상담", "해피톡 상담으로 연결하는 경로입니다.") },
        { label: "운영시간 외", run: () => this.#setStage("handoff", "운영시간 외 상담 안내", "운영시간 외에는 다음 방법을 안내합니다.", [
          { label: "서비스 접수", run: () => this.#setStage("external", "서비스 접수로 이동", "1차 서비스 접수에서 이어서 확인할 수 있습니다.", [], { target: 12 }) },
          { label: "상담사 전화 예약", run: () => this.#setStage("handoff", "상담사 전화 예약", "상담사 전화 예약을 안내하는 경로입니다.") }
        ]) }
      ]);
    }
  }

  if (root) root.SKMagicDrawioChat = SKMagicDrawioChat;
  if (typeof module === "object" && module.exports) module.exports = SKMagicDrawioChat;
})(typeof window === "object" ? window : null);
