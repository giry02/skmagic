(() => {
  "use strict";

  const choice = (message, actions) => ({ kind: "choice", message, actions });
  const input = (message, fields, action, target) => ({ kind: "input", message, fields, actions: [[action, target]] });
  const lookup = (message, fields, action, target) => ({ ...input(message, fields, action, target), lookupOnSubmit: true });
  const result = (message, items = [], actions = []) => ({ kind: "result", message, items, actions, demo: true });
  const handoff = (message, actions = [["상담 요청", "$handoff"]]) => ({ kind: "handoff", message, actions, demo: true });
  const detail = (title, detail) => ({ title, detail });
  const closeConsultation = { actions: [["다른 문의", "$menu"], ["상담 종료", "$finish"]] };
  const byPass = (target, failure) => ({
    ...choice("계약 정보를 볼 수 있도록 PASS 본인인증을 진행해 주세요.", [["PASS 본인인증", target]]),
    auth: { failure }
  });

  const contract = ["contract"];
  const resolved = (fallback, rules = []) => ({ resolve: { default: fallback, rules } });
  const contractCase = (target, suffix) => ({ target, fields: ["계약 또는 제품명"], match: "^SK-261125-" + suffix + "$" });
  const seoulDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [seoulYear, seoulMonth, seoulDay] = seoulDate.split("-").map(Number);
  const recipient = ["name", "phone", "address"];
  const cancellation = [{ label: "취소 사유", placeholder: "취소하는 이유를 짧게 입력해 주세요", type: "text", sample: "일정 변경" }];
  const cancellationPending = detail("처리 상태", "담당자 확인 필요");
  const withdrawal = [
    { label: "해약취소 사유", placeholder: "해약 신청을 철회하는 이유", type: "text", sample: "계약을 계속 이용하고 싶어요" },
    { label: "취소 상세내용", placeholder: "담당자가 추가로 알아야 할 내용", type: "text", sample: "기존 계약 조건 유지 요청", required: false }
  ];
  const bank = { label: "은행", placeholder: "은행명 입력", type: "text", sample: "KB국민은행" };
  const account = { label: "계좌번호", placeholder: "숫자만 입력", type: "password", sample: "000000001234" };
  const approvedCashReceipt = [
    detail("발행일", "2026년 11월 25일"), detail("거래 상태", "승인"),
    detail("승인번호", "••••1234"), detail("결제액", "29,900원")
  ];
  const oneTimeReceiptContract = detail("대상 계약", "SK-••••-5065");
  const refundRegistrationTiming = detail("등록 시각 기준", "목요일 정오~월요일 정오 등록분 화요일 · 월요일 정오~목요일 정오 등록분 금요일");
  const confirmOrder = (product, orderNumber, state, next, back = "orderSelect") => ({
    ...choice(back === "orderSelect" ? "조회된 주문이 취소하려는 주문과 일치하는지 확인해 주세요."
      : "조회된 주문이 문의하신 주문과 일치하는지 확인해 주세요.", [["이 주문이 맞아요", next], ["다른 주문 선택", back]]),
    items: [detail("제품", product), detail("주문번호", orderNumber), detail("배송 상태", state)]
  });
  const cancellableOrder = (product, model, orderNumber, state, next) => {
    const screen = confirmOrder(product, orderNumber, state, next);
    screen.items = [detail("받는 분", "김○○"), detail("배송지", "서울 영등포구 문래동"), detail("제품코드", model), ...screen.items];
    if (state === "납품대기") screen.actions.splice(1, 0, ["주문 메모로 남기기", "pendingOrderMemo"]);
    return screen;
  };
  const refundConfirmation = (product, orderNumber, method, next, back) => {
    const screen = confirmOrder(product, orderNumber, "취소 완료", next, back);
    const payment = method && detail("납부 방법", method);
    const order = [...screen.items.slice(0, 2), ...(payment ? [payment] : [])];
    return { ...screen, items: [...screen.items, ...(payment ? [payment] : [])], refundOrderDetails: order };
  };
  const orderIdentity = { target: "orderSelect", fields: ["이름", "휴대폰 번호", "주소"], all: true, match: "", patterns: {
    "이름": "^김매직$", "휴대폰 번호": "^01000001234$", "주소": "^(?:서울(?:특별시)?\\s*)?영등포구\\s*문래동(?:\\s*.*)?$"
  } };
  const refundOrderIdentity = (target, suffix) => ({ ...orderIdentity, target, patterns: {
    ...orderIdentity.patterns, "휴대폰 번호": `^0100000${suffix}$`, "주소": "^(?:서울(?:특별시)?\\s*)?영등포구\\s*문래동$"
  } });
  const knownProduct = (target) => ({ target, fields: ["계약 또는 제품명"], match: "^(?:직수\\s*정수기(?:\\s*계약)?|WPU-1000)$" });
  const knownGift = (target) => ({ target, fields: ["계약 또는 제품명"], match: "^(?:직수 정수기(?: 계약)?|정수기(?: 계약)?|SK-261125-060)$" });
  const giftServiceCases = (target) => [contractCase("s2", "000"), contractCase("s7", "043"),
    contractCase(target, "061"), contractCase(target, "062"), knownGift(target)];
  const filterRefunds = [
    { contract: "053", visitPurpose: "전체 필터 교체", partsUsed: true, collectionCycle: 993 },
    { contract: "054", visitPurpose: "필터 점검", partsUsed: false, collectionCycle: null },
    { contract: "067", visitPurpose: "필터 점검", partsUsed: false, collectionCycle: 993 }
  ];
  const filterRefundRules = filterRefunds.flatMap(({ contract: suffix, visitPurpose, partsUsed, collectionCycle }) => {
    if (visitPurpose === "전체 필터 교체" && partsUsed) return [contractCase("switchCancellation", suffix)];
    return collectionCycle === 993 ? [contractCase("switchRefundVerified", suffix)] : [];
  });
  const withdrawalPayment = { month: "2026년 11월", amount: "87,500원" };
  const membershipExpiryMonth = "2026-12";
  const [membershipExpiryYear, membershipExpiryMonthNumber] = membershipExpiryMonth.split("-").map(Number);
  const membershipExpiry = detail("만료 예정월", `${membershipExpiryYear}년 ${membershipExpiryMonthNumber}월`);
  const coveredPeriod = (contractDay) => {
    const lastOfPrevious = new Date(Date.UTC(seoulYear, seoulMonth - 1, 0)).getUTCDate();
    const lastOfCurrent = new Date(Date.UTC(seoulYear, seoulMonth, 0)).getUTCDate();
    const start = new Date(Date.UTC(seoulYear, seoulMonth - 2, Math.min(contractDay, lastOfPrevious)));
    const end = new Date(Date.UTC(seoulYear, seoulMonth - 1, Math.min(contractDay, lastOfCurrent) - 1));
    const formatDay = (date) => `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일`;
    return result(`${seoulMonth}월 납부 대상 사용 기간을 확인했어요.`, [detail("계약 기준일", `매월 ${contractDay}일`), detail("사용 기간", `${formatDay(start)}~${formatDay(end)}`)]);
  };
  const paymentDay = (day, isPaid) => {
    if (seoulDay < day) return result("이번 달 정기 결제일이 아직 오지 않았어요. 결제일이 지나면 납부 여부를 확인할 수 있어요.", [detail("정기 결제일", `매월 ${day}일`)]);
    return result(isPaid ? `${seoulMonth}월 납부가 확인된 상태예요.` : `${seoulMonth}월 납부가 확인되지 않아요.`, [
      detail("정기 결제일", `매월 ${day}일`), detail("당월 납부 여부", isPaid ? "납부" : "미납")
    ], isPaid ? [] : [["미납요금 납부", "@5"], ["결제정보 변경", "@3"]]);
  };
  const arrearsCaseContract = detail("대상 계약", "SK-••••-5040");
  const arrearsCaseDay = paymentDay(20, false);
  const arrearsCaseActions = [
    ["선택한 계약 상담 요청", "$handoff"], ["다른 계약 확인", "s2"], ["뒤로", "payment20"]
  ];

  const prepaidRates = [4, 6, 8, 10, 12];
  const prepaidQuotes = Object.fromEntries(prepaidRates.slice(1).map((rate, index) => {
    const years = index + 2;
    const subtotal = 29_900 * 12 * years;
    const discounted = Math.round(subtotal * (100 - rate) / 100);
    return [`prepaidQuote${years}`, result("일반 계약의 월 구독료 29,900원을 기준으로 계산했어요.", [
      detail("선납 적용 기간", `${years}년 · ${years * 12}개월`),
      detail("할인율", `${rate}%`),
      detail("예상 선납 금액", `${discounted.toLocaleString("ko-KR")}원`)
    ], [["계속하기", "s4"], ["다른 기간 보기", "prepaidTerms"]])];
  }));

  const overlays = {
    37: {
      issueCutoffs: {
        "4대보험 완납증명서": 15, "건강·연금 완납증명서": 15,
        "국세 완납증명서": 5, "지방세 완납증명서": 5
      },
      screens: {
        s1: { actions: [
          ["4대보험 완납증명서", "documentAuthority"], ["건강·연금 완납증명서", "documentAuthority"],
          ["국세 완납증명서", "documentAuthority"], ["지방세 완납증명서", "documentAuthority"], ["사업자등록증", "documentAuthority"]
        ] },
        insuranceAvailability: choice("[증명서 기준 월] 완납증명서는 15일 이후에 발송할 수 있어요. 전월 증명서를 받아보시겠어요?", [
          ["전월분 받기", "s7"], ["다음에 요청하기", "$finish"]
        ]),
        taxAvailability: choice("[증명서 기준 월] 완납증명서는 5일 이후에 발송할 수 있어요. 전월 증명서를 받아보시겠어요?", [
          ["전월분 받기", "s7"], ["다음에 요청하기", "$finish"]
        ]),
        documentSameDayReview: choice("이번 달 증명서를 오늘 받을 수 있는지는 확인이 필요해요. 지난달 증명서를 받거나, 이번 달 발송 여부를 상담사에게 확인할 수 있어요.", [
          ["전월분 받기", "s7"], ["오늘 발송 가능 여부 확인", "$handoff"], ["다음에 요청하기", "$finish"]
        ]),
        documentBusinessSingleReview: handoff("사업자등록증을 한 번 받으려면 발송 방법을 상담사에게 확인해 주세요.", [
          ["상담사 연결", "$handoff"], ["발송 구분 다시 선택", "s5"], ["여기서 마치기", "$finish"]
        ]),
        s3: { message: "서류를 받을 계약을 확인해 주세요.", fields: contract, items: [], actions: [["계약 확인", "documentLookup"]], lookupOnSubmit: true },
        documentLookup: resolved("documentContractNotFound", [knownProduct("s5"), contractCase("s5", "048")]),
        documentContractNotFound: handoff("입력하신 계약에 발송할 서류를 확인하지 못했어요. 계약번호나 제품명을 다시 확인해 주세요.", [
          ["계약 다시 입력", "s3"], ["상담 요청 안내", "$handoff"], ["여기서 마치기", "$finish"]
        ]),
        documentAuthority: choice("개인과 개인사업자 계약은 계약자 본인이 서류를 요청할 수 있어요.", [
          ["계약자 본인", "documentAuth"], ["계약자 아님", "s4"]
        ]),
        documentAuth: byPass("s3", "s4"),
        s4: { actions: [["다시 확인", "documentAuthority"], ["상담 요청 안내", "$handoff"], ["여기서 마치기", "$finish"]] },
        s5: { actions: [["일회성", "$companyDocumentIssueWindow"], ["정기성", "s6"]] },
        s6: {
          advanceOnSubmit: true,
          fields: [{
            label: "정기 발송일", placeholder: "12~28일 중 하루 또는 말일", type: "text", sample: "15일",
            options: [...Array.from({ length: 17 }, (_, i) => `${i + 12}일`), "매월 말일"]
          }],
          actions: [["이 날짜로 계속", "s7"]]
        },
        s7: {
          ...choice("어떤 방법으로 서류를 받으시겠어요?", [
            ["이메일", "$delivery"], ["FAX", "$delivery"], ["이메일+팩스", "$delivery"]
          ]),
          fields: [], delivery: { target: "s8", useRegisteredNumber: false }
        },
        s8: { message: "서류 발송 요청 정보를 확인했어요.", items: [], actions: [["상담 요청 안내", "$handoff"], ["다른 서류 확인", "s1"], ["여기서 마치기", "$finish"]] }
      }
    },
    38: {
      screens: {
        s2: lookup("배송받으실 분의 성함, 연락처, 주소를 차례로 입력해 주세요. 주문을 찾아볼게요.", recipient, "주문 조회", "orderLookup"),
        orderLookup: resolved("orderNotFound", [orderIdentity]),
        orderSelect: {
          ...choice("취소를 요청할 주문을 선택해 주세요. 납품이 생성됐거나 출고된 주문은 설치 담당자가 확인해요.", [
            ["직수 정수기 · 구독 · 납품대기", "subscriptionOrder"], ["공기청정기 · 일시불 · 납품대기", "singleOrder"],
            ["비데 · 납품생성", "dispatchOrder"], ["식기세척기 · 출고", "shippedOrder"]
          ]),
          items: [detail("배송지", "서울 영등포구 문래동")]
        },
        subscriptionOrder: cancellableOrder("직수 정수기 · 구독", "WPU-1000", "DL-261125-001", "납품대기", "subscriptionReason"),
        singleOrder: cancellableOrder("공기청정기 · 일시불", "ACL-2000", "DL-261125-002", "납품대기", "singleReason"),
        dispatchOrder: cancellableOrder("비데", "BID-1500", "DL-261125-003", "납품생성", "s6"),
        shippedOrder: cancellableOrder("식기세척기", "DWA-3000", "DL-261125-004", "출고", "s6"),
        subscriptionReason: input("구독 주문의 취소는 묶음 상품 전체에 적용돼요. 취소 사유를 입력해 주세요.", cancellation, "구독 주문 취소 요청", "s4"),
        singleReason: input("공기청정기 일시불 주문의 취소 사유를 입력해 주세요.", cancellation, "일시불 주문 취소 요청", "s5"),
        orderNotFound: handoff("일치하는 주문을 찾지 못했어요. 주문자의 성함과 배송지를 다시 확인해 주세요.", [["주문 다시 확인", "s2"], ["상담 요청", "$handoff"]]),
        s4: { message: "직수 정수기 구독 주문의 묶음 취소 요청 내용을 확인했어요. 실제 취소 여부는 주문을 접수한 곳에서 확인할 수 있어요.",
          items: [detail("취소 요청 범위", "직수 정수기 구독 묶음 전체"), cancellationPending],
          actions: [["취소 상담 안내", "$handoff"], ["선납 환불 확인", "@46"], ["여기서 마치기", "$finish"]] },
        s5: {
          message: "공기청정기 일시불 주문의 취소 요청 내용을 확인했어요. 실제 취소 여부는 주문을 접수한 곳에서 확인할 수 있어요.",
          items: [cancellationPending],
          actions: [["취소 상담 안내", "$handoff"], ["여기서 마치기", "$finish"]]
        },
        s6: {
          message: "납품생성 또는 출고 단계의 주문은 설치 담당자가 취소 가능 여부를 확인해야 해요.",
          items: [],
          actions: [["설치 담당자 확인이 필요한 사유 입력", "dispatchReason"], ["주문 다시 선택", "orderSelect"]]
        },
        dispatchReason: { ...input("설치 담당자가 확인할 취소 사유를 입력해 주세요.", cancellation, "취소 사유 확인", "orderHandoff"), advanceOnSubmit: true },
        pendingOrderMemo: input("아래 주문은 납품대기 상태예요. 취소 요청 없이 주문에 메모로 남길 내용을 입력해 주세요.", [
          { label: "주문에 남길 내용", type: "text", placeholder: "담당자가 확인할 내용", sample: "취소 가능 여부를 확인하고 싶어요" }
        ], "메모 요청 확인", "pendingOrderMemoReview"),
        pendingOrderMemoReview: result("납품대기 주문에 남길 메모 요청을 확인했어요. 주문 상태는 그대로 유지돼요.", [
          detail("처리 구분", "주문 메모 요청")
        ], [["여기서 마치기", "$finish"], ["다른 문의", "$menu"]]),
        orderHandoff: {
          ...handoff("취소 사유를 확인했어요. 설치 담당자에게 취소 가능 여부를 문의해 주세요.", [["취소 상담 안내", "$handoff"], ["주문 다시 선택", "orderSelect"], ["다른 문의", "$menu"]]),
          items: [cancellationPending]
        }
      }
    },
    39: {
      screens: {
        s2: { fields: contract, actions: [["계약 확인", "paymentContractLookup"]], lookupOnSubmit: true },
        paymentContractLookup: resolved("s3", [knownProduct("reuse006Pass"), {
          target: "reuse006Pass", fields: ["계약 또는 제품명"], match: "^SK-261125-(?:039|04[0-57])$"
        }]),
        s4: { resolve: { rules: [contractCase("payment10", "039"), contractCase("payment20", "040"), contractCase("s5", "041"),
          contractCase("contractClosed", "042"), contractCase("schoolWaiver", "043"), {
            target: "monthlyPaymentUnavailable", fields: ["계약 또는 제품명"], match: "^SK-261125-04[457]$"
          }] },
          ...paymentDay(25, true),
          items: seoulDay < 25 ? [detail("정기 결제일", "매월 25일")]
            : [detail("정기 결제일", "매월 25일"), detail("청구 금액", "29,900원"), detail("납부 금액", "29,900원"),
              detail("납부 방법", "카드 자동납부 · 신한카드 · 끝자리 1234")] },
        monthlyPaymentUnavailable: result("선택하신 계약의 당월 납부 내역을 확인하기 어려워요.", [], [
          ["다른 계약 확인", "s2"], ["상담 요청", "$handoff"]
        ]),
        s5: { message: `${seoulMonth}월은 이 계약의 구독료 면제 프로모션이 적용되는 달이에요.`,
          items: [detail("당월 청구 금액", "0원"), detail("확인된 면제 사유", "구독료 면제 프로모션 적용 기간")] },
        s7: { ...coveredPeriod(25), resolve: { rules: [contractCase("paymentPeriod12", "039"), contractCase("paymentPeriod18", "040"),
          contractCase("contractClosed", "042")] } },
        paymentPeriod12: coveredPeriod(12),
        paymentPeriod18: coveredPeriod(18),
        payment10: { ...paymentDay(10, true), ...(seoulDay >= 10 ? {
          message: `${seoulMonth}월 납부가 확인된 상태예요. 납부 금액과 방법은 상담에서 확인하실 수 있어요.`,
          actions: [["납부 상세 문의", "$handoff"]]
        } : {}) },
        payment20: {
          ...arrearsCaseDay,
          items: [arrearsCaseContract, ...arrearsCaseDay.items, ...(seoulDay >= 20 ? [detail("미납 금액", "상담사 확인 필요")] : [])],
          actions: seoulDay >= 20 ? [["미납요금 납부", "payment20PayReview"], ["결제정보 변경", "payment20ChangeReview"], ["다른 계약 확인", "s2"]] : [["다른 계약 확인", "s2"]]
        },
        payment20PayReview: { ...handoff("이 계약의 미납 금액과 등록 수단을 확인한 뒤 납부할 수 있어요. 등록·신규 계좌나 카드, 기발급·신규 가상계좌 중 적용되는 수단은 상담사가 확인해요.", arrearsCaseActions),
          items: [arrearsCaseContract, detail("확인할 내용", "미납 금액 및 납부 방법")] },
        payment20ChangeReview: { ...handoff("이 계약의 결제정보를 바꾸려면 등록된 결제수단과 변경 가능 여부를 상담에서 먼저 확인해 주세요.", arrearsCaseActions),
          items: [arrearsCaseContract, detail("확인할 내용", "결제정보 변경")] },
        s8: { actions: [["가상계좌 입금 처리 확인", "depositConditions"], ["환불 등록·이력 문의", "@47"], ["상담 요청", "$handoff"]] },
        contractClosed: result("이 계약은 종료됐어요. 종료일 이후 정기 구독료는 청구되지 않아요.", [
          detail("계약 상태", "종료"), detail("계약 종료일", "2026년 10월 31일"), detail("당월 구독료", "0원")
        ], [["다른 계약 확인", "s2"], ["다른 문의", "$menu"]]),
        schoolWaiver: result("학교특별 계약의 방학 면제는 1월과 8월에만 적용돼요.", [
          detail("확인된 계약 조건", "방학 면제"), detail("당월 면제 여부", [1, 8].includes(seoulMonth) ? "면제 적용 · 청구 금액 0원" : "방학 면제 대상 월 아님")
        ]),
        depositConditions: resolved("depositTomorrow", [contractCase("depositCarry", "044"), contractCase("depositReturn", "042"), contractCase("@47", "047")]),
        depositTomorrow: result("오늘 추가로 결제한 금액은 다음 날부터 확인할 수 있어요.", [], [
          ["상담사 연결", "$handoff"], ["다른 문의", "$menu"]
        ]),
        depositCarry: choice("중복 입금액과 납부 귀속 월이 확인되면 다음 달 구독료에 반영을 요청할 수 있어요. 어떤 확인을 원하시나요?", [
          ["다음 달 구독료에 반영 요청", "depositCarryDecision"], ["중복 입금 내역 확인", "duplicateDepositPeriod"], ["환불 문의", "@47"]
        ]),
        depositCarryDecision: choice("중복 입금액을 다음 달 구독료에 반영하는 데 동의하시겠어요?", [
          ["다음 달 구독료에 반영 동의", "depositCarryRequest"], ["반영하지 않고 환불 확인", "duplicateDepositPeriod"]
        ]),
        depositCarryRequest: handoff("다음 달 구독료에 반영해 달라는 요청을 확인했어요. 상담사가 입금 상태와 적용 가능 여부를 확인해요."),
        duplicateDepositPeriod: choice("조회된 중복 입금 내역 중 확인할 월을 선택해 주세요.", [
          ["2026년 11월 중복 입금 선택", "duplicateDepositReview"], ["다른 납부 월 확인 요청", "$handoff"]
        ]),
        duplicateDepositReview: result("선택한 납부 월에 아래 금액이 중복 입금됐어요. 환불을 접수할 때 계약자 명의 통장과 은행·계좌번호를 확인해요.", [
          detail("대상 계약", "SK-••••-5044"), detail("환불 회차", "2026년 11월 매출분"),
          detail("중복 입금 대상 월", "2026년 11월"), detail("중복 입금액", "29,900원"), detail("환불 사유", "이중 납부"),
          detail("환불 계좌", "계약자 명의 계좌 확인 필요"),
          detail("정기 환불 기준", "전주 목요일 정오~이번 주 월요일 정오 등록분은 화요일, 이번 주 월요일 정오~목요일 정오 등록분은 금요일에 지급돼요.")
        ], [["환불 계좌 확인 상담", "$handoff"], ["다음 달 구독료에 반영 요청", "depositCarryDecision"], ["다른 문의", "$menu"]]),
        depositReturn: result("해약이 진행 중이에요. 제품 회수가 완료된 뒤 하루가 지나면 이중 결제 여부를 확인할 수 있어요.")
      }
    },
    40: {
      screens: {
        s2: { fields: contract, actions: [["계약 확인", "withdrawalLookup"]], lookupOnSubmit: true },
        s3: closeConsultation,
        withdrawalLookup: resolved("s3", [knownProduct("authWithdrawal"), {
          target: "authWithdrawal", fields: ["계약 또는 제품명"], match: "^SK-261125-(?:042|05[1-4])$"
        }]),
        authWithdrawal: byPass("withdrawalCases", "s3"),
        withdrawalCases: resolved("s5", [contractCase("s4", "042"), contractCase("cardWithdrawal", "051"), contractCase("accountWithdrawal", "052"),
          contractCase("paymentPendingWithdrawal", "053"), contractCase("cancelledWithdrawal", "054")]),
        s5: { actions: [["해약철회 진행", "withdrawalReason"], ["해약 신청 유지", "$finish"]] },
        paymentPendingWithdrawal: { ...choice("해약 정산금을 아직 납부하지 않은 상태예요. 해약철회 요청 내용을 입력하시겠어요?", [["해약철회 진행", "withdrawalReason"], ["해약 신청 유지", "$finish"]]),
          items: [detail("해약 상태", "입금대기")] },
        cancelledWithdrawal: { ...choice("이 계약에는 ‘해약요청 취소’ 상태가 확인돼요. 해약 신청 철회 확인을 요청하시겠어요?", [
          ["해약철회 진행", "withdrawalReason"], ["해약 신청 유지", "$finish"]
        ]), items: [detail("해약 상태", "해약요청 취소")] },
        withdrawalReason: input("해약 신청을 철회하는 이유를 입력해 주세요.", withdrawal, "철회 요청", "s8"),
        cardWithdrawal: choice("해약금을 카드로 납부했어요. 해약 신청을 철회하고 기존 카드 결제도 취소할까요?", [
          ["해약철회 진행", "withdrawalCardReason"], ["해약 신청 유지", "$finish"]
        ]),
        withdrawalCardReason: input("해약 신청을 철회하는 이유를 입력해 주세요.", withdrawal, "철회와 카드 취소 요청", "s6"),
        s6: { message: "해약철회와 카드 결제 취소 요청 내용을 확인했어요. 카드 취소가 처리되면 카드사 반영까지 영업일 기준 3~5일이 걸릴 수 있어요.", items: [cancellationPending],
          actions: [["취소 상담 안내", "$handoff"], ["여기서 마치기", "$finish"]] },
        accountWithdrawal: choice("해약금을 계좌로 납부했어요. 해약 신청을 철회하시겠어요?", [
          ["해약철회 진행", "withdrawalAccountReason"], ["해약 신청 유지", "$finish"]
        ]),
        withdrawalAccountReason: { ...input("해약 신청을 철회하는 이유를 입력해 주세요.", withdrawal, "철회와 환불 조건 확인", "s7"), advanceOnSubmit: true },
        s7: {
          message: "납부하신 해약 정산금은 계약자 명의의 계좌로 환불할 수 있어요. 환불을 진행하시겠어요?",
          items: [detail("납부 월", withdrawalPayment.month), detail("납부 금액", withdrawalPayment.amount)],
          actions: [["환불 진행", "withdrawalRefundPeriod"], ["진행하지 않기", "$finish"]]
        },
        withdrawalRefundPeriod: {
          ...choice("철회할 계약에 납부한 해약 정산금이에요. 확인할 납부 월을 선택해 주세요.", [
            [`${withdrawalPayment.month} 납부 건 선택`, "withdrawalRefundAmount"], ["다른 납부 월 확인 요청", "$handoff"]
          ]),
          items: [detail("납부 월", withdrawalPayment.month), detail("납부 항목", "해약 정산금"), detail("납부 금액", withdrawalPayment.amount)]
        },
        withdrawalRefundAmount: result("선택한 월에 납부하신 해약 정산금이에요. 계약자 명의 계좌 확인 후 환불할 수 있어요.", [
          detail("환불 대상 월", withdrawalPayment.month), detail("확인된 납부 금액", withdrawalPayment.amount)
        ], [["환불 계좌 확인", "refundOwnership"], ["납부 월 다시 선택", "withdrawalRefundPeriod"]]),
        refundOwnership: {
          ...choice("환불은 계약자 본인 명의 계좌로만 받을 수 있어요. 계약자 본인 명의인가요?", [
            ["계약자 본인 명의예요", "refundAccount"], ["계좌 명의를 확인할게요", "s7"], ["상담 요청 안내", "$handoff"]
          ]), items: [detail("환불 대상 월", withdrawalPayment.month), detail("확인된 납부 금액", withdrawalPayment.amount)]
        },
        refundAccount: {
          ...input("계약자 명의의 환불 계좌를 입력해 주세요.", [bank, account], "환불 요청", "refundRequest"),
          items: [detail("환불 대상 월", withdrawalPayment.month), detail("확인된 납부 금액", withdrawalPayment.amount)]
        },
        refundRequest: result("해약철회와 환불 요청 내용을 확인했어요. 해약금 수납과 계좌 명의가 확인돼야 환불 일정을 안내받을 수 있어요.", [
          cancellationPending,
          detail("환불 대상 월", withdrawalPayment.month), detail("확인된 납부 금액", withdrawalPayment.amount),
          detail("환불 유형", "선수금 · 해약철회"), detail("지급 조건", "수납 반영 · 계약자 명의 계좌 확인"),
          detail("정기 환불 기준", "목요일 정오~월요일 정오 등록분 화요일 · 월요일 정오~목요일 정오 등록분 금요일")
        ], [["환불 상담 안내", "$handoff"], ["여기서 마치기", "$finish"]]),
        s8: { message: "해약철회 요청 내용을 확인했어요. 실제 철회 상태는 담당 상담사가 확인할 수 있어요.", items: [cancellationPending],
          actions: [["철회 상담 안내", "$handoff"], ["여기서 마치기", "$finish"]] }
      }
    },
    41: {
      screens: {
        s1: {
          kind: "choice", fields: [], actions: [["제품 유형으로 찾기", "providerChoices"], ["모델명 입력", "providerModel"]]
        },
        providerModel: lookup("서비스를 받을 제품의 모델명이나 제품명을 입력해 주세요.", ["product"], "모델명 확인", "providerLookup"),
        providerLookup: resolved("providerChoices", [
          { target: "s7", fields: ["제품명 또는 모델명"], match: "EONB[ -]?450" },
          { target: "s5", fields: ["제품명 또는 모델명"], match: "필립스|philips|에스프레소" },
          { target: "s6", fields: ["제품명 또는 모델명"], match: "삼성전자|삼성|samsung" },
          { target: "s2", fields: ["제품명 또는 모델명"], match: "가스\\s*(?:레인지|렌지)|전기\\s*(?:레인지|렌지|오븐)|인덕션|하이브리드" }
        ]),
        providerChoices: choice("서비스를 요청할 제품을 선택해 주세요.", [
          ["가스·전기·인덕션 레인지 또는 전기오븐레인지", "s2"], ["전기오븐레인지 EONB450", "s7"],
          ["필립스 커피·에스프레소 머신", "s5"], ["삼성전자 제품", "s6"], ["그 외 제품", "s7"]
        ]),
        s2: {
          message: "선택하신 조리기기의 AS 상담과 접수는 경동나비엔 고객센터에서 도와드려요. 고객센터 연락처를 문자로 받으시겠어요?",
          items: [detail("서비스 담당 업체", "경동나비엔"), detail("고객센터", "1588-1144")],
          actions: [["문자로 받기", "$providerTextReview"], ["문자 필요 없음", "$finish"]],
          links: [{ label: "경동나비엔 서비스 안내", href: "https://next.kdnavien.co.kr/ko/service" }]
        },
        s4: {
          ...closeConsultation,
          message: "경동나비엔 고객센터 연락처의 문자 발송 요청 내용을 확인했어요. 실제 발송은 운영 환경에서 진행돼요.",
          items: [detail("서비스 담당 업체", "경동나비엔"), detail("안내 연락처", "1588-1144"),
            detail("받는 방법", "SMS"), detail("받는 번호", "[마스킹된 수신처]"), detail("처리 상태", "발송 요청 내용 확인")]
        },
        s5: {
          ...closeConsultation,
          message: "필립스 커피머신과 에스프레소 머신의 AS는 필립스 고객센터에 문의해 주세요.",
          items: [detail("서비스 담당 업체", "필립스"), detail("고객센터", "1661-0083")],
          links: [{ label: "필립스 제품 지원", href: "https://www.home.id/ko-KR/support" }]
        },
        s6: {
          ...closeConsultation,
          message: "삼성전자 제품의 AS는 삼성전자서비스에 문의해 주세요.",
          items: [detail("서비스 담당 업체", "삼성전자서비스"), detail("고객센터", "1588-3366")],
          links: [{ label: "삼성전자서비스 이용 안내", href: "https://www.samsungsvc.co.kr/utils/guide/11040" }]
        },
        s7: {
          message: "이 모델은 SK매직 서비스 상담에서 담당 업체와 접수 가능 여부를 확인해 드려요.",
          actions: [["서비스 접수 확인", "@12"], ["상담사 연결", "$handoff"]]
        },
        providerTextUnavailable: {
          ...choice("이 웹 채팅에서는 기기의 전화번호를 바로 확인할 수 없어요. 문자를 받으려면 먼저 휴대폰을 확인해 주세요. 경동나비엔 고객센터 번호는 1588-1144예요.", [
            ["휴대폰 확인", "$auditSms"], ["전화번호만 확인", "$finish"]
          ]),
          auth: { success: "$providerTextReview" }
        }
      }
    },
    42: {
      membershipExpiryMonth,
      screens: {
        s1: { actions: [["연장 여부 확인", "membershipLookup"], ["자동연장 거부", "extensionLookup"], ["멤버십 해약 문의", "terminationLookup"], ["교체 구독 상담", "replacementLookup"]] },
        s2: closeConsultation,
        membershipLookup: lookup("확인할 멤버십 계약을 입력해 주세요.", contract, "연장 상태 확인", "renewalAuth"),
        extensionLookup: lookup("자동연장을 거부할 멤버십 계약을 입력해 주세요.", contract, "대상 계약 확인", "optOutAuth"),
        terminationLookup: lookup("해약을 문의할 멤버십 계약을 입력해 주세요.", contract, "대상 계약 확인", "terminationAuth"),
        replacementLookup: lookup("교체 구독을 문의할 멤버십 계약을 입력해 주세요.", contract, "대상 계약 확인", "replacementAuth"),
        renewalAuth: byPass("renewalLookup", "s2"),
        optOutAuth: byPass("extensionEligibility", "s2"),
        terminationAuth: byPass("terminationEligibility", "s2"),
        replacementAuth: byPass("replacementEligibility", "s2"),
        renewalLookup: resolved("s2", [knownProduct("s3"), contractCase("membershipExpiry", "042"), contractCase("renewalArrears", "043")]),
        extensionEligibility: resolved("s2", [knownProduct("E7"), contractCase("membershipExpiry", "042"), contractCase("renewalArrears", "043")]),
        terminationEligibility: resolved("s2", [knownProduct("s6"), contractCase("s6", "042"), contractCase("membershipTerminationArrears", "043")]),
        replacementEligibility: resolved("s2", [knownProduct("s7"), contractCase("s7", "042"), contractCase("renewalArrears", "043")]),
        membershipExpiry: result("최초 설치일부터 멤버십 연장이 가능한 7년이 지나면 최종 만료돼요.", [
          detail("갱신 상태", "최종 만료 예정")
        ], [["교체 구독 상담", "s7"]]),
        renewalArrears: result("갱신 시점에 연체가 해소되지 않으면 멤버십이 자동 종료돼요.", [
          detail("갱신 상태", "미납 확인 필요")
        ], [["미납요금 확인", "@5"]]),
        E7: {
          message: "자동연장을 거부하면 현재 만료월까지 이용할 수 있어요. 만료 처리에는 위약금이 없으며 정상 연장 상태로 되돌릴 수 없어요.",
          items: [membershipExpiry],
          actions: [["원복 불가 안내 확인", "s4"], ["유지하기", "optOutKeep"]]
        },
        s3: {
          message: "멤버십은 최초 설치일부터 최대 7년까지 연장할 수 있어요. 갱신 시점에 미납이 없으면 자동으로 연장돼요. 만료 2개월 전에 알림톡을 보내드리며, 연장을 원하지 않으시면 만료월 전에 요청해 주세요.",
          items: [membershipExpiry, detail("갱신 상태", "자동연장 예정")],
          addActions: [["자동연장 거부 검토", "E7"], ["교체 구독 상담", "s7"]]
        },
        s4: {
          message: `자동연장을 거부하면 ${membershipExpiry.detail}에 멤버십이 만료돼요. 거부 처리를 완료한 뒤에는 기존 상태로 되돌릴 수 없어요. 계속할까요?`,
          actions: [["자동연장 거부에 동의", "optOutReason"], ["유지하기", "optOutKeep"]]
        },
        optOutKeep: result("자동연장 설정은 그대로예요. 멤버십은 갱신 시점에 미납이 없으면 최초 설치일부터 최대 7년까지 연장할 수 있어요.", [], [
          ["여기서 마치기", "$finish"], ["다른 문의", "$menu"]
        ]),
        optOutReason: input("멤버십 연장을 원하지 않으시는 이유를 입력해 주세요.", [
          { label: "연장 거부 사유", type: "text", placeholder: "연장을 원하지 않는 이유", sample: "만료 후 이용 계획이 없어요" }
        ], "연장 거부 등록", "$registerMembershipOptOut"),
        optOutDeadline: {
          ...handoff("자동연장 거부는 계약 만료월 전에 요청할 수 있어요. 이 계약의 접수 기간은 지났어요. 현재 연장 상태는 상담사에게 확인해 주세요.", [
            ["상담사 연결", "$handoff"], ["다른 문의", "$menu"]
          ]),
          condition: "자동연장 거부 접수기간 경과",
          items: [membershipExpiry, detail("거부 접수기간", "종료")]
        },
        s5: {
          message: "이 대화에서 멤버십 자동연장 거부 요청을 확인했어요. 실제 등록은 운영 환경에서 진행되며, 등록되면 안내한 만료 시점까지 계약을 이용할 수 있어요.",
          items: [membershipExpiry, detail("자동연장", "제외")],
          actions: [["멤버십 상태 확인", "optOutStatus"], ["상담 종료", "$finish"]], demo: true
        },
        optOutStatus: result("이 대화에서 자동연장 거부 요청을 확인한 계약이에요. 실제 등록 상태는 운영 환경에서 확인해요.", [
          membershipExpiry, detail("자동연장", "제외")
        ], closeConsultation.actions),
        membershipTerminationArrears: result("갱신 시점의 미납 확인이 필요한 계약이에요. 납입할 금액이 있으면 처리 전에 납부 여부를 확인해요.", [
          detail("확인된 계약 상태", "미납 확인 필요")
        ], [["해약 희망일·사유 입력", "s6"], ["미납요금 확인", "@5"], ["여기서 마치기", "$finish"]]),
        s6: {
          advanceOnSubmit: true,
          ...input("멤버십 만료 2개월 전 자동 갱신을 알림톡으로 안내해요. 자동 갱신을 원하지 않으면 만료월 전에 요청할 수 있어요. 해약을 원하시면 희망일과 사유를 알려 주세요.", [
            { label: "해약 희망일", type: "date", placeholder: "YYYY-MM-DD" },
            { label: "해약 사유", type: "text", placeholder: "해약을 원하시는 이유", sample: "서비스 이용 계획 변경" }
          ], "해약 상담 내용 확인", "membershipTerminationReview")
        },
        membershipTerminationReview: {
          ...handoff("희망일과 해약 사유를 확인했어요. 상담사가 정산액을 확인하고, 납부할 금액이 있으면 납부 후 해약을 진행할 수 있어요.", [
            ["상담 요청", "$handoff"], ["희망일·사유 다시 입력", "s6"], ["다른 문의", "$menu"]
          ]),
          items: [detail("해약 희망일", "[선택한 날짜]"), detail("해약 사유", "[멤버십 해약 사유]"), detail("납입 예정금액", "상담 확인 필요")]
        },
        s7: { message: "우대 구독이 가능한지 관할 지국의 담당 매니저가 확인해요. 교체 구독 상담을 요청하시겠어요?",
          items: [detail("요청 대상", "관할 지국 · 담당 MC")],
          actions: [["교체 구독 상담 요청", "membershipReplacementReview"], ["여기서 마치기", "$finish"]] },
        membershipReplacementReview: { ...handoff("관할 지국의 담당 매니저에게 전달할 상담 요청을 확인했어요. 실제 이관은 운영 환경에서 진행돼요."),
          items: [detail("요청 목적", "최종 만료 후 우대 구독"), detail("요청 대상", "관할 지국 · 담당 MC")] }
      }
    },
    43: {
      screens: {
        s1: { actions: [
          ["혜택 종류·발송일", "giftLookup"], ["사은품 변경", "giftChangeType"],
          ["불량 또는 판매처 문의", "giftSupport"], ["주문하지 않은 택배", "s6"]
        ] },
        giftLookup: lookup("사은품 혜택을 확인할 계약을 입력해 주세요.", contract, "계약 확인", "giftAuth"),
        giftChangeType: choice("어떤 사은품이나 혜택을 바꾸시겠어요?", [
          ["실물 사은품", "s4"], ["포인트·네이버페이", "giftChangeLookup"]
        ]),
        giftChangeLookup: lookup("변경하려는 사은품의 계약을 입력해 주세요.", contract, "계약 확인", "giftChangeAuth"),
        giftSupportLookup: lookup("불량을 문의하실 사은품의 계약을 입력해 주세요.", contract, "계약 확인", "giftSupportAuth"),
        giftSellerLookup: lookup("판매처 확인이 필요한 사은품의 계약을 입력해 주세요.", contract, "계약 확인", "giftSellerAuth"),
        giftAuth: byPass("giftCases", "s2"),
        giftChangeAuth: byPass("giftChangeCases", "s2"),
        giftSupportAuth: byPass("giftSupportCases", "s2"),
        giftSellerAuth: byPass("giftSellerCases", "s2"),
        giftCases: resolved("giftUnconfirmed", [contractCase("s7", "043"), contractCase("s2", "000"),
          contractCase("naverBenefit", "061"), contractCase("physicalGift", "062"),
          knownGift("s3")]),
        giftUnconfirmed: handoff("입력하신 계약에서 사은품 지급 내역을 확인하기 어려워요. 계약을 다시 확인하거나 판매 부서에 문의해 주세요.", [
          ["계약 다시 확인", "s1"], ["판매 부서 확인 요청", "$handoff"]
        ]),
        giftChangeCases: resolved("giftUnconfirmed", [contractCase("s2", "000"), contractCase("s7", "043"),
          contractCase("digitalGiftChange", "061"), contractCase("giftPhysicalChange", "062"), knownGift("digitalGiftChange")]),
        giftPhysicalChange: resolved("giftPhysicalOpenedCheck", [{
          target: "giftReview", fields: ["$choice"],
          match: "^(?:실물 사은품|포인트·네이버페이|아직 개봉하거나 사용하지 않았어요)$",
          patterns: { "$choice": "^아직 개봉하거나 사용하지 않았어요$" }
        }]),
        giftPhysicalOpenedCheck: choice("조회하신 혜택은 실물 사은품이에요. 받으신 사은품을 개봉하거나 사용하셨나요?", [
          ["개봉 또는 사용했어요", "s5"], ["아직 개봉하거나 사용하지 않았어요", "giftReview"]
        ]),
        giftSupportCases: resolved("giftUnconfirmed", [contractCase("s2", "000"), contractCase("s7", "043"),
          contractCase("digitalGiftChange", "061"), contractCase("giftEvidence", "062"), knownGift("digitalGiftChange")]),
        giftSellerCases: resolved("giftUnconfirmed", giftServiceCases("s7")),
        s3: {
          message: "이 주문에는 월 구독료 1개월분의 포인트 혜택이 있어요. 설치일로부터 15일 후 매직몰 가입 아이디로 적립돼요.",
          items: [detail("혜택 종류", "구독 포인트"), detail("적립 예정 포인트", "29,900원 상당"),
            detail("설치 완료일", "2026년 11월 20일"), detail("적립 예정일", "2026년 12월 5일")]
        },
        naverBenefit: result("네이버페이 혜택은 설치 다음 달 20일경 기프티엘에서 알림톡이나 문자로 보내드려요.", [
          detail("혜택 종류", "네이버페이"), detail("발신 번호", "1644-4276"), detail("발송 예정", "2026년 12월 20일경")
        ]),
        physicalGift: result("사은품은 설치 완료일부터 15일 이내에 제품과 별도로 배송돼요.", [
          detail("사은품", "휴대용 선풍기"), detail("설치 완료일", "2026년 11월 20일"), detail("별도 발송 예정", "2026년 12월 5일 이내")
        ]),
        digitalGiftChange: handoff("선택하신 혜택의 변경과 지급 조건은 신청하신 판매처에서 확인할 수 있어요.", [
          ["판매처 확인 요청", "$handoff"], ["다른 계약 확인", "giftChangeLookup"]
        ]),
        giftSupport: choice("어떤 확인이 필요한가요?", [["사은품 불량", "giftReceivedDate"], ["판매처 연락 요청", "giftSellerLookup"]]),
        giftEvidence: {
          ...handoff("사은품 상태를 확인할 사진을 준비해 주세요. 판매 부서가 주문 내역과 사진을 확인한 뒤 교환 가능 여부를 안내해 드려요."),
          items: [detail("준비할 사진", "사은품 전체와 불량 부분이 보이는 사진"), detail("추가 확인 정보", "수령일 · 배송 박스 또는 송장")]
        },
        s4: { actions: [["개봉 또는 사용했어요", "s5"], ["아직 개봉하거나 사용하지 않았어요", "giftChangeLookup"]] },
        giftReceivedDate: choice("사은품을 받으신 지 7일이 지났나요?", [
          ["받은 지 7일 이내예요", "giftSupportLookup"], ["받은 지 7일이 지났어요", "giftLate"]
        ]),
        giftReview: handoff("미개봉 사은품은 판매 부서에서 증정 조건과 교환 가능 여부를 확인해요.", [["판매 부서 확인 요청", "$handoff"]]),
        giftLate: result("사은품을 받은 지 7일이 지나 이 교환 요청을 접수하기 어려워요.", [], [
          ["다른 문의", "$menu"], ["여기서 마치기", "$finish"]
        ]),
        s6: {
          ...choice("주문하지 않은 택배는 송장에 표시된 받는 분 정보를 기준으로 확인할 수 있어요.", [
            ["송장 정보로 주문 확인", "parcelLookup"], ["송장 확인 방법", "unmatchedParcel"]
          ]), fields: []
        },
        parcelLookup: lookup("송장에 표시된 받는 분의 성함과 연락처, 주소를 차례로 입력해 주세요.", recipient, "배송 정보 확인", "parcelCases"),
        parcelCases: resolved("unmatchedParcel", [
          refundOrderIdentity("parcelGift", "0062"), { ...orderIdentity, target: "parcelProduct" }
        ]),
        parcelGift: result("송장 정보와 일치하는 실물 사은품을 찾았어요. 제품과는 별도로 배송된 사은품이에요.", [
          detail("배송 구분", "사은품"), detail("확인된 사은품", "휴대용 선풍기"), detail("제품코드", "FRGMEGAICEFAN")
        ]),
        parcelProduct: result("송장 정보와 일치하는 일반 제품 주문을 확인했어요.", [
          detail("배송 구분", "일반 제품"), detail("확인된 제품", "직수 정수기 · WPU-1000"), detail("주문번호", "DL-261125-001")
        ]),
        unmatchedParcel: result("송장의 받는 분 성함·연락처·주소를 먼저 확인해 주세요. 주문 내역을 확인하기 어렵거나 받는 분 정보가 다르면, 송장의 판매자나 택배사에 상황을 전달하고 반송 방법을 문의해 주세요.", [], [
          ["송장 정보 다시 확인", "parcelLookup"], ["다른 문의", "$menu"]
          ]
        )
      }
    },
    44: {
      screens: {
        s1: { actions: [["설치 가능 여부", "s2"], ["타공 크기·호스", "s2"], ["재설치 방문", "s2"],
          ["싱크대 상판 타공 가능 여부", "countertopGuide"]] },
        s2: {
          fields: ["product", { label: "설치 장소", placeholder: "예: 주방 싱크대 옆", type: "text", sample: "주방 싱크대 옆" }],
          actions: [["설치 환경 확인", "$installationResult"]], lookupOnSubmit: true
        },
        s5: {
          message: "서비스매니저가 방문해 설치 가능 여부를 확인해요. 현장에서 설치가 어려워 접수를 취소해도 출장료가 발생할 수 있어요. 계약 주소도 바꾸시려면 ‘보유 제품으로 재설치 접수’를 선택해 주세요.",
          actions: [["재설치 방문 접수", "installationApplicant"], ["이사 후 설치 환경 확인", "installationApplicant"],
            ["보유 제품으로 재설치 접수", "@9"], ["안내만 받기", "$finish"]]
        },
        installationMoveDate: { ...input("이사 예정일을 입력해 주세요. 이사일 다음 영업일부터 현장 방문을 요청할 수 있어요.", [
          { label: "이사 예정일", type: "date", placeholder: "YYYY-MM-DD" }
        ], "이사 예정일 확인", "s6"), advanceOnSubmit: true },
        s3: {
          message: "모델에 따라 급수·배수 호스와 타공 규격이 달라요. 설치 환경을 확인한 뒤 필요한 규격을 안내해 드려요.",
          items: [detail("정수기 호스 구성", "급수만 · 급수+배수 · 급수+배수+조리수 밸브"),
            detail("식기세척기", "용량과 모델에 따라 확인"), detail("모델별 확인", "호스 수량·외경과 타공 규격")],
          actions: [["설치 가능 여부 확인", "s4"], ["상담사 연결", "$handoff"]]
        },
        countertopGuide: result("싱크대 상판의 재질과 설치할 제품에 따라 타공할 수 있는지 확인이 필요해요. 모델을 알려 주시면 상담사가 확인할 내용을 안내해 드려요.", [], [
          ["타공 크기·호스 안내", "s3"], ["상담사 연결", "$handoff"], ["다른 문의", "$menu"]
        ]),
        installationApplicant: {
          ...lookup("서비스를 받으실 분의 정보와 재설치 주소를 먼저 확인할게요.", ["name", "address", "phone"], "설치 고객 확인", "installationCustomerCheck"),
          actions: [["설치 고객 확인", "installationCustomerCheck"], ["뒤로", "s5"]]
        },
        installationCustomerCheck: resolved("installationEquipmentCheck", [{ target: "installationMultipleCustomers",
          fields: ["휴대폰 번호"], match: "^01000000009$" }]),
        installationMultipleCustomers: choice("이 번호로는 대상 계약을 하나로 특정하기 어려워요. 계약 주소도 바꾸거나 보유 제품을 접수하려면 본인 확인 후 대상 제품을 찾아주세요.", [
          ["등록 고객 확인", "installationCustomerAuth"], ["설치 환경 확인으로 계속", "installationEquipmentCheck"], ["연락처 다시 입력", "installationApplicant"]
        ]),
        installationCustomerAuth: {
          ...choice("서비스받으실 분의 등록 휴대폰을 확인할게요.", [["휴대폰 확인", "$auditSms"]]),
          auth: { success: "installationVerifiedCustomer" }
        },
        installationVerifiedCustomer: resolved("installationCustomerMismatch", [{ target: "installationRegisteredAddress", match: "", all: true,
          fields: ["이름", "휴대폰 번호"], patterns: { "이름": "^김매직$", "휴대폰 번호": "^01000000009$" } }]),
        installationRegisteredAddress: lookup("설치할 새 주소와 별도로, 현재 등록되어 있는 제품 사용 주소를 입력해 주세요.", [
          { label: "등록된 사용 주소", type: "text", placeholder: "제품을 사용하던 주소", sample: "서울 영등포구 문래동" }
        ], "등록 고객 조회", "installationCustomerRecord"),
        installationCustomerRecord: resolved("installationAddressMismatch", [
          { target: "installationWaterCustomer", fields: ["등록된 사용 주소"], match: "^(?:서울(?:특별시)?\\s*)?영등포구\\s*문래동$" },
          { target: "installationDishwasherCustomer", fields: ["등록된 사용 주소"], match: "^(?:서울(?:특별시)?\\s*)?영등포구\\s*신길동$" }
        ]),
        installationCustomerMismatch: {
          ...handoff("인증한 성함과 휴대폰 번호로 등록된 고객을 확인하지 못했어요. 서비스받으실 분의 등록 정보를 다시 확인해 주세요.", [
            ["등록 정보 다시 확인", "$retrySmsApplicant"], ["설치 환경 확인으로 계속", "installationEquipmentCheck"], ["등록 정보 상담", "$handoff"]
          ]),
          retryApplicant: "installationCustomerAuth"
        },
        installationAddressMismatch: handoff("입력하신 주소와 일치하는 등록 제품을 찾지 못했어요. 제품을 사용하시던 주소를 다시 확인해 주세요.", [
          ["등록 주소 다시 입력", "installationRegisteredAddress"], ["설치 환경 확인으로 계속", "installationEquipmentCheck"], ["등록 정보 상담", "$handoff"]
        ]),
        installationWaterCustomer: result("주소와 일치하는 보유 제품을 찾았어요. 재설치할 제품을 선택해 주세요.", [
          detail("등록 고객", "김○○"), detail("사용 주소", "서울 영등포구 문래동"), detail("연락처", "010-••••-0009"),
          detail("보유 제품", "직수 정수기 · WPU-1000")
        ], [["직수 정수기 재설치 선택", "@9"], ["다른 주소 확인", "installationRegisteredAddress"]]),
        installationDishwasherCustomer: result("주소와 일치하는 보유 제품을 찾았어요. 재설치할 제품을 선택해 주세요.", [
          detail("등록 고객", "김○○"), detail("사용 주소", "서울 영등포구 신길동"), detail("연락처", "010-••••-0009"),
          detail("보유 제품", "식기세척기 · DWA-2000")
        ], [["식기세척기 재설치 선택", "@9"], ["다른 주소 확인", "installationRegisteredAddress"]]),
        installationEquipmentCheck: resolved("$installationDateIntake", [
          { target: "valveChoice", fields: ["제품명 또는 모델명"], match: "정수기|wpu" }
        ]),
        valveChoice: choice("정수기를 재설치할 때 조리수 밸브도 함께 설치할까요?", [
          ["조리수 밸브 함께 설치", "$installationDateIntake"], ["조리수 밸브 필요 없음", "$installationDateIntake"]
        ]),
        s6: {
          ...lookup("방문을 원하시는 날짜와 당일 연락을 받을 번호를 알려 주세요.", ["date",
            { label: "방문 연락처", type: "tel", placeholder: "휴대폰 번호", required: false, skipLabel: "입력한 연락처 사용" }
          ], "일정과 연락처 확인", "installationBookingReview"),
          actions: [["일정과 연락처 확인", "installationBookingReview"], ["뒤로", "s5"]], items: []
        },
        installationBookingReview: {
          ...choice("재설치할 제품과 방문 정보를 확인해 주세요. 정확한 비용과 설치 가능 여부는 제품 계약과 방문 환경을 확인한 뒤 안내해요.", [
            ["재설치 방문 요청", "$completeInstallationRequest"], ["방문 희망일·연락처 수정", "s6"], ["여기서 마치기", "$finish"]
          ])
        },
        s7: {
          message: "재설치 방문 요청 내용을 확인했어요. 실제 접수와 현장 설치 가능 여부는 운영 환경에서 확인해요.",
          items: [detail("접수번호", "ES-261125-044"), detail("방문 희망일", "[선택한 날짜]"), detail("방문 연락처", "[마스킹된 번호]"),
            detail("재설치 비용", "모델과 구독·멤버십·일시불 유형 확인 후 안내"),
            detail("접수 내용", "재설치 및 현장 설치 가능 여부 확인")],
          actions: [["사전 연락 요청", "@34"], ["접수 안내 알림톡 받기", "installationNotice"],
            ["제품별 비용 확인", "@35"], ["추가 요청 없음", "$finish"]]
        },
        valveBooked: result("조리수 밸브 설치를 포함한 재설치 요청 내용을 확인했어요. 실제 접수와 현장 확인은 운영 환경에서 진행돼요.", [
          detail("접수번호", "ES-261125-044"), detail("요청 범위", "재설치 · 조리수 밸브"),
          detail("방문 희망일", "[선택한 날짜]"), detail("방문 연락처", "[마스킹된 번호]"),
          detail("재설치 비용", "모델·계약 유형별 비용과 조리수 밸브 비용 확인 필요")
        ], [["사전 연락 요청", "@34"], ["접수 안내 알림톡 받기", "installationNotice"],
          ["제품별 비용 확인", "@35"], ["추가 요청 없음", "$finish"]]),
        installationNotice: result("방문 접수 안내를 받을 연락처를 확인했어요.", [
          detail("접수번호", "ES-261125-044"), detail("받는 방법", "알림톡"), detail("받는 번호", "[마스킹된 번호]"),
          detail("처리 상태", "발송 요청 내용 확인")
        ], [["사전 연락 요청", "@34"], ["다른 문의", "$menu"], ["추가 요청 없음", "$finish"]]),
        s8: { actions: [["사전 연락 요청", "E8"], ["추가 요청 없음", "$finish"]] },
        E8: {
          message: "접수하신 재설치 방문에 대해 담당 매니저에게 연락 요청을 전달할 수 있어요.",
          items: [detail("대상 접수", "ES-261125-044"), detail("방문 희망일", "[선택한 날짜]")],
          actions: [["사전 연락 요청", "@34"], ["추가 요청 없음", "$finish"]]
        }
      }
    },
    45: {
      screens: {
        s1: { actions: [
          ["선납 금액·할인 확인", "prepaidLookup"], ["선납 견적서·영수증", "prepaidFilesLookup"], ["선납 취소 문의", "s8"]
        ] },
        s2: closeConsultation,
        prepaidLookup: lookup("선납 조건을 확인할 계약을 입력해 주세요.", contract, "대상 계약 확인", "prepaidCases"),
        prepaidCases: byPass("prepaidEligibility", "s2"),
        prepaidEligibility: resolved("s2", [contractCase("specialPrepaid", "045"), knownProduct("prepaidTerms")]),
        prepaidTerms: {
          ...choice("일반 계약의 선납 기간별 할인율이에요. 적용 조건을 확인해 주세요.", [
            ["1년 금액 확인", "s3"], ["2년 금액 확인", "prepaidQuote2"], ["3년 금액 확인", "prepaidQuote3"],
            ["4년 금액 확인", "prepaidQuote4"], ["5년 금액 확인", "prepaidQuote5"], ["선납 기간 조건 문의", "$handoff"]
          ]),
          items: [detail("1년", "4%"), detail("2년", "6%"), detail("3년", "8%"), detail("4년", "10%"), detail("5년", "12%")],
          demo: true
        },
        ...prepaidQuotes,
        specialPrepaid: {
          ...lookup("이 계약에는 기존 할인이 적용되어 있어요. 원하는 선납 개월 수를 입력해 주세요. 실제 납부 가능 기간은 남은 계약 회차를 확인해 안내해요.", [
            { label: "선납 개월 수", type: "text", placeholder: "원하는 개월 수", sample: "12" }
          ], "선납 금액 확인", "freeMonthsQuote"),
          items: [detail("월 구독료", "29,900원"), detail("추가 할인율", "0%")]
        },
        freeMonthsQuote: result("입력하신 개월 수를 기준으로 선납 예상 금액을 계산했어요.", [
          detail("선납 적용 기간", "[선납 기간]"), detail("추가 할인율", "0%"), detail("수납 예정금액", "[선납 금액]")
        ], [["납부 가능 회차 확인", "freeMonthsReview"], ["개월 수 다시 입력", "specialPrepaid"], ["안내만 받기", "$finish"]]),
        freeMonthsReview: handoff("남은 계약 회차가 확인되어야 이 기간으로 선납할 수 있어요. 지금 확인할 수 있는 잔여 회차가 없어 상담사가 계약별 납부 가능 기간을 확인해 드려요."),
        s3: { addActions: [["다른 기간 보기", "prepaidTerms"]] },
        s4: {
          actions: [["선납 시작 회차 변경", "prepaidStartChoice"], ["선납 진행", "s5"], ["견적서 받기", "quoteDelivery"], ["안내만 받기", "$finish"]],
          items: [detail("선납 적용 기간", "[선납 기간]"), detail("선납 시작 회차", "[선납 시작 회차]"),
            detail("적용 회차 범위", "[선납 적용 회차]"), detail("수납 예정금액", "[선납 금액]")]
        },
        prepaidStartChoice: choice("선택 가능한 회차 중 선납을 시작할 회차를 골라 주세요.", [
          ["12회차부터 적용", "s4"], ["13회차부터 적용", "s4"], ["이전으로", "s4"]
        ]),
        s5: { items: [detail("적용 회차 범위", "[선납 적용 회차]"), detail("수납 예정금액", "[선납 금액]")],
          actions: [["세금계산서 발행", "prepaidPaymentMethods"], ["발행하지 않기", "prepaidPaymentMethods"]] },
        prepaidPaymentMethods: {
          ...choice("선납에 사용할 결제수단을 선택해 주세요. 견적서를 먼저 받을 수도 있어요.", [
            ["카드", "prepaidCard"], ["실시간 계좌이체", "prepaidTransfer"], ["가상계좌", "prepaidVirtual"],
            ["견적서 먼저 받기", "quoteDelivery"]
          ]),
          items: [detail("세금계산서", "[선납 계산서]")]
        },
        prepaidCard: {
          ...choice("어떤 카드로 선납하시겠어요?", [
            ["등록 카드로 납부", "prepaidCardConfirm"], ["다른 카드로 납부", "prepaidNewCard"], ["뒤로", "prepaidPaymentMethods"]
          ]),
          items: [detail("등록 카드", "신한카드 · ••••-••••-••••-1234")]
        },
        prepaidNewCard: {
          advanceOnSubmit: true,
          ...input("선납에 사용할 카드번호, 유효기간, 할부기간을 차례로 입력해 주세요.", [
            { label: "카드번호", type: "password", sample: "0000000000001234" },
            { label: "유효기간", type: "password", placeholder: "MM/YY", sample: "12/30" },
            { label: "할부기간", type: "text", sample: "일시불", options: ["일시불", "2개월", "3개월"] }
          ], "카드 정보 확인", "prepaidCardConfirm"),
          secure: true
        },
        prepaidCardConfirm: {
          ...choice("선택한 카드로 선납 금액을 결제할까요?", [["PASS 본인인증", "prepaidPaid"], ["뒤로", "prepaidCard"]]),
          items: [detail("수납 예정금액", "[선납 금액]")]
        },
        prepaidTransfer: {
          ...choice("어떤 계좌에서 선납 금액을 이체할까요?", [
            ["등록 계좌로 이체", "prepaidTransferSign"], ["다른 계좌로 이체", "prepaidNewAccount"], ["뒤로", "prepaidPaymentMethods"]
          ]),
          items: [detail("등록 계좌", "KB국민은행 · ••••-••••-1234")]
        },
        prepaidNewAccount: {
          advanceOnSubmit: true,
          ...input("이체할 은행과 계약자 명의 계좌번호를 입력해 주세요.", [bank, account], "계좌 확인", "prepaidTransferSign"),
          secure: true
        },
        prepaidTransferSign: {
          ...choice("선택하신 계좌와 선납 금액을 확인한 뒤 이체에 동의해 주세요.", [
            ["PASS 전자서명", "prepaidPaid"], ["뒤로", "prepaidTransfer"]
          ]),
          items: [detail("수납 예정금액", "[선납 금액]")]
        },
        prepaidPaid: result("선납 결제 내역을 확인했어요. 결제가 완료되어 선납 영수증을 받을 수 있어요.", [
          detail("선납 상태", "결제 완료"), detail("결제 금액", "[선납 금액]"), detail("세금계산서", "[선납 계산서]")
        ], [["선납 영수증 받기", "prepaidReceipt"], ["견적서 받기", "quoteDelivery"], ["다른 문의", "$menu"]]),
        prepaidVirtual: input("선납 금액을 입금할 은행과 납부 마감일을 선택해 주세요.", [
          bank, { label: "납부 마감일", type: "date", placeholder: "YYYY-MM-DD" }
        ], "가상계좌 발급", "prepaidVirtualIssued"),
        prepaidVirtualIssued: result("선납 가상계좌와 입금기한을 확인해 주세요. 입금이 완료되면 선납 영수증을 받을 수 있어요.", [
          detail("선납 상태", "입금 대기"), detail("납부 은행", "[선납 가상계좌 은행]"), detail("가상계좌", "••••-••••-1234"),
          detail("입금 금액", "[선납 금액]"), detail("납부 마감일", "[선택한 날짜]")
        ], [["가상계좌 확인서 받기", "prepaidVirtualDocument"], ["선납 견적서 받기", "quoteDelivery"], ["다른 문의", "$menu"]]),
        prepaidVirtualDocument: {
          ...choice("가상계좌 확인서를 어떤 방법으로 받으시겠어요?", [
            ["알림톡", "$delivery"], ["이메일", "$delivery"], ["팩스", "$delivery"]
          ]),
          delivery: { target: "prepaidVirtualSent", useRegisteredNumber: false }
        },
        prepaidVirtualSent: result("가상계좌 확인서 발송 요청을 확인했어요.", [
          detail("발송 방법", "[발송 방법]"), detail("수신처", "[마스킹된 수신처]")
        ]),
        prepaidFilesLookup: lookup("선납 서류를 확인할 계약을 입력해 주세요.", contract, "선납 상태 확인", "prepaidDocumentsAuth"),
        prepaidDocumentsAuth: byPass("prepaidDocumentState", "s2"),
        prepaidDocumentState: resolved("s2", [
          ...["058", "059", "063"].map((code) => contractCase("prepaidDocuments", code)), knownProduct("prepaidDocuments")
        ]),
        prepaidDocuments: choice("어떤 선납 서류를 받으실까요?", [
          ["선납 견적서", "quoteDelivery"], ["선납 영수증", "prepaidReceiptCheck"],
          ["세금계산서 재발송 문의", "prepaidTaxInvoiceDate"]
        ]),
        prepaidReceiptCheck: resolved("prepaidReceipt", [contractCase("s6", "059"), contractCase("prepaidReceiptUnavailable", "058")]),
        s6: {
          message: "선납 결제가 아직 완료되지 않았어요. 견적서를 받거나 이 선납 건의 결제를 확인할 수 있어요.",
          items: [detail("선납 상태", "결제 대기")],
          actions: [["견적서 받기", "quoteDelivery"], ["이 선납 건 결제하기", "prepaidPendingPayment"], ["여기서 마치기", "$finish"]]
        },
        prepaidPendingPayment: {
          ...handoff("선택하신 선납 건의 결제 금액과 적용 회차를 확인해야 해요. 상담사가 납부할 수 있는 수단을 안내해 드려요.", [
            ["선납 결제 상담 요청", "$handoff"], ["견적서 받기", "quoteDelivery"], ["여기서 마치기", "$finish"]
          ]),
          items: [detail("선납 상태", "결제 대기"), detail("결제 금액·적용 회차", "상담사 확인 필요")]
        },
        quoteDelivery: input("견적서를 받으실 이메일 주소를 입력해 주세요.", ["email"], "견적서 발송 요청", "s7"),
        s7: {
          message: "선납 견적서 발송 요청을 확인했어요.",
          items: [detail("문서", "선납 견적서"), detail("발송 채널", "이메일"), detail("수신처", "[마스킹된 수신처]")],
          demo: true
        },
        prepaidReceipt: {
          ...choice("결제가 완료된 계약의 선납영수증을 어떤 방법으로 받으시겠어요?", [
            ["알림톡", "$delivery"], ["이메일", "$delivery"], ["팩스", "$delivery"]
          ]),
          delivery: { target: "prepaidReceiptSent", useRegisteredNumber: false }
        },
        prepaidReceiptSent: result("결제가 완료된 계약의 선납영수증 발송 요청을 확인했어요.", [
          detail("발송 방법", "[발송 방법]"), detail("수신처", "[마스킹된 수신처]")
        ]),
        prepaidReceiptUnavailable: result("이미 취소된 선납 건의 영수증은 발송할 수 없어요. 같은 계약에 선납을 다시 신청하시겠어요?", [
          detail("선납 상태", "취소")
        ], [["선납 다시 신청 문의", "prepaidRestartReview"], ["신청하지 않기", "$finish"]]),
        prepaidRestartReview: {
          ...handoff("선택한 계약의 납부 가능 회차와 적용 조건을 상담사에게 확인한 뒤 다시 신청할 수 있어요.", [
            ["선납 신청 상담 요청", "$handoff"], ["여기서 마치기", "$finish"]
          ]),
          items: [detail("확인할 내용", "선납 가능 회차와 금액")]
        },
        prepaidTaxInvoiceDate: lookup("세금계산서에 표시된 발행일을 입력해 주세요.", [
          { label: "세금계산서 발행일", type: "date", sample: "2026-11-25" }
        ], "세금계산서 조회", "prepaidTaxInvoiceState"),
        prepaidTaxInvoiceState: resolved("prepaidTaxInvoiceNotFound", [
          { target: "prepaidTaxInvoice", fields: ["계약 또는 제품명", "세금계산서 발행일"], all: true, match: "", patterns: {
            "계약 또는 제품명": "^SK-261125-063$", "세금계산서 발행일": "^2026-11-25$" } },
          { target: "prepaidTaxApproved", fields: ["계약 또는 제품명", "세금계산서 발행일"], all: true, match: "", patterns: {
            "계약 또는 제품명": "^(?:직수\\s*정수기(?:\\s*계약)?|WPU-1000)$", "세금계산서 발행일": "^2026-11-25$" } }
        ]),
        prepaidTaxInvoiceNotFound: { ...choice("선택한 계약에서 입력하신 발행일에 해당하는 세금계산서를 찾지 못했어요.", [
          ["발행일 다시 입력", "prepaidTaxInvoiceDate"], ["다른 서류 확인", "prepaidDocuments"]
        ]), kind: "exception" },
        prepaidTaxInvoice: {
          ...choice("선납 세금계산서가 아직 수신 승인되지 않았어요. 등록된 이메일로 다시 보내드릴까요?", [
            ["등록된 이메일로 재발송", "prepaidTaxSent"], ["다른 문의", "$menu"]
          ]),
          items: [detail("세금계산서 발행일", "2026년 11월 25일"), detail("발행 상태", "수신미승인"), detail("등록 이메일", "m••@example.com")]
        },
        prepaidTaxSent: result("등록된 이메일로 선납 세금계산서를 다시 보내는 요청을 확인했어요.", [
          detail("세금계산서 발행일", "2026년 11월 25일"), detail("등록 이메일", "m••@example.com")
        ]),
        prepaidTaxApproved: result("수신 승인된 선납 세금계산서는 이 화면에서 다시 보낼 수 없어요.", [
          detail("세금계산서 발행일", "2026년 11월 25일"), detail("발행 상태", "수신 승인")
        ])
      }
    },
    46: {
      screens: {
        s1: { actions: [["설치 주문 취소", "s3"], ["선납 환불 확인", "s2"]] },
        s3: {
          message: "설치 전 주문은 주문 상태를 먼저 확인한 뒤 취소를 진행해요. 납품생성·출고 주문은 설치 담당자가 확인해요.",
          items: [],
          actions: [["설치 주문 취소 안내", "@38"], ["선납 환불 확인", "s2"]]
        },
        s2: lookup("설치받으실 분의 성함, 연락처, 주소를 차례로 입력해 주세요. 주문을 찾아볼게요.", recipient, "대상 주문 조회", "refundOrder"),
        refundOrder: resolved("refundOrderNotFound", [
          refundOrderIdentity("virtualRefundOrder", "1234"), refundOrderIdentity("cardRefundOrder", "0004"),
          refundOrderIdentity("refundPendingOrder", "0011"), refundOrderIdentity("refundReasonOrder", "0012"),
          refundOrderIdentity("noPrepaidOrder", "0013")
        ]),
        refundOrderNotFound: { ...choice("성함, 연락처, 주소와 모두 일치하는 주문을 찾지 못했어요.", [
          ["주문 정보 다시 입력", "s2"], ["상담사 연결", "$handoff"]
        ]), kind: "exception" },
        virtualRefundOrder: {
          ...choice("선납 환불을 확인할 주문을 선택해 주세요.", [["직수 정수기 주문 선택", "confirmVirtualRefund"], ["다른 주문 확인", "s2"]]),
          items: [detail("직수 정수기 · DL-261125-001", "가상계좌 선납")]
        },
        cardRefundOrder: {
          ...choice("선납 환불을 확인할 주문을 선택해 주세요.", [["공기청정기 주문 선택", "confirmCardRefund"], ["다른 주문 확인", "s2"]]),
          items: [detail("공기청정기 · DL-261125-002", "카드 선납")]
        },
        refundPendingOrder: choice("선납 환불을 확인할 주문을 선택해 주세요.", [
          ["직수 정수기 주문 선택", "confirmPendingRefund"], ["다른 주문 확인", "s2"]
        ]),
        refundReasonOrder: choice("선납 환불을 확인할 주문을 선택해 주세요.", [
          ["직수 정수기 주문 선택", "confirmRefundReason"], ["다른 주문 확인", "s2"]
        ]),
        noPrepaidOrder: choice("선납 환불을 확인할 주문을 선택해 주세요.", [
          ["직수 정수기 주문 선택", "confirmNoPrepaidOrder"], ["다른 주문 확인", "s2"]
        ]),
        confirmVirtualRefund: refundConfirmation("직수 정수기", "DL-261125-001", "가상계좌 선납", "s4", "virtualRefundOrder"),
        confirmCardRefund: refundConfirmation("공기청정기", "DL-261125-002", "카드 선납", "s5", "cardRefundOrder"),
        confirmPendingRefund: refundConfirmation("직수 정수기", "DL-261125-011", "", "s6", "refundPendingOrder"),
        confirmRefundReason: refundConfirmation("직수 정수기", "DL-261125-012", "", "refundReasonMismatch", "refundReasonOrder"),
        confirmNoPrepaidOrder: refundConfirmation("직수 정수기", "DL-261125-013", "", "refundNotApplicable", "noPrepaidOrder"),
        refundNotApplicable: result("확인한 주문에는 돌려드릴 선납금이 없어요.", [
          detail("선납 환불", "대상 없음")
        ], [["다른 주문 확인", "s2"], ["여기서 마치기", "$finish"]]),
        refundReasonMismatch: result("이 주문에 연결된 환불 사유는 계약접수취소가 아니에요. 별도 환불 요청 내역에서 확인해 주세요.", [],
          [["환불 이력 확인", "@47"], ["다른 주문 확인", "s2"]]),
        s4: {
          message: "설치 전에 취소한 주문의 선납금은 등록된 계좌로 5일 이내 환불될 예정이에요. 실제 지급일은 환불 등록 시점과 처리 상태를 확인해 안내해요.",
          items: [detail("환불 사유", "계약접수취소"), detail("환불 계좌", "KB국민은행 · ••••-••••-1234"),
            detail("처리 상태", "환불대기"), refundRegistrationTiming],
          actions: [["환불 이력 확인", "@47"], ["다른 문의", "$menu"]]
        },
        s5: {
          message: "카드로 선납한 주문의 결제 취소를 확인했어요. 영업일 기준 5일 이내 카드사 문자 또는 결제 내역에서 확인할 수 있어요.",
          items: [detail("처리 상태", "카드 결제 취소")]
        },
        s6: { addActions: [["환불 등록·이력 문의", "@47"]] }
      }
    },
    47: {
      screens: {
        s1: { actions: [
          ["환불 일정·계좌 확인", "refundHistoryLookup"], ["제휴카드로 다시 결제", "retryPaymentLookup"],
          ["교체·전환·명의변경", "refundReasonLookup"], ["가상계좌 오입금", "wrongDepositLookup"]
        ] },
        s2: closeConsultation,
        refundHistoryLookup: lookup("환불 이력을 볼 계약을 입력해 주세요.", contract, "계약 확인", "refundHistoryAuth"),
        retryPaymentLookup: lookup("다시 결제할 계약을 입력해 주세요.", contract, "계약 확인", "retryPaymentAuth"),
        refundReasonLookup: lookup("환불 사유와 납부를 확인할 계약을 입력해 주세요.", contract, "계약 확인", "refundReasonAuth"),
        wrongDepositLookup: lookup("오입금 관련 계약을 입력해 주세요.", contract, "계약 확인", "wrongDepositAuth"),
        refundHistoryAuth: byPass("refundHistoryState", "s2"),
        refundHistoryState: resolved("s2", [contractCase("refundRequested", "047"), contractCase("refundComplete", "048"), knownProduct("s3")]),
        refundRequested: result("환불을 요청한 상태예요. 승인 여부가 확인되면 지급 일정을 안내할 수 있어요.", [
          detail("환불 상태", "환불의뢰"), detail("환불 요청 금액", "29,900원")
        ]),
        s3: {
          message: "환불이 결정됐고 지급을 기다리고 있어요. 등록 시점에 따라 화요일 또는 금요일에 지급돼요.",
          items: [detail("환불 상태", "환불대기"), detail("환불 금액", "29,900원"), detail("환불 계좌", "KB국민은행 · ••••-••••-1234"),
            detail("승인 요일 기준", "금·토·일·월 승인 시 화요일 · 화·수·목 승인 시 금요일"), refundRegistrationTiming]
        },
        s4: { actions: [["상담사 연결", "$handoff"], ["다른 문의", "$menu"]] },
        refundComplete: result("조회한 환불은 지급이 완료됐어요.", [
          detail("환불 상태", "환불승인"), detail("환불 금액", "29,900원"), detail("환불 계좌", "KB국민은행 · ••••-••••-1234"),
          detail("입금 완료일", "2026년 11월 24일")
        ]),
        retryPaymentAuth: byPass("retryPaymentStates", "s2"),
        refundReasonAuth: byPass("refundReasonState", "s2"),
        wrongDepositAuth: byPass("wrongDepositState", "s2"),
        refundReasonState: resolved("s2", [
          contractCase("refundReasons", "053"), contractCase("refundReasons", "054"),
          ...["067", "068", "069"].map((code) => contractCase("refundReasons", code)), knownProduct("refundReasons")
        ]),
        wrongDepositState: resolved("s2", [knownProduct("s7")]),
        retryPaymentStates: resolved("s2", [knownProduct("s5"), contractCase("s4", "046"),
          contractCase("retryAfterPayment", "052"), contractCase("retryPriorMonth", "055"),
          contractCase("retryCms", "056")]),
        retryPriorMonth: result("제휴카드 재결제는 당월 납부 건을 확인한 뒤 진행할 수 있어요.", [
          detail("결제 구분", "지난달 납부")
        ], [["당월 납부 내역 확인", "@39"], ["다른 문의", "$menu"]]),
        retryCms: choice("기존 자동이체 건은 계약자 명의 계좌로 환불해요. 환불이 등록되면 5일 이내 지급될 예정이에요.", [
          ["환불 계좌 확인", "s6"], ["다른 문의", "$menu"]
        ]),
        s5: {
          ...choice("이번 달 카드 납부 건을 새 제휴카드로 다시 결제할 수 있어요. 상담사가 제휴카드 등록, 기존 카드 취소, 새 카드 결제 순서로 처리해요.", [
            ["제휴카드 재결제 상담", "retryCardCancellation"], ["결제정보 변경", "@3"], ["다른 문의", "$menu"]
          ]),
          items: [detail("현재 결제수단", "신한카드 · ••••-••••-••••-1234"), detail("다시 결제할 금액", "29,900원")]
        },
        retryCardCancellation: handoff("상담사가 제휴카드 정보를 안전한 입력 절차로 확인해요. 기존 결제를 취소한 뒤 이번 달 요금을 새 카드로 다시 결제하며, 이전 결제 취소는 카드사에서 영업일 기준 5일 이내 확인할 수 있어요."),
        retryAfterPayment: result("이번 달 요금을 이미 납부한 뒤 결제수단을 바꾸셨다면 다음 달부터 새 결제수단으로 청구돼요.", [
          detail("변경 수단 적용", "다음 달")
        ], [["이번 달 납부 내역 문의", "@39"], ["다른 문의", "$menu"]]),
        refundReasons: choice("어떤 변경 이후 환불을 문의하시나요?", [
          ["교체 구독", "replacementRefund"], ["전환 멤버십", "switchRefund"], ["명의변경", "transferRefund"], ["중복 납부", "refundHistorySelection"]
        ]),
        replacementRefund: resolved("refundHistorySelection", [
          contractCase("replacementRefundVerified", "068"), contractCase("replacementRefundReview", "069")
        ]),
        replacementRefundVerified: result("교체 구독으로 해약을 신청한 날짜가 결제일보다 늦지 않아 이 출금 건의 환불을 문의할 수 있어요.", [
          detail("해약 신청일", "2026년 11월 25일"), detail("결제일", "2026년 11월 25일"),
          detail("납부 대상 월", "2026년 11월"), detail("확인된 출금액", "29,900원")
        ], [["2026년 11월 출금 건 선택", "s6"], ["다른 출금 내역 확인 요청", "$handoff"]]),
        replacementRefundReview: handoff("교체 구독으로 해약을 신청한 날이 결제일 뒤예요. 이 출금 건의 환불 가능 여부는 상담사에게 문의해 주세요."),
        switchRefund: resolved("switchRefundReview", filterRefundRules),
        switchCancellation: result("전체 필터를 교체하고 부품을 사용한 기록이 있어요. 해약 담당 상담사가 다음 절차를 확인해 드려요.", [
          detail("방문 목적", "전체 필터 교체"), detail("처리 내역", "부품 사용 확인"), detail("요청 대상", "해약 담당 상담사")
        ], [["해약 상담 요청", "$handoff"], ["다른 문의", "$menu"]]),
        switchRefundVerified: result("전체 필터 교체와 부품 사용 기록이 없고 필터 교체비 납부 내역을 확인했어요. 환불을 문의할 납부 건을 선택해 주세요.", [
          detail("방문 목적", "필터 점검"), detail("처리 내역", "전체 필터 교체·부품 사용 기록 없음"),
          detail("필터 교체비 납부", "2026년 11월 · 29,900원")
        ], [["2026년 11월 필터 교체비 선택", "s6"], ["다른 납부 내역 확인 요청", "$handoff"]]),
        switchRefundReview: handoff("필터 교체비 납부 내역을 확인할 수 없어요. 케어 방문 기록과 환불 가능 여부를 상담사가 확인해 드려요."),
        transferRefund: resolved("transferRefundReview", [contractCase("transferRefundVerified", "054")]),
        transferRefundVerified: result("양수인이 이번 달 요금을 납부한 것을 확인했어요. 환불을 문의할 출금 건을 선택해 주세요.", [
          detail("납부 대상 월", "2026년 11월"), detail("이전 계약자 출금액", "29,900원")
        ], [["2026년 11월 출금 건 선택", "s6"], ["다른 출금 내역 확인 요청", "$handoff"]]),
        transferRefundReview: handoff("명의변경 후 출금된 금액은 양수인이 이번 달 요금을 납부했는지 확인한 뒤 환불을 안내해 드려요."),
        refundHistorySelection: handoff("환불을 문의할 출금 월과 금액을 확인해야 해요. 상담사가 납부 내역을 조회한 뒤 맞는 건으로 도와드려요."),
        s6: { ...input("환불 은행과 계약자 명의 계좌를 입력해 주세요.", [bank, account], "환불 정보 확인", "refundAccountReview"), advanceOnSubmit: true },
        refundAccountReview: {
          ...handoff("환불 정보를 확인했어요. 계약자와 예금주가 일치하는지 확인한 뒤 접수를 진행해요.", [
            ["상담 요청", "$handoff"], ["다른 문의", "$menu"]
          ]),
          resolve: { rules: [{
            target: "switchRefundAccountReview", fields: ["$choice"], match: "^(?:교체 구독|전환 멤버십|명의변경|중복 납부)$",
            patterns: { "$choice": "^전환 멤버십$" }
          }] },
          items: [detail("처리 상태", "계약자 명의 확인 필요")]
        },
        switchRefundAccountReview: {
          ...handoff("필터 교체비 환불 요청 정보를 확인했어요. 상담사가 계좌 명의를 확인한 뒤 환불과 해약 절차를 안내해 드려요.", [
            ["환불과 해약 상담 요청", "$handoff"], ["다른 문의", "$menu"]
          ]),
          items: [detail("처리 상태", "계약자 명의 확인 필요"), detail("요청 대상", "필터 교체비 환불 확인 후 해약 담당 상담사")]
        },
        s7: lookup("입금한 가상계좌번호와 입금자 이름, 입금일, 입금 금액을 입력해 주세요.", [
          { ...account, label: "입금한 가상계좌번호" }, { label: "입금자 이름", type: "text", sample: "김매직" },
          { label: "입금일", type: "date", sample: "2026-11-25" },
          { label: "입금 금액", placeholder: "원 단위 금액 입력", type: "text", sample: "29900", inputMode: "numeric" }
        ], "입금 정보 확인", "$checkRefundDeposit"),
        depositNotFound: {
          ...choice("입금일, 입금자 이름, 금액이 일치하는 입금 내역을 확인하지 못했어요.", [
            ["입금 정보 다시 확인", "s7"], ["상담사 연결", "$handoff"]
          ]),
          kind: "exception"
        },
        s8: { items: [detail("준비할 서류", "입금증, 환불받을 통장 사본, 입금자 신분증 사본"), detail("신분증", "주민등록번호 뒷자리를 가려 주세요.")] }
      }
    },
    48: {
      screens: {
        s1: { actions: [
          ["발행 여부 확인", "receiptLookup"], ["영수증 받기", "receiptLookup"],
          ["새로 발행 신청", "receiptLookup"], ["전월분 소급 발행", "retroactiveLookup"], ["발행번호 안내", "receiptNumberLookup"],
          ["정기 발송 문의", "regularCashReceiptGuide"]
        ] },
        s2: closeConsultation,
        regularCashReceiptGuide: result("현금영수증은 정기 발송하지 않아요. 국세청 홈택스에서 확인하거나 이미 승인된 영수증을 한 번 받아보실 수 있어요.", [], [
          ["영수증 받기", "receiptLookup"], ["여기서 마치기", "$finish"]
        ]),
        receiptLookup: lookup("현금영수증을 확인할 계약을 입력해 주세요.", contract, "계약 확인", "receiptAuth"),
        retroactiveLookup: lookup("전월 현금영수증을 확인할 계약을 입력해 주세요.", contract, "계약 확인", "retroactiveAuth"),
        receiptAuth: byPass("receiptCases", "s2"),
        retroactiveAuth: byPass("retroactiveEligibility", "s2"),
        receiptCases: resolved("s2", [
          contractCase("s2", "000"), contractCase("s7", "048"), contractCase("taxReceiptConflict", "049"),
          contractCase("receiptPendingApproval", "050"), contractCase("s3", "051"),
          knownProduct("receiptKnown")
        ]),
        receiptKnown: resolved("receiptApproved", [{ target: "s5", fields: ["$choice"], match: "^영수증 받기$" }]),
        receiptApproved: result("이 계약은 현금영수증을 발행하고 있어요. 정기 발송은 제공하지 않아 필요할 때 요청해 주세요. 국세청 홈택스에서도 확인할 수 있어요.", [detail("발행 상태", "발행")], [
          ["영수증 받기", "s5"], ["발행번호 안내", "receiptNumberCases"], ["다른 문의", "$menu"]
        ]),
        receiptPendingApproval: result("현금영수증 거래가 아직 승인되지 않았어요. 승인된 내역은 다시 요청하시면 보내드릴 수 있어요.", [
          detail("거래 상태", "승인 전")
        ]),
        taxReceiptConflict: {
          ...choice("세금계산서가 발행 중인 계약에는 현금영수증을 함께 발행할 수 없어요.", [
            ["다음 달 현금영수증 발행 조건 확인", "receiptPaymentChange"], ["세금계산서 발행 상태 확인", "$handoff"], ["현재 상태 유지", "$finish"]
          ]),
          kind: "exception"
        },
        s3: { addActions: [["다음 달 현금영수증 발행 조건 확인", "receiptPaymentChange"]] },
        receiptPaymentChange: choice("다음 달부터 현금영수증이 발행되도록 하려면 납부 방법을 바꿔야 해요. 결제정보 변경을 확인하시겠어요?", [
          ["결제정보 변경", "@3"], ["현재 상태 유지", "$finish"]
        ]),
        receiptNumberLookup: lookup("현금영수증 발행번호를 확인할 계약을 입력해 주세요.", contract, "계약 확인", "receiptNumberAuth"),
        receiptNumberAuth: byPass("receiptNumberCases", "s2"),
        receiptNumberCases: resolved("s2", [knownProduct("receiptNumberFixed"),
          contractCase("s2", "000"), contractCase("receiptNumberTaxConflict", "049"), contractCase("s3", "051"),
          contractCase("receiptBusinessFixed", "064"), contractCase("receiptNumberAllowed", "065")
        ]),
        receiptNumberFixed: result("이 계약은 정기결제라 계약자 휴대폰 번호로 현금영수증을 발행해요. 정기결제의 발행번호는 변경할 수 없어요.", [
          detail("발행 구분", "개인 · 정기결제"), detail("발행번호", "010-••••-1234")
        ], [["일회성 납부 확인", "@4"], ["다른 문의", "$menu"]]),
        receiptBusinessFixed: result("이 계약의 현금영수증 발행번호는 등록된 사업자등록번호예요. 정기결제의 발행번호는 변경할 수 없어요.", [
          detail("발행 구분", "개인사업자 · 정기결제"), detail("발행번호", "123-••-•••90")
        ], [["일회성 납부 확인", "@4"], ["다른 문의", "$menu"]]),
        receiptNumberAllowed: {
          ...choice("확인하신 개인 계약에서 실시간 이체나 가상계좌로 한 번 납부할 때 현금영수증 발행번호를 바꿀 수 있어요.", [
            ["이 계약의 일회성 납부 확인", "receiptOneTimeMethods"], ["여기서 마치기", "$finish"]
          ]),
          items: [oneTimeReceiptContract, detail("세금계산서", "발행 안 함")]
        },
        receiptOneTimeMethods: {
          ...choice("이 계약에서 사용하실 일회성 납부 방법을 골라 주세요.", [
            ["실시간 계좌이체", "receiptOneTimeNumber"], ["가상계좌", "receiptOneTimeNumber"], ["카드", "receiptOneTimeCard"],
            ["다른 종류의 발행번호 상담", "$handoff"], ["여기서 마치기", "$finish"]
          ]),
          items: [oneTimeReceiptContract]
        },
        receiptOneTimeCard: {
          ...handoff("카드로 납부할 때는 현금영수증 발행번호를 바꿀 수 없어요. 선택하신 계약의 카드 납부는 상담사가 확인해 드려요.", [
            ["납부 상담 요청", "$handoff"], ["다른 납부 방법", "receiptOneTimeMethods"], ["여기서 마치기", "$finish"]
          ]),
          items: [oneTimeReceiptContract]
        },
        receiptOneTimeNumber: {
          ...lookup("이번 납부의 현금영수증에 사용할 휴대폰 번호를 입력해 주세요.", [
            { label: "발행용 휴대폰 번호", type: "tel", placeholder: "010-0000-0000", sample: "010-0000-1234" }
          ], "발행번호 확인", "receiptOneTimeReview"),
          items: [oneTimeReceiptContract, detail("납부 방법", "[일회성 납부 방법]")]
        },
        receiptOneTimeReview: {
          ...handoff("이 계약의 납부 방법과 현금영수증 발행번호를 확인했어요. 상담사가 납부할 금액과 발행 정보를 확인한 뒤 진행해요.", [
            ["이 계약의 납부 상담 요청", "$handoff"], ["발행번호 다시 입력", "receiptOneTimeNumber"], ["여기서 마치기", "$finish"]
          ]),
          items: [oneTimeReceiptContract, detail("납부 방법", "[일회성 납부 방법]"), detail("현금영수증 발행번호", "[일회성 발행번호]")]
        },
        receiptNumberTaxConflict: result("세금계산서가 발행 중이면 일회성 이체나 가상계좌 납부 전에 이번 달에 발행된 세금계산서를 취소해야 해요. 이 경우 현금영수증 발행번호를 변경할 수 없어요.", [
          detail("발행 상태", "세금계산서 발행 중")
        ], [["세금계산서 상담", "$handoff"], ["다른 문의", "$menu"]]),
        retroactiveEligibility: resolved("s2", [
          knownProduct("receiptDates"), contractCase("receiptDates", "048"), contractCase("s3", "051"), contractCase("taxReceiptConflict", "049")
        ]),
        receiptDates: resolved("$receiptRetroactive"),
        s8: {
          message: "전월분 소급 발행은 매월 10일 이내에 요청할 수 있어요. 발행 가능 여부는 결제와 기존 발행 상태를 확인한 뒤 안내해요.",
          items: [detail("대상", "전월 결제분"), detail("처리 상태", "발행 조건 확인")],
          actions: [["발행 가능 여부 확인 요청", "receiptPriorMonthReview"], ["다른 문의", "$menu"]]
        },
        receiptNextMonth: result("전월분 소급 요청 기간이 지났어요. 현금영수증 발행은 신청월부터 가능해요.", [
          detail("발행 적용", "신청월부터")
        ], [["신청월 발행 조건 확인", "receiptCurrentMonthReview"], ["다른 문의", "$menu"]]),
        receiptPriorMonthReview: handoff("상담사가 발행 구분과 전월 결제 내역을 확인한 뒤 발행을 도와드려요.", [
          ["상담사 연결", "$handoff"], ["다른 문의", "$menu"]
        ]),
        receiptCurrentMonthReview: handoff("상담사가 신청월부터 적용할 발행 구분과 결제 내역을 확인한 뒤 발행을 도와드려요.", [
          ["상담사 연결", "$handoff"], ["다른 문의", "$menu"]
        ]),
        s5: {
          ...choice("보낼 현금영수증을 선택해 주세요. 거래 상태가 승인된 영수증을 발송할 수 있어요.", [
            ["11월 25일 승인 내역", "$selectCashReceipt"], ["발행일·인증값으로 찾기", "receiptTransactionLookup"]
          ]),
          items: approvedCashReceipt,
          demo: true
        },
        receiptTransactionLookup: lookup("현금영수증 발행일과 발행에 사용한 번호의 끝 네 자리를 입력해 주세요.", [
          { label: "현금영수증 발행일", type: "date", sample: "2026-11-25" },
          { label: "발행번호 끝 4자리", type: "password", placeholder: "숫자 4자리", sample: "1234", inputMode: "numeric" }
        ], "발행 내역 조회", "receiptTransactionMatch"),
        receiptTransactionMatch: resolved("receiptTransactionNotFound", [{ target: "receiptTransactionFound", match: "", all: true,
          fields: ["현금영수증 발행일", "발행번호 끝 4자리"], patterns: { "현금영수증 발행일": "^2026-11-25$", "발행번호 끝 4자리": "^1234$" } }]),
        receiptTransactionNotFound: { ...choice("발행일과 발행번호 끝 네 자리가 일치하는 승인 건을 찾지 못했어요.", [
          ["조회 정보 다시 입력", "receiptTransactionLookup"], ["승인 내역 선택으로 돌아가기", "s5"]
        ]), kind: "exception" },
        receiptTransactionFound: {
          ...choice("입력하신 정보에 맞는 승인 거래를 찾았어요. 어떤 방법으로 받으시겠어요?", [
            ["알림톡", "$delivery"], ["이메일", "$delivery"], ["팩스", "$delivery"], ["다른 승인 내역 확인", "s5"]
          ]),
          items: approvedCashReceipt,
          delivery: { target: "s6", useRegisteredNumber: false }
        },
        approvedReceiptDelivery: {
          ...choice("선택한 현금영수증을 어떤 방법으로 받으시겠어요?", [
            ["알림톡", "$delivery"], ["이메일", "$delivery"], ["팩스", "$delivery"]
          ]),
          delivery: { target: "s6", useRegisteredNumber: false },
          demo: true
        },
        s6: result("현금영수증을 [발송 방법]으로 보낼 요청 내용을 확인했어요. 실제 발송은 운영 환경에서 진행돼요.",
          [detail("발송 방법", "[발송 방법]"), detail("수신처", "[마스킹된 수신처]")],
          [["승인 내역 다시 선택", "s5"], ["다른 문의", "$menu"]]),
        s7: { actions: [["발행으로 변경", "receiptChangeReview"], ["현재 상태 유지", "$finish"]] },
        receiptChangeReview: {
          ...choice("신규 발행을 선택하면 신청월부터 적용돼요. 이 조건으로 변경을 요청하시겠어요?", [
            ["발행 변경 요청", "receiptEnabled"], ["현재 상태 유지", "$finish"]
          ]), items: [detail("현재 발행 상태", "미발행"), detail("변경 후 발행 상태", "발행"), detail("적용 시점", "신청월부터")]
        },
        receiptEnabled: result("이 대화에서 현금영수증 발행 변경 요청을 확인했어요. 실제 변경은 운영 환경에서 진행되며, 반영되면 신청월부터 발행돼요.", [
          detail("발행 상태", "발행"), detail("적용 시점", "신청월부터")
        ], [["전월분 소급 발행 확인", "retroactiveEligibility"], ["다른 문의", "$menu"]]),
        receiptSettingActive: result("이 대화에서 현금영수증 발행 변경을 요청한 계약이에요. 실제 설정과 이전 결제분의 승인 내역은 따로 확인해 주세요.", [
          detail("현재 발행 상태", "발행"), detail("적용 시점", "신청월부터")
        ], [["전월분 소급 발행 확인", "retroactiveEligibility"], ["다른 문의", "$menu"]])
      }
    },
    49: {
      screens: {
        s2: {
          ...input("동의 상태를 조회할 성함과 휴대폰 번호를 입력해 주세요.", ["name", "phone"], "인증번호 받기", "$sendOtp"),
          secure: true
        },
        consentAuthFailed: handoff("인증번호를 확인하지 못했어요. 휴대폰 인증을 다시 하거나 상담사에게 문의해 주세요.", [
          ["휴대폰 다시 확인", "s2"], ["상담사 연결", "$handoff"]
        ]),
        consentCustomerLookup: resolved("consentCustomerNotFound", [{ target: "s4", match: "", all: true,
          fields: ["이름", "휴대폰 번호"], patterns: { "이름": "^김매직$", "휴대폰 번호": "^01000001234$" } }]),
        consentCustomerNotFound: result("말씀해 주신 성함과 연락처로 조회되는 정보가 없어요.", [], [
          ["다른 문의", "$menu"], ["여기서 마치기", "$finish"]
        ]),
        s4: {
          ...choice("상태를 확인하거나 바꿀 항목을 선택해 주세요.", [
            ["마케팅 활용", "marketingConsent"], ["영리성 정보 수신", "commercialConsent"], ["현재 상태 유지", "$finish"]
          ]),
          items: [detail("회사", "SK매직"), detail("마케팅 활용", "[마케팅 활용 상태]"), detail("영리성 정보 수신", "[영리성 수신 상태]")],
          demo: true
        },
        marketingConsent: choice("SK매직의 마케팅 활용 동의를 어떻게 할까요?", [
          ["동의하기", "marketingAccepted"], ["동의 철회", "marketingWithdrawn"], ["현재 상태 유지", "$finish"]
        ]),
        commercialConsent: choice("SK매직의 영리성 정보 수신 동의를 어떻게 할까요?", [
          ["동의하기", "commercialAccepted"], ["동의 철회", "commercialWithdrawn"], ["현재 상태 유지", "$finish"]
        ]),
        marketingAccepted: result("SK매직 마케팅 활용에 동의하신 내용을 확인했어요. 실제 반영은 운영 환경에서 진행돼요.", [detail("회사", "SK매직"), detail("마케팅 활용", "동의")], [["동의 상태 다시 보기", "s4"], ["상담 종료", "$finish"]]),
        marketingWithdrawn: result("SK매직 마케팅 활용 동의 철회 요청을 확인했어요. 실제 반영은 운영 환경에서 진행돼요.", [detail("회사", "SK매직"), detail("마케팅 활용", "미동의")], [["동의 상태 다시 보기", "s4"], ["상담 종료", "$finish"]]),
        commercialAccepted: result("SK매직의 영리성 정보 수신에 동의하신 내용을 확인했어요. 실제 반영은 운영 환경에서 진행돼요.", [detail("회사", "SK매직"), detail("영리성 정보 수신", "동의")], [["동의 상태 다시 보기", "s4"], ["상담 종료", "$finish"]]),
        commercialWithdrawn: result("SK매직의 영리성 정보 수신 동의 철회 요청을 확인했어요. 실제 반영은 운영 환경에서 진행돼요.", [detail("회사", "SK매직"), detail("영리성 정보 수신", "미동의")], [["동의 상태 다시 보기", "s4"], ["상담 종료", "$finish"]])
      }
    },
    50: {
      screens: {
        s1: {
          kind: "internal-only", fields: [], actions: [],
          message: "구독 체결 심사는 담당 상담사가 계약자에게 연락해 진행하는 업무예요.",
          items: [
            detail("업무 채널", "상담사 발신"),
            detail("업무 흐름", "배정 건 확인 → 계약자 및 동의 확인 → 주문·계약 확인 → 상담 상태 등록"),
            detail("채팅 적용", "별도 검토")
          ]
        }
      }
    }
  };

  Object.assign(window.SKIX_FLOW_OVERLAYS ??= {}, overlays);
})();
