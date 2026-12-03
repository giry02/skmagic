(function () {
  'use strict';

  const demoPhone = '010-0000-1234';
  const demoIdentity = { name: '김매직', phone: demoPhone };
  const demoAddress = '서울 영등포구 문래동';
  const welcome = '안녕하세요. SK매직 상담 챗봇이에요. 궁금한 내용을 입력해 주세요.';
  const defaultPlaceholder = '메시지를 입력하세요';
  const auditFlows = window.SKIX_FLOW_OVERLAYS ?? {};
  const billingContractScreens = { 1: 'S02', 2: 'S02', 3: 'changeContract', 4: 'chargeContract', 5: 'arrearsContract', 7: 'S04' };
  const billingAmountText = (amount) => amount.toLocaleString('ko-KR') + '원';
  const billPaymentScopes = {
    4: { S02: ['current'], chargeOtherPayer: ['current'], chargeAirCurrent: ['current'],
      transferCurrentCharge: ['current'], chargePast: ['past'], chargeCombined: ['past', 'current'] },
    5: { S04: ['past'], highArrearsPayment: ['past'], registeredAccountArrears: ['past'] }
  };
  const demoBillingContractCounts = { '01000000012': 1, '01000000013': 5, '01000000014': 6 };
  const demoPenaltyCases = { '01000000022': 'packageTriple', '01000000023': 'crossPair' };
  const demoPaymentEditCases = {
    '01000000015': 'lookupFailure', '01000000016': 'cardSaveFailure', '01000000017': 'cmsSaveFailure',
    '01000000018': 'authFailure', '01000000019': 'naverArrears', '01000000020': 'paidBundle'
  };
  const otpAttemptLimit = 5;
  const passRetryLimit = 5;
  const declinedDemoPassInput = { phone: '01000000018', card: '0000000000000018', account: '000000000018' };
  const declinedDemoChargeInput = { card: '0000000000000021', account: '000000000021' };
  const monthlyPaymentIntent = /(?:당월|이번\s*달).*(?:납부|결제).*(?:결과|확인|했|됐)/u;
  const penaltyIntent = /위약금|해약비|(?:해약|해지).*(?:얼마|비용)/u;
  const otpValidityMs = 180_000;
  const phoneConsent = '휴대폰 확인을 위해 이름과 휴대폰 번호를 이용해요. 개인정보 수집 및 이용에 동의하시겠어요?';
  const businessSmsScenarios = new Set([18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
  const businessRegistration = { label: '사업자등록번호', placeholder: '사업자등록번호 10자리', type: 'password', sample: '000-00-00000' };
  const smsAttemptLimit = (no) => [16, 17].includes(no) ? 3 : otpAttemptLimit;
  const partnerBenefitsUrl = 'https://www.skmagic.com/event/cardbenefit';
  const sampleIssuers = [
    { title: '신한카드', detail: '신용카드', kind: 'issuer', last4: '1234' },
    { title: 'KB국민카드', detail: '체크카드', kind: 'issuer', last4: '4321' }
  ];
  const samplePartner = {
    title: '제휴카드 혜택', detail: '이용실적에 따라 구독료 청구 할인', kind: 'partner'
  };
  const methodCards = {
    '등록 결제수단': { kind: 'saved', detail: '계약에 등록된 카드 또는 계좌', title: '등록 결제수단' },
    '신용·체크카드': { kind: 'credit', detail: '카드 등록 · PASS 본인인증', title: '신용·체크카드' },
    '카드': { kind: 'credit', detail: '신용카드·체크카드 · PASS 본인인증', title: '카드' },
    '일회성 납부수단': { kind: 'credit', detail: '카드·계좌이체·가상계좌', title: '일회성 납부수단' },
    '은행 계좌': { kind: 'transfer', detail: '자동이체 등록 · PASS 전자서명', title: '은행 계좌' },
    '실시간 계좌이체': { kind: 'transfer', detail: '계좌에서 바로 납부 · PASS 전자서명', title: '실시간 계좌이체' },
    '가상계좌': { kind: 'virtual', detail: '발급된 계좌로 직접 입금', title: '가상계좌' }
  };
  const savedCard = {
    title: '신한카드', masked: '••••-••••-••••-1234', kind: 'saved'
  };
  const savedAccount = {
    title: 'KB국민은행', masked: '••••-••••-4321', kind: 'transfer'
  };
  const sampleTransaction = {
    issuedOn: '2026-11-25',
    title: '2026년 11월 카드 결제', detail: '신한카드 · 끝자리 1234 · 29,900원', kind: 'payment-record',
    receiptItems: [
      { title: '대상 계약', detail: '직수 정수기 · WPU-1000' },
      { title: '결제 월', detail: '2026년 11월' },
      { title: '카드영수증 발행일', detail: '2026년 11월 25일' },
      { title: '납부 금액', detail: '29,900원' },
      { title: '납부 방법', detail: '카드 자동납부 · 신한카드 · 끝자리 1234' }
    ]
  };

  const registeredServiceProduct = { title: '직수 정수기', detail: 'WPU-1000', family: 'water', icon: 'water', kind: 'product' };
  const additionalServiceProducts = [
    { title: '비데', detail: 'BID-1000', family: 'bidet', icon: 'water', kind: 'product' },
    { title: '공기청정기', detail: 'ACL-1000', family: 'air', icon: 'power', kind: 'product' }
  ];
  const unavailableBillingScreens = { 1: 'S07', 2: 'S05', 3: 'changeNotFound', 4: 'chargeNotFound', 5: 'arrearsNotFound' };
  const serviceVisits = {
    water: { id: 'AS-261125-001', product: '직수 정수기', symptom: '정수 출수 안 됨', family: 'water', days: 2 },
    bidet: { id: 'ES-261125-002', product: '비데', service: '재설치', family: 'bidet', days: 7, subscription: true },
    split: { id: 'ES-261125-003', product: '비데', service: '분리', family: 'bidet', days: 5 },
    air: { id: 'AS-261125-004', product: '공기청정기', symptom: '전원이 켜지지 않음', family: 'air', days: 2 },
    oven: { id: 'AS-261125-005', product: '전기오븐', symptom: '온도 표시 오류', family: 'oven', days: 8 },
    dishwasher: { id: 'AS-261125-006', product: '식기세척기', symptom: '세척 중 멈춤', family: 'dishwasher', days: 10 }
  };
  const visitListScreens = { 13: 'S02', 14: 'S01', 15: 'S02', 34: 'visitList' };
  const serviceDocumentFixtures = {
    '일반 AS': { product: '직수 정수기', code: 'WPU-1000', date: '2026-11-25' },
    재설치: { product: '비데', code: 'BID-1000', date: '2026-11-24' },
    분리: { product: '비데', code: 'BID-1000', date: '2026-11-23' },
    '필터 서비스': { product: '공기청정기', code: 'ACL-1000', date: '2026-11-20' }
  };
  const carePaymentProduct = '공기청정기';
  const transferContracts = {
    '직수 정수기 · WPU-1000': { number: 'NC-261125-001', product: '직수 정수기', model: 'WPU-1000' },
    '공기청정기 · ACL-1000': { number: 'NC-261125-003', product: '공기청정기', model: 'ACL-1000' }
  };
  const transferLabel = ({ product }) => product + ' 명의변경 신청';
  const deliveryOrders = {
    water: { id: 'DL-261125-001', product: '직수 정수기', days: 5 },
    air: { id: 'DL-261125-002', product: '공기청정기', days: 8, type: 'created' },
    package: { id: 'DL-261125-003', product: '정수기·비데 패키지', components: '직수 정수기 · 비데', days: 13, type: 'package' }
  };
  const commonSymptoms = [
    { title: '작동·전원', detail: '전원, 소음, 오류 표시', icon: 'power', groups: [
      { title: '전원·조작', issues: [{ title: '전원이 켜지지 않아요' }, { title: '버튼이 작동하지 않아요' }] },
      { title: '소음·진동', issues: [{ title: '소리가 커졌어요' }, { title: '제품이 심하게 떨려요' }] },
      { title: '표시등·오류', issues: [{ title: '오류 코드가 표시돼요' }, { title: '표시등이 계속 깜빡여요' }] }
    ] },
    { title: '누수·안전', detail: '물샘, 연기, 타는 냄새', icon: 'warning', groups: [
      { title: '물샘(누수)', issues: [{ title: '물이 새요', outcome: 'urgent' }] },
      { title: '과열·연기', issues: [{ title: '연기나 타는 냄새가 나요', outcome: 'urgent' }, { title: '제품이 지나치게 뜨거워요', outcome: 'urgent' }] }
    ] },
    { title: '기타', detail: '다른 제품 증상', icon: 'tools', groups: [
      { title: '기타 증상', issues: [{ title: '위 항목에 없는 증상이에요' }] }
    ] }
  ];
  const productSymptoms = {
    water: [{ title: '물·급수', detail: '출수, 물맛, 물 온도', icon: 'water', groups: [
      { title: '출수', issues: [{ title: '물이 나오지 않아요', outcome: 'noWater' }, { title: '출수량이 줄었어요' }] },
      { title: '물맛·냄새', issues: [{ title: '물맛이나 냄새가 이상해요' }, { title: '물에 이물질이 보여요' }] },
      { title: '냉온수', issues: [{ title: '물 온도가 맞지 않아요' }] }
    ] }],
    bidet: [{ title: '교체/파손', detail: '노즐과 제품 부품', icon: 'tools', groups: [
      { title: '노즐', issues: [{ title: '노즐팁 빠짐' }] }
    ] }]
  };

  // Destinations follow the order of the option labels on each Figma screen.
  // @ starts a related scenario. $ invokes an on-screen interaction.
  const optionTargets = {
    1: { S01: ['S02'], S02: ['S03', 'S03'], S03: ['@3', '@7'], S08: ['S02'], S09: ['$handoff'] },
    2: { S01: ['S02'], S02: ['S03'], S03: ['@3', '@7'], S04: ['@5', '@3', '@7'], S06: ['S02'], S07: ['$handoff'] },
    3: { S02: ['S03', '$finish'], S04: ['S08'], S05: ['S08'], S06: ['$handoff'], S07: ['$handoff'] },
    4: { S01: ['S02'], S02: ['$savedPicker', '$issuerPicker', 'S05'], S03: ['$handoff'], S04: ['S07'], S05: ['S07'], S06: ['S07V'], S08: ['$handoff'], S09: ['$handoff'] },
    5: { S01: ['S02'], S02: ['S04', '$menu'], S03: ['$menu'], S04: ['$issuerPicker', 'S05T'], S05: ['S07'], S05T: ['S07'], S06: ['S08'], S07: ['$menu'], S09: ['$handoff'] },
    6: { S02: ['S03'], S03: ['$cardBenefits'], S04: ['S05', 'S06'] },
    7: { S01: ['S02'], S02: ['$contractPurpose'], S04: ['S05'], S05: ['S06'], S07: ['$handoff'], S08: ['$handoff'] },
    8: { S01: ['phoneInput', 'phoneInput'], S02: ['S04', '$otherProduct'], S03: ['@13', 'S04'], S04: ['$address', 'S05'], S05: ['$date', 'S06'], S07: ['@5'], S08: ['$handoff'] },
    9: { S01: ['phoneInput', 'phoneInput'], S02: ['S04', '$otherProduct'], S03: ['@13', 'S04'], S04: ['$address', 'S05'], S05: ['$date', 'S06'], S07: ['@5'], S08: ['S04', '$handoff'] },
    10: { S01: ['$transferPurpose'], S03: ['S06'], S04: ['@4'], S05: ['$handoff'], S06: ['$transferPerson', '$transferBusiness', 'S07'], S09: ['$handoff'] },
    11: { S01: ['S02'], S02: ['$symptom'], S04: ['$handoff'], S05: ['$selfHelp'], S06: ['@12', '$handoff', '$menu'], S07: ['$handoff'] },
    12: { S01: ['S02'], S03: ['@13', 'S04'], S04: ['$address', 'S05'], S05: ['$date', 'S06'], regAddrPass: ['S05'], S07: ['@5'], S08: ['S04', '$handoff'], S09: ['$handoff'] },
    13: { S02: ['S03'], S03: ['@14', '@15'], S04: ['@14', '@15'], S07: ['$handoff'] },
    14: { S01: ['S02'], S02: ['S03', 'S04', '$editSymptom', '$editPhone'], S03: ['$address', 'S10'], S04: ['$date', '$moreDates', 'S10'], S05: ['S10'], S06: ['$handoff'], S07: ['$handoff'], S08: ['S03', '$handoff'], S11: ['$handoff'] },
    15: { S02: ['S03'], S03: ['S04', 'S04', 'S04', 'S04', 'S04'], S04: ['S05', '$finish'], S07: ['$handoff'], S08: ['$handoff'] },
    16: { S02: ['S03'], S05: ['$handoff'], S06: ['$handoff'], S07: ['$menu', '$finish'] },
    17: { S02: ['S03'], S03: ['S04', 'S05', 'S06'], S04: ['$address', 'S07'], S05: ['$date', '$moreDates', 'S07'], S06: ['S08'], S09: ['S04', '$handoff'], S10: ['$handoff'] },
    18: { s2: ['$contactIdentity', '$contactIdentity', '$contactIdentity', 's3'], s4: ['s5', '$alternateContact'], s6: ['s3'] },
    19: { s1: ['s2', 's3', 's4'], s2: ['$billingPeriod', '$recurring'], s3: ['s7', '$delivery'], s4: ['$delivery', '$delivery', '$delivery'], s6: ['@4', '$finish'] },
    20: { s2: ['$terminationState'], s4: ['$delivery', '$delivery', '$delivery'] },
    21: { s2: ['$delivery', '$delivery', '$delivery'] },
    22: { s3: ['s4', 's4', 's4', 's4'], s4: ['$delivery', '$delivery', '$delivery'] },
    23: { s2: ['s3', 's4'], s3: ['$delivery', '$delivery', '$delivery'], s4: ['$slipDestination', '$slipDestination', '$slipDestination'], s5: ['$receiptPicker'] },
    24: { s1: ['s3', 's4', '$existingAccount'], s4: ['$delivery', '$delivery', '$delivery'], s7: ['@4'] },
    25: { s2: ['s5', 's5'], s4: ['@3', '$finish'], s5: ['s6', 's6'], s6: ['$handoff'] },
    26: { s2: ['$representative'], s3: ['s5', '$finish'], s4: ['@3', 's2'], s5: ['s7', 's7'], E7: ['@25'] },
    27: { s2: ['$splitAll', 's4'], s3: ['s2', '$finish'], s4: ['$splitSome'], E7: ['@25'] },
    28: { s1: ['s2', '$userDetails', 's4', 's5'], s2: ['s7'], passRetry: ['s7'], s3: ['s1'], s5: ['$handoff'], s6: ['@9'], s8: ['$resendUnavailable', '$finish'] },
    29: { s1: ['s2', 's6'], s3: ['$carrier'], s4: ['s5', '$filterAddress'] },
    30: { s3: ['s5'], s4: ['@4', '$finish'], s5: ['$handoff'], E7: ['@4'], E8: ['$handoff'] },
    31: { s1: ['s2', 's3'], s4: ['s5', '$finish'], s5: ['$handoff'], E6: ['$handoff'] },
    32: { s3: ['$handoff'], s4: ['@35', '@31'], s6: ['$handoff', '$finish'], E6: ['$handoff'] },
    33: { s1: ['s3', 's3', 's2'], s4: ['s3'], s5: ['s6', '$finish'] },
    34: { s5: ['s6', 's7'] },
    35: { s1: ['s2', 's2', 's2'], s6: ['s7', '$finish'] },
    36: { s1: ['s2', '@16'], s5: ['s6', 's8', '$finish'] },
    37: { s1: ['s3', 's3', 's3', 's3', 's3'], s2: ['s3', '$finish'], s5: ['s7', 's6'], s7: ['$delivery', '$delivery', '$delivery'] },
    38: { s3: ['$cancelOrder', 's2'] },
    39: { s1: ['s2', 's2', 's2'], reuse006Pass: ['$paymentLookup'] },
    40: { s5: ['s6', '$finish'], s7: ['s8', '$finish'] },
    41: { s3: ['$delivery', '$finish'] },
    42: { s1: ['s3', 'E7', 's6'], s4: ['s5', '$finish'] },
    43: { s1: ['s3', 's4', 's7', 's6'], s4: ['s5', 's7'] },
    44: { s1: ['s2', 's2', 's6'], s5: ['s6', '$finish'], s8: ['E8', '$finish'], E8: ['@34'] },
    45: { s1: ['s3', 's6', 's8'], s4: ['s5', 's7', '$finish'], s5: ['s6', 's6'], s6: ['s7'], E8: ['@7', '@10'] },
    46: { s1: ['s2', 's2'] },
    47: { s1: ['s3', 's5', 's6', 's7'] },
    48: { s1: ['s5', 's5', 's7'], s5: ['$delivery', '$delivery', '$delivery'], s7: ['$receiptEnabled', '$finish'] },
    49: { s4: ['s5', 's5', '$finish'] }
  };

  // Buttons required to continue between Figma screens whose static designs had no controls.
  const continuation = {
    1: { S07: [['다시 확인하기', 'S01']] },
    3: { S01: [['결제수단 선택', 'S03']] },
    4: { S02: [['가상계좌', 'S06']], S03: [['가상계좌', 'S06']] },
    5: { S04: [['등록 결제수단', '$savedPicker'], ['가상계좌', 'S06']] },
    6: { S01: [['제휴카드 보기', 'S02']] },
    7: { S03: [['위약금 조회', 'S04']] },
    10: { S07: [['신청 접수', 'S08']] },
    11: { S03: [['대행업체 확인', '@41']] },
    13: { S05: [['다시 확인하기', 'S01']] },
    16: { S03: [['계속하기', 'S07']] },
    18: { s1: [['연락 유형 선택', 's2']], s5: [['관련 상담 이어가기', '$relatedContact']] },
    20: { s1: [['계약 확인', 's2']] },
    21: { s1: [['계약 확인', 's2']], s3: [['상담사 연결', '$handoff']] },
    22: { s1: [['계약 제품', 's3'], ['일반 서비스', 's2']] },
    23: { s1: [['카드 결제 이력 확인', '$receiptPicker']] },
    25: { s1: [['지로 납부 계약 확인', 's2']] },
    26: { s1: [['계약 확인', 's2']] },
    27: { s1: [['계약 확인', 's2']] },
    30: { s1: [['방문 일정 확인', 's2']], s2: [['방문 담당자 연락 요청', 's5'], ['연락처 변경', 's6']] },
    32: { s1: [['보유 제품 확인', 's2']], s5: [['가입 안내 보기', 's6']] },
    33: { s2: [['전화 재연락 요청', 's3']] },
    34: { s1: [['접수 정보 확인', 's2']], s4: [['계속하기', 's5']] },
    35: { s3: [['계속하기', 's6']], s4: [['계속하기', 's6']], s5: [['계속하기', 's6']], s7: [['서비스 접수 시작', '$relatedService']] },
    36: { s4: [['계속하기', 's5']] },
    38: { s1: [['주문 확인', 's2']], s6: [['취소 요청 전달', '$handoff']] },
    39: { s1: [['미납요금 조회·납부', 's2'], ['면제·청구 금액 확인', 's2']], s6: [['미납요금 납부', '@5'], ['결제정보 변경', '@3']], s8: [['상담사 연결', '$handoff']] },
    40: { s1: [['해약 신청 확인', 's2']], s6: [['계속하기', 's8']] },
    41: { s2: [['문자 발송 안내', 's3']] },
    43: { s7: [['판매처 상담 문의', '$handoff']] },
    44: { s3: [['설치 가능 여부 확인', 's4']], s4: [['계속하기', 's5']], s7: [['계속하기', 's8']] },
    45: { s3: [['계속하기', 's4']], s8: [['해약·명의변경 안내', 'E8']] },
    46: { s3: [['설치 주문 취소 안내', '@38']] },
    47: { s5: [['결제정보 변경', '@3']], s8: [['상담사 연결', '$handoff']] },
    48: { s3: [['납부방법 변경 안내', 's4']], s4: [['결제정보 변경', '@3']] },
    49: { s1: [['휴대폰으로 확인', 's2']], s3: [['다시 확인하기', 's2']] }
  };

  const inputTargets = {
    6: { S05: '$menu' }, 8: { S04: 'S05' }, 9: { S04: 'S05' }, 11: { S02: '$symptom' },
    12: { S01: 'S02', S04: 'S05' }, 14: { S03: 'S10', S05: 'S10' },
    17: { S04: 'S07', S06: 'S08' }, 18: { s3: 's4' }, 20: { s3: 's4' }, 22: { s2: 's3' },
    28: { s4: 's7' }, 29: { s6: 's7' }, 30: { s6: '$contactChanged' },
    31: { s2: 's4', s3: 's5' }, 32: { s2: 's5' }, 33: { s3: 's5' }, 34: { s2: 's4', s3: 's4' },
    35: { s2: '$costResult' }, 36: { s2: 's4', s6: 's7' }, 37: { s3: 's5', s6: 's7' }, 38: { s2: 's3' },
    39: { s2: 'reuse006Pass' }, 40: { s2: 's5' }, 41: { s1: '$serviceProvider' },
    43: { s6: 's7' }, 44: { s2: '$installationResult', s6: 's7' }, 46: { s2: '$refundResult' },
    47: { s6: '$refundRegistered', s7: 's8' }
  };

  const authFailures = {
    1: { S01: 'S08', S08: 'S09' }, 2: { S01: 'S06', S06: 'S07' },
    3: { S04: 'S07', S05: 'S07' }, 4: { S01: 'S09', S04: 'S09', S05: 'S09' },
    5: { S01: 'S09', S05: 'S09', S05T: 'S09' }, 7: { S01: 'S08' }, 10: { S01: 'S09' },
    12: { regAddrPass: 'S09' }, 28: { s2: 'passRetry', passRetry: 's3' }, 39: { reuse006Pass: 's3' }
  };
  const freshPassScreens = {
    3: ['S04'],
    4: ['S04', 'installmentCard', '$registeredPaymentApproval'],
    5: ['S05', 'installmentCard', '$registeredPaymentApproval'],
    28: ['s2', 'passRetry'], 45: ['prepaidCardConfirm']
  };

  const phoneSuccess = { 8: 'S02', 9: 'S02', 12: 'S04', 13: 'S02', 14: 'S01', 15: 'S02', 16: 'S02', 17: 'S02', 49: 'consentCustomerLookup' };
  const phoneFailures = { 8: 'S08', 9: 'S08', 12: 'S09', 13: 'S07', 14: 'S11', 15: 'S08', 16: 'S06', 17: 'S10', 49: 'consentAuthFailed' };
  const dateScenarios = new Set([8, 9, 12, 14, 17]);
  const schedulingScreens = { 8: 'S05', 9: 'S05', 12: 'S05', 14: 'S04', 17: 'S05', 36: 's6' };
  const pairedDateKeys = { split: 'splitDate', reinstall: 'reinstallDate' };
  const scheduleRequests = new Set(['S06', 'pairResult', '$commitVisitChange', '$commitDeliveryChange', 's7']);
  const addressScreens = new Set(['8:S04', '9:S04', '12:S04', '14:S03', '17:S04']);

  const fromLabel = (label, placeholder, type = 'text', sample = '') => ({ label, placeholder, type, sample });
  const fieldTemplates = {
    name: fromLabel('이름', '이름 입력', 'text', '김매직'),
    bank: fromLabel('은행', '은행명 입력', 'text', 'KB국민은행'),
    phone: fromLabel('휴대폰 번호', '010-0000-0000', 'tel', demoPhone),
    address: fromLabel('주소', '시·구·동 또는 도로명 입력', 'text', demoAddress),
    email: fromLabel('이메일 주소', 'name@example.com', 'email', 'magic@example.com'),
    fax: fromLabel('팩스 번호', '지역번호를 포함해 입력', 'tel', '02-0000-1234'),
    date: fromLabel('희망 날짜', '', 'date', '2026-11-30'),
    product: fromLabel('제품명 또는 모델명', '예: 직수 정수기', 'text', '직수 정수기'),
    contract: fromLabel('계약 또는 제품명', '예: 직수 정수기 계약', 'text', '직수 정수기 계약'),
    description: fromLabel('요청 내용', '내용을 입력해 주세요', 'text', '방문 전에 연락해 주세요.'),
    otp: fromLabel('인증번호', '6자리 인증번호 입력', 'password'),
    symptom: fromLabel('접수 증상', '예: 물이 나오지 않아요', 'text', '정수기에서 물이 나오지 않아요')
  };

  function fieldsFor(no, screen, context) {
    const key = `${no}:${screen.id}`;
    const custom = {
      '4:S06': ['bank', 'phone'], '5:S06': ['bank', 'phone'],
      '7:S05': ['date'], '12:S01': ['product', 'symptom'],
      '17:S06': ['description'],
      '18:s3': ['phone', 'description'], '20:s3': ['description', 'date'], '22:s2': ['name', 'phone'],
      '28:s2': ['phone'], '28:s4': ['email'], '29:s6': ['address', 'phone'], '30:s6': ['phone'], '33:s3': ['phone', 'name'],
      '34:s2': ['phone', 'name', 'address'], '34:s3': ['name', 'address'], '35:s2': ['product'],
      '36:s2': ['contract'], '36:s6': ['date'], '37:s3': ['contract'], '37:s6': ['date'],
      '38:s2': ['contract', 'description'], '39:s2': ['contract'], '40:s2': ['contract'], '41:s1': ['product'],
      '43:s6': ['description'], '44:s2': ['product', 'description'], '44:s6': ['address', 'date', 'phone'],
      '46:s2': ['contract'], '47:s6': ['name', 'description'], '47:s7': ['description']
    };
    if (screen.fields?.length) return screen.fields.map((field) => figmaField(field, screen));
    if (addressScreens.has(key)) {
      return no === 14 || no === 17 ? ['address'] : ['address', 'phone'];
    }
    if (custom[key]) return custom[key];
    if (key === '6:S05' || key === '37:s7') return [];
    if (screen.kind !== 'input') return [];
    if (key === '32:s2') return [fromLabel('제품 제조번호', screen.placeholder, 'text', 'SKIX-2026-0123')];
    if (key === '31:s2' || key === '31:s3') return ['product'];
    return screen.placeholder ? [{ ...fieldTemplates.description, placeholder: screen.placeholder }] : [];
  }

  function figmaField(field, screen) {
    const label = field.label;
    if (/인증번호/.test(label)) return 'otp';
    if (/휴대폰/.test(label)) {
      return screen.id === 'phoneConfirm' ? { ...fieldTemplates.phone, readonly: true } : 'phone';
    }
    if (label === '이름') return 'name';
    if (/카드번호/.test(label)) return fromLabel(label, '숫자 16자리', 'password', '0000000000001234');
    if (/유효기간/.test(label)) return fromLabel(label, 'MM / YY', 'password', '12 / 30');
    if (/생년월일/.test(label)) return fromLabel(label, 'YYMMDD', 'password', '900101');
    if (/계좌번호/.test(label)) return fromLabel(label, '숫자만 입력', 'password', '000000001234');
    if (/할부/.test(label)) return { ...fromLabel(label, '', 'text', '일시불'), value: '일시불', readonly: true, required: false };
    return fromLabel(label, field.value, 'text', field.value);
  }

  function normalize(text) {
    return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  function maskNumber(phone) {
    const digits = phone.replace(/\D/g, '');
    return `${digits.slice(0, digits.startsWith('02') ? 2 : 3)}-••••-${digits.slice(-4)}`;
  }

  function paymentContractDisplay(value) {
    return String(value ?? '').replace(/\d(?:[\d -]*\d)?/g, (number) => {
      const digits = number.replace(/\D/g, '');
      return digits.length > 4 ? `••••-${digits.slice(-4)}` : number;
    });
  }

  function giroContractKey(name) {
    const key = normalize(name).replace(/계약$/, '');
    if (/^(?:직수정수기|정수기|wpu1000|ct250601001)$/.test(key)) return 'water';
    if (/^(?:공기청정기|acl1000|ct250901001)$/.test(key)) return 'air';
    return /^(?:비데|bid1000)$/.test(key) ? 'bidet' : key;
  }

  const paymentGroupProducts = new Map([['water', '직수 정수기'], ['air', '공기청정기'], ['bidet', '비데']]);
  const paymentGroupFixtures = new Map([
    ['water', { instrument: savedCard, paymentDetails: 'ordinaryPaymentDetails' }],
    ['air', { instrument: savedAccount, paymentDetails: 'airPaymentDetails' }],
    ['bidet', {}],
    ['sk261125026', { instrument: savedCard, attemptedToday: true }],
    ['sk261125027', { instrument: savedAccount }],
    ['sk261125028', { giro: true }],
    ['sk261125029', { instrument: savedCard, existingGroup: true }]
  ]);
  const terminationDocumentFixtures = new Map([
    ['water', { label: '직수 정수기', stage: 'inquiry' }],
    ['air', { label: '공기청정기', stage: 'inquiry' }],
    ['sk261125020', { label: 'SK-••••-5020', stage: 'finalized' }],
    ['sk261125021', { label: 'SK-••••-5021', stage: 'finalized' }],
    ['sk261125022', { label: 'SK-••••-5022', stage: 'returned' }],
    ['sk261125023', { label: 'SK-••••-5023', stage: 'awaitingReturn' }]
  ]);
  const terminationStageLabels = {
    inquiry: '해약 신청 전', finalized: '해약 확정',
    returned: '제품 회수 완료 · 해약 미확정', awaitingReturn: '제품 회수 전'
  };
  const handoffSummaryScreens = {
    3: ['cashReceiptPaymentChangeReview'],
    28: ['s8', 'renameEvidenceReview', 'customerBusinessNameReview'],
    30: ['careRequested'],
    33: ['s6'],
    34: ['s6'],
    36: ['s8'],
    38: ['s4', 's5', 'orderHandoff'],
    39: ['payment20PayReview', 'payment20ChangeReview', 'duplicateDepositReview'],
    40: ['s6', 's8', 'refundRequest'],
    42: ['membershipReplacementReview', 'membershipTerminationReview'],
    45: ['prepaidPendingPayment', 'prepaidRestartReview'],
    47: ['refundAccountReview', 'switchRefundAccountReview', 'switchCancellation', 's8'],
    48: ['receiptOneTimeReview']
  };

  function receiptReason(value) {
    return paymentContractDisplay(value).replace(/[^\s@]+@[^\s@]+\.[^\s@]+/gu, '•••@•••');
  }

  function mergeContractList(value) {
    return String(value ?? '').split(/[,，]/).map((contract) => contract.trim()).filter(Boolean);
  }

  function customerAddressDistrict(address) {
    const district = /^(?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|[가-힣]{2,7}도)\s+)?[가-힣]{1,8}(?:시|군|구)(?:\s+[가-힣]{1,8}구)?(?=\s|$)/u.exec(address)?.[0];
    return district ? `${district} •••` : '상세 주소 비공개';
  }

  const initialCustomerProfile = {
    '계약자 이름': '김○○',
    '계약자 휴대폰 번호': '010-••••-1234',
    '계약자 유선 전화번호': '02-••••-2710',
    '계약자 주소': '서울 동작구 •••',
    '제품 사용 주소': '서울 영등포구 •••',
    '사용자 이름': '이○○',
    '사용자 휴대폰 번호': '010-••••-5678',
    '세금계산서 수신 이메일': 'm••@example.com'
  };
  const customerEditScreens = {
    s2: { result: 's7', fields: { '계약자 휴대폰 번호': '휴대폰 번호' } },
    s4: { result: 'emailSaved', fields: { '세금계산서 수신 이메일': '이메일 주소' } },
    customerContractAddress: { result: 'contractAddressSaved', fields: { '계약자 주소': '주소' } },
    customerAddress: { result: 'addressSaved', fields: { '제품 사용 주소': '주소' } },
    customerUserName: { result: 'userNameSaved', fields: { '사용자 이름': '이름' } },
    customerUserPhone: { result: 'userPhoneSaved', fields: { '사용자 휴대폰 번호': '휴대폰 번호' } },
    customerUserBoth: { result: 'userSaved', fields: { '사용자 이름': '이름', '사용자 휴대폰 번호': '휴대폰 번호' } },
    customerLandline: { result: 'landlineSaved', fields: { '계약자 유선 전화번호': '유선 전화번호' } }
  };
  const customerProfileSections = {
    s1: Object.keys(initialCustomerProfile),
    customerAddressUser: ['계약자 주소', '제품 사용 주소', '사용자 이름', '사용자 휴대폰 번호'],
    customerUser: ['사용자 이름', '사용자 휴대폰 번호'],
    renameEvidence: ['계약자 이름'],
    representativeEvidence: ['계약자 이름'],
    passRetry: ['계약자 휴대폰 번호']
  };
  const paymentEditDetails = new Set(['ordinaryPaymentDetails', 'airPaymentDetails', 'bundlePaymentDetails', 'dishwasherPaymentDetails',
    'naverPaymentDetails', 'membershipPaymentDetails', 'electricPaymentDetails']);
  const paymentEditSteps = new Set(['applyNextMonth', 'applyNextMonthBundle', 'applyThisMonth', 'applyThisMonthSingle', 'S02', 'S03', 'S04', 'S05', '$auth']);
  const visitEditFields = {
    S03: '방문 주소', visitAddressConfirm: '방문 주소', moveDateForChange: '방문 예정일', S04: '방문 예정일', S05: '방문 연락처',
    editSymptomPicker: '접수 증상', customSymptom: '접수 증상', editSymptomConfirm: '접수 증상'
  };
  const deliveryEditFields = {
    packageAddressChange: ['배송지', '배송일자'], packageDateChange: ['배송지', '배송일자'],
    S04: ['배송지'], deliveryAddressConfirm: ['배송지'],
    requestedDeliveryDate: ['배송일자'], S05: ['배송일자'], S06: ['배송일자'], noDeliveryDates: ['배송일자']
  };

  function maskCustomerField(title, value) {
    if (title.endsWith('주소')) return customerAddressDistrict(value);
    if (title.endsWith('이름')) return Array.from(value)[0] + '○○';
    if (title.endsWith('이메일')) return value.replace(/^(.).*?@/u, '$1••@');
    return value.replace(/\D/g, '').length >= 9 ? maskNumber(value) : '번호 비공개';
  }

  function prepaidRefundContractDisplay(value) {
    if (/^(?:직수정수기(?:계약)?|wpu1000)$/.test(normalize(value))) return '직수 정수기 · WPU-1000';
    if (/^SK-261125-\d{3}$/i.test(value)) return paymentContractDisplay(value.toUpperCase());
    return undefined;
  }

  function neighborhood(address) {
    const district = /^(.*?(?:시|도|구|군|읍|면|동|리))(?=\s|$)/.exec(address);
    const locality = /^(.*?(?:읍|면|동|리))(?=\s|$)/.exec(address);
    return locality?.[1] || district?.[1] || '등록한 주소';
  }

  function validationError(field, input) {
    if (field.readonly) return '';
    if (!input) return field.required ? `${field.label} 항목을 입력해 주세요.` : '';
    if (field.options?.length) {
      const key = field.label === '정기 발송일'
        ? (value) => normalize(value).replace(/^매월/, '').replace(/^(\d+)일$/, '$1') : normalize;
      const allowed = field.options.some((choice) => (typeof choice === 'string' ? [choice] : [choice.value, choice.label])
        .some((value) => typeof value === 'string' && key(value) === key(input)));
      if (!allowed) return field.label === '정기 발송일'
        ? '정기 발송일은 12일부터 28일까지 또는 말일 중에서 선택해 주세요.' : '안내된 항목 중에서 선택해 주세요.';
    }
    const number = /^\d+(?:[ \t-]+\d+)*$/.test(input) ? input.replace(/\D/g, '') : '';
    const dialInput = input.replace(/^\((0\d{1,2})\)\s*/, '$1 ');
    const phone = /^\d+(?:[ \t-]+\d+)*$/.test(dialInput) ? dialInput.replace(/\D/g, '') : '';
    const mobile = /^(?:010\d{8}|01[16789]\d{7,8})$/.test(phone);
    const landline = /^(?:02\d{7,8}|0[3-6]\d{8,9}|070\d{8})$/.test(phone);
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) return '이메일 주소 형식을 확인해 주세요.';
    if (/휴대폰/.test(field.label) && !mobile) return '휴대폰 번호를 확인해 주세요.';
    if (field.label === '유선 전화번호') {
      if (mobile) return '휴대폰 번호는 ‘계약자 휴대번호 변경’에서 입력해 주세요.';
      if (!landline) return '지역번호를 포함한 유선 전화번호를 입력해 주세요.';
    }
    if (field.label === '방문 연락처' && !mobile) return '휴대폰 번호를 확인해 주세요.';
    if (field.label === '연락요청번호' && !mobile && !landline) {
      return '휴대폰 번호나 지역번호를 포함한 전화번호를 입력해 주세요.';
    }
    if (/팩스|FAX/i.test(field.label) && !/^0\d{8,10}$/.test(phone)) return '지역번호를 포함한 팩스 번호를 입력해 주세요.';
    if (/카드번호/.test(field.label) && !/^\d{15,16}$/.test(number)) return '카드번호는 숫자 15~16자리로 입력해 주세요.';
    if (/사업자등록번호/.test(field.label) && !/^\d{10}$/.test(number)) return '사업자등록번호는 숫자 10자리로 입력해 주세요.';
    if (field.type !== 'date' && /생년월일|인증번호/.test(field.label) && !/^\d{6}$/.test(input)) return '숫자 6자리를 입력해 주세요.';
    if (/계좌번호/.test(field.label) && !/^\d{8,16}$/.test(number)) return '계좌번호는 숫자 8~16자리로 입력해 주세요.';
    if (/유효기간/.test(field.label) && !/^(0[1-9]|1[0-2])\s*\/?\s*\d{2}$/.test(input)) {
      const format = field.placeholder === 'MMYY' ? 'MMYY' : 'MM/YY';
      return `유효기간을 ${format} 형식으로 입력해 주세요.`;
    }
    if (field.type === 'date') {
      const date = new Date(`${input}T12:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.';
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== input) {
        return '달력에 있는 날짜를 입력해 주세요.';
      }
      if (field.minAge) {
        const today = estimateDateRange().today;
        if (input > (`${Number(today.slice(0, 4)) - field.minAge}` + today.slice(4))) {
          return `만 ${field.minAge}세 이상이어야 해요. 생년월일을 확인해 주세요.`;
        }
      }
    }
    if (/(?:이름|주소|제조번호|제품명|모델명)/.test(field.label) && input.length < 2) return `${field.label} 항목을 확인해 주세요.`;
    return '';
  }

  function dateLabel(iso) {
    const date = new Date(`${iso}T12:00:00+09:00`);
    return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' })
      .format(date).replace(/일\s*/, '일');
  }

  function offsetDate(iso, days) {
    const date = new Date(iso + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function nextWeekday(iso) {
    const day = new Date(iso + 'T12:00:00Z').getUTCDay();
    return offsetDate(iso, day === 5 ? 3 : day === 6 ? 2 : 1);
  }

  function counselorIsAvailable(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Seoul', weekday: 'short', hour: '2-digit', hourCycle: 'h23'
    }).formatToParts(now);
    const weekday = parts.find(({ type }) => type === 'weekday').value;
    const hour = Number(parts.find(({ type }) => type === 'hour').value);
    return !['Sat', 'Sun'].includes(weekday) && hour >= 9 && hour < 18;
  }

  function billingLookupTarget(no) {
    if (!billingContractScreens[no]) return undefined;
    return auditFlows[no]?.screens?.S01?.actions?.find(([label]) => label === 'PASS 본인인증')?.[1];
  }

  function isBillingContractList(no, screenId) {
    return screenId === billingContractScreens[no] || no === 7 && screenId === 'S02' || no === 1 && screenId === 'monthlyPaymentList';
  }

  function serviceProviderFor(product) {
    const key = normalize(product ?? '');
    if (/필립스|커피머신|에스프레소머신/.test(key)) return '필립스';
    if (/삼성전자|삼성|에어컨|의류관리기|에어드레서|의류건조기|냉장고|텔레비전|제트봇|세탁기|^tv/.test(key)) return '삼성전자';
    if (!/eonb450/.test(key) && /경동나비엔|가스레?인지|가스렌지|전기레?인지|전기렌지|인덕션|하이라이트|하이브리드(?:전기)?(?:레?인지|렌지)|전기오븐/.test(key)) return '경동나비엔';
    return '';
  }

  function estimateDateRange() {
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    const end = new Date(today + 'T12:00:00Z');
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay));
    return { today, until: end.toISOString().slice(0, 10) };
  }

  function membershipOptOutDeadlinePassed() {
    return estimateDateRange().today.slice(0, 7) >= auditFlows[42].membershipExpiryMonth;
  }

  function searchScore(scenario, query) {
    const direct = /^(?:no\.?\s*)?(\d{1,2})(?:번)?$/i.exec(query.trim());
    if (direct) return Number(direct[1]) === scenario.no ? 1000 : 0;
    const consultation = /^상담\s*코드\s*[:#]?\s*(\d+)$/u.exec(query.trim());
    if (consultation) return scenario.consultationCode?.split('/').some((code) => code.trim() === consultation[1]) ? 1000 : 0;
    const compact = normalize(query);
    if (!compact) return 0;
    const firstPhaseCode = scenario.firstPhaseScenario?.split(' ', 1)[0];
    if (firstPhaseCode && normalize(firstPhaseCode) === compact) return 1000;
    const terms = new Set([scenario.displayTitle, scenario.title, ...(scenario.keywords ?? []),
      ...scenario.screens.map((screen) => screen.customer)].map(normalize).filter((term) => term.length > 1));
    if (terms.has(compact)) return 200 + compact.length;
    const matches = [...terms].filter((term) => compact.includes(term));
    const aliasScore = matches.length ? Math.max(...matches.map((term) => term.length)) + 4 : 0;
    let ruleScore = 0;
    for (const rule of scenario.intentRules ?? []) {
      const matchedLengths = rule.map((group) => Math.max(0, ...group.map(normalize)
        .filter((term) => term && compact.includes(term)).map((term) => term.length)));
      if (matchedLengths.every((length) => length > 0)) {
        ruleScore = Math.max(ruleScore, 2 * rule.length + matchedLengths.reduce((sum, length) => sum + length, 0));
      }
    }
    const partial = compact.length > 1 && [...terms].some((term) => term.includes(compact)) ? 1 : 0;
    return Math.max(aliasScore, ruleScore, partial) + 0.01 * matches.length;
  }

  function rankedScenarios(scenarios, text) {
    return scenarios.map((scenario) => ({ scenario, score: searchScore(scenario, text) }))
      .filter((match) => match.score > 0)
      .sort((a, b) => b.score - a.score || a.scenario.no - b.scenario.no);
  }

  function nextOtp(previous) {
    const numbers = new Uint32Array(1);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(numbers);
    else numbers[0] = Math.floor(Math.random() * 0x100000000);
    const generated = 100000 + numbers[0] % 900000;
    return String(String(generated) === previous ? 100000 + (generated - 99999) % 900000 : generated);
  }

  class SKIXChat {
    #sessionIdentity = null;
    #pendingIdentity = null;
    #transferApplications = new Map([['NC-261125-001', transferContracts['직수 정수기 · WPU-1000']]]);
    #consentSettings = {};
    #enabledCashReceiptContracts = new Set();
    #membershipOptOut = false;
    #transferPayment = {};
    #customerProfile;
    #editedPaymentMethods = {};
    #settledBillPayments = new Map();
    #filterAddresses = new Map();
    #serviceUpdates = new Map();
    static screeningCallback(message) {
      const text = normalize(String(message ?? ''));
      if (!/(?:구독|렌탈|계약).{0,25}심사|심사.{0,12}(?:구독|렌탈|계약)/u.test(text)) return false;
      const callback = /(?:전화|연락|해피콜|통화).{0,12}(?:못받|놓쳤|부재|재요청|재연락)|(?:다시|부재중).{0,10}(?:전화|연락|해피콜|통화)|(?:전화|연락|해피콜)(?:를|을)?(?:다시)/u.test(text);
      const decision = /심사(?:를|을)?(?:진행|승인|통과|완료|시작|대행|대신|해줘|해주세요)/u.test(text);
      return callback && !decision;
    }

    static inboundReviewReply(message) {
      const text = normalize(String(message ?? ''));
      if (!/(?:구독|렌탈|계약).{0,25}심사|심사.{0,12}(?:구독|렌탈|계약)/u.test(text) || SKIXChat.screeningCallback(text)) return '';
      return '구독 심사나 진행 상황은 신청하신 판매처 또는 상담사가 확인해 드려요. 가입 방법이나 담당자 연락 요청을 확인하실 수 있어요.';
    }

    static corporateReply(message) {
      const text = String(message ?? '').normalize('NFKC');
      const subject = normalize(text)
        .replace(/법인(?:용)?(?:신용|체크)?카드/g, '')
        .replace(/(?:법인(?:사업자|고객|회원|계약|명의|직원)?|(?:회사|기업|기관|단체)(?:의)?(?:명의|계약|계정|고객|사업자))[은는이가을를]?(?:아니고|아니라|아닙니다|아니에요|아닌|말고|빼고|제외하고|제외한)/g, '');
      const entity = /법인|주식회사|유한책임회사|유한회사/u.test(subject)
        || /(?:회사|기업|기관|단체)(?:의)?(?:명의|계약|계정|고객|사업자|구독|렌탈|견적|전용|로그인)/u.test(subject)
        || /기업(?:의)?(?:문의|상담|회원)/u.test(subject)
        || /\b(?:b[\s-]*2[\s-]*b|corporate)\b|(?:^|\s)\(주\)(?=\s|[가-힣])/iu.test(text);
      return entity ? '현재 이 상담은 개인과 개인사업자 고객만 이용할 수 있어요.' : '';
    }

    constructor(scenarios = [], { publicScenarios = scenarios } = {}) {
      this.scenarios = [...scenarios];
      this.publicScenarios = [...publicScenarios];
      this.reset();
    }

    reset({ preserveIdentity = false } = {}) {
      if (!preserveIdentity) {
        this.#sessionIdentity = null;
        this.#transferApplications = new Map([['NC-261125-001', transferContracts['직수 정수기 · WPU-1000']]]);
        this.#consentSettings = {};
        this.#enabledCashReceiptContracts.clear();
        this.#membershipOptOut = false;
        this.#transferPayment = {};
        this.#customerProfile = { ...initialCustomerProfile };
        this.#editedPaymentMethods = {};
        this.#settledBillPayments.clear();
        this.#filterAddresses.clear();
        this.#serviceUpdates.clear();
      }
      this.history = [];
      this.messages = [{ role: 'bot', text: welcome }];
      this.clearWorkflow();
      this.resolving = new Set();
      return this.getState();
    }

    clearWorkflow() {
      this.#pendingIdentity = null;
      this.scenario = null;
      this.screen = null;
      this.context = {};
      this.fields = [];
      this.candidates = [];
    }

    getState() {
      const actions = this.actionList();
      const smsApplicant = this.smsApplicantState(actions);
      // Address search is an intermediate helper. It remains available during input.
      const submissions = this.fields.some((field) => !field.readonly)
        ? actions.filter((action) => action.requiresFields && action.target !== '$address') : [];
      const [submission] = submissions;
      const method = this.passMethod(submission?.label ?? '');
      const opensApproval = method === 'PASS 전자서명'
        || method === 'PASS 본인인증' && !this.isReusablePass(this.screen.id);
      const confirmsOtp = ['$verifyOtp', '$auditVerifyOtp'].includes(submission?.target);
      const lookupOnInput = this.screen?.lookupOnSubmit || this.screen?.advanceOnSubmit;
      const advancesOnInput = lookupOnInput && !opensApproval && !confirmsOtp;
      const inputSubmitActionId = submissions.length === 1 && !submission.disabled && advancesOnInput ? submission.id : null;
      return {
        scenario: this.scenario,
        screen: this.screen,
        selection: this.activeSelection(),
        selectedDate: this.selectedScheduleDate(),
        scheduleCalendar: this.scheduleCalendar(actions),
        bookingReview: this.serviceBookingReview(),
        messages: [...this.messages],
        actions: actions.map(({ target, ...action }) => action),
        inputSubmitActionId,
        fields: this.fields.map((field) => ({ ...field })),
        smsApplicant,
        verification: this.context.otpCode && this.#pendingIdentity?.code === this.context.otpCode
          && this.fields.some((field) => field.label === '인증번호')
          ? { kind: 'sms', code: this.context.otpCode } : null,
        placeholder: this.screen?.placeholder || defaultPlaceholder,
        secure: Boolean(this.screen?.secure || this.screen?.id === '$auth' || this.fields.some((field) => field.type === 'password')),
        inputDisabled: Boolean(this.fields.length || ['internal-only', 'closed'].includes(this.screen?.kind)
          || this.screen?.id === '$auth' || smsApplicant?.stage === 'consent'),
        canBack: this.history.length > 0,
        detail: this.screen?.condition || '',
        demoCases: this.scenario?.screens.filter((screen) => screen.id !== this.screen?.id).map((screen) => ({
          id: screen.id, label: screen.condition, kind: screen.kind
        })) ?? []
      };
    }

    smsApplicantState(actions) {
      const id = this.screen?.id;
      const type = this.context.smsApplicantType ?? null;
      if (['$nativeSmsConsent', '$auditSmsConsent'].includes(id)) return { stage: 'consent', type: null };
      if (id === '$phoneConsentDeclined') return { stage: 'declined', type: null };
      if (['$phoneConfirmationFailed', 'deliveryPhoneFailed', 'consentAuthFailed'].includes(id)) return { stage: 'failed', type };
      if (actions.some(({ target }) => target === '$sendOtp' || target === '$auditSendOtp')) {
        return { stage: 'intake', type };
      }
      if (actions.some(({ target }) => target === '$verifyOtp' || target === '$auditVerifyOtp')) {
        const phone = this.#pendingIdentity?.phone;
        return {
          stage: 'code', type,
          maskedPhone: phone ? maskNumber(phone) : null,
          expiresAt: this.context.otpExpiresAt ?? null,
          attemptsRemaining: smsAttemptLimit(this.scenario.no) - (this.context.otpTries ?? 0)
        };
      }
      return null;
    }

    supportsBusinessSms() {
      return this.scenario.phase === '1차' || businessSmsScenarios.has(this.scenario.no);
    }

    find(query) {
      if (SKIXChat.corporateReply(query)) return [];
      return rankedScenarios(this.publicScenarios, String(query ?? '')).map(({ scenario }) => scenario);
    }

    remember() {
      this.history.push({
        scenario: this.scenario, screen: this.screen, length: this.messages.length,
        context: { ...this.context }, fields: this.fields.map((field) => ({ ...field })), candidates: [...this.candidates]
      });
    }

    goBack() {
      const previous = this.history.pop();
      if (!previous) return this.getState();
      this.messages.length = previous.length;
      this.scenario = previous.scenario;
      this.screen = previous.screen;
      this.context = previous.context;
      this.fields = previous.fields;
      this.candidates = previous.candidates;
      return this.getState();
    }

    start(no, customerText) {
      if (!this.publicScenarios.some((scenario) => scenario.no === Number(no))) return this.getState();
      this.remember();
      this.openScenario(no, customerText, true);
      return this.getState();
    }

    openScenario(no, customerText, echo) {
      const scenario = this.scenarios.find((item) => item.no === Number(no));
      if (!scenario) return;
      const previous = this.context;
      this.#pendingIdentity = null;
      const previousNo = this.scenario?.no;
      const reuseServiceDetails = previousNo === 11 && scenario.no === 12
        && previous.serviceProduct && previous.serviceSymptom;
      const visitCallbackLink = previous.serviceVisit && ((previousNo === 13 && scenario.no === 34)
        || (previousNo === 34 && scenario.no === 13));
      const duplicateVisitLink = !echo && scenario.no === 13 && [8, 9, 12].includes(previousNo)
        && previous.phoneVerified && customerText === '접수내역 보기' && previous.duplicateVisit;
      const reuseVisit = !echo && previous.phoneVerified && ((scenario.no === 13 && ([14, 15].includes(previousNo)
        || previousNo === 12 && this.isKnownSessionOwner() || duplicateVisitLink))
        || ([13, 14].includes(previousNo) && [14, 15].includes(scenario.no) && previous.serviceVisit) || visitCallbackLink);
      const billingEntry = billingLookupTarget(scenario.no);
      const singleContract = this.demoBillingContractCount(scenario.no) === 1
        ? this.billingSingleContract(scenario.no, auditFlows[scenario.no].screens[billingContractScreens[scenario.no]]) : null;
      const reuseBilling = !echo && previous.billingVerified && billingEntry
        && (this.demoBillingContractCount(previousNo) !== 1 || singleContract)
        && (!this.demoPaymentEditCase() || scenario.no === 3);
      const depositReceipt = !echo && previousNo === 1 && scenario.no === 39 && previous.billingVerified
        ? this.screen?.id === 'reviewedCurrentPayment' ? previous.verifiedMonthReceipt
          : previous.product === '직수 정수기' ? auditFlows[1]?.screens?.S04?.items : undefined
        : undefined;
      const alreadyChosePaymentEdit = reuseBilling && previousNo === 1 && scenario.no === 3
        && customerText === '결제정보 변경' && ['S03', 'airPaymentDetails'].includes(this.screen?.id);
      this.scenario = scenario;
      this.context = { request: customerText || '' };
      if (alreadyChosePaymentEdit) this.context.continuePaymentEdit = true;
      if (!echo && previousNo === 30 && scenario.no === 4 && previous.phoneVerified && this.screen?.id === 'E7') {
        this.context.carePaymentReturn = previous;
      }
      const originalEntry = scenario.no === 6 && this.partnerCards().length
        ? scenario.screens.find((screen) => screen.id === 'S02') ?? scenario.screens[0]
        : scenario.screens[0];
      if (reuseServiceDetails) {
        this.context.serviceProduct = previous.serviceProduct;
        this.context.serviceSymptom = previous.serviceSymptom;
      }
      let entry = reuseServiceDetails ? this.serviceRegistrationEntry() : auditFlows[scenario.no]?.entry;
      if (!echo && scenario.no === 28 && previous.phoneVerified && this.isKnownSessionOwner()) {
        if (previousNo === 29 && customerText === '계약자 주소도 변경' && previous.filterContract) {
          this.applyVerifiedIdentity();
          entry = 'customerContractAddress';
        } else if (previousNo === 30 && previous.careContract &&
          ['주소 변경 절차 확인', '연락처 변경 절차 확인'].includes(customerText)) {
          this.applyVerifiedIdentity();
          entry = customerText === '연락처 변경 절차 확인' ? 's2' : 'customerAddressUser';
          if (entry === 's2') this.context.careCustomerReturn = previous;
        }
      }
      if (!echo && previousNo === 28 && scenario.no === 30 && this.screen?.id === 's7'
        && customerText === '안심OK 관할 지국 연락 요청' && previous.careCustomerReturn && previous.customerChange) {
        Object.assign(this.context, previous.careCustomerReturn);
        entry = 's5';
      }
      const fromBillingDocument = previousNo === 19 && ['s6', 'documentPaymentDecision'].includes(this.screen?.id);
      const fromGiroVirtualAccount = previousNo === 24 && this.screen?.id === 'virtualAccountPaymentOptions';
      if (!echo && [3, 4].includes(scenario.no) && previous.phoneVerified && (fromBillingDocument || fromGiroVirtualAccount)) {
        const contract = fromGiroVirtualAccount ? previous.giroPaymentContract : giroContractKey(previous.billContract);
        const product = { water: '직수 정수기', air: '공기청정기' }[contract];
        if (!product) {
          this.synthetic('선택하신 계약의 결제정보를 바로 확인할 수 없어요. 상담사에게 납부나 결제정보 변경 방법을 문의해 주세요.', {
            id: 'documentPaymentUnavailable', kind: 'handoff',
            items: [{ title: '대상 계약', detail: fromGiroVirtualAccount ? previous.giroSelectedContract : paymentContractDisplay(previous.billContract) }],
            actions: [['상담사 연결', '$handoff'], ['다른 계약 확인', fromGiroVirtualAccount ? '@24' : '@19'], ['추가 문의', '$menu'], ['상담 종료', '$finish']]
          });
          return;
        }
        if (scenario.no === 3) {
          Object.assign(this.context, { billingVerified: true, phoneVerified: true, product });
          entry = contract === 'water' ? 'ordinaryPaymentDetails' : 'airPaymentDetails';
        } else {
          this.context.documentPaymentProduct = product;
        }
      }
      if (!echo && previousNo === 10 && this.screen?.id === 'S04' && [4, 5].includes(scenario.no)) {
        Object.assign(this.context, { transferPaymentReturn: true, billingVerified: true, product: '공기청정기' });
        entry = scenario.no === 5 ? 'airArrears' : this.#transferPayment.arrears ? 'transferCurrentCharge' : 'paymentScope';
      }
      if (!echo && scenario.no === 10 && previous.transferPaymentReturn && ['S07', 'installmentResult'].includes(this.screen?.id)) {
        entry = this.transferAirScreen();
      }
      if (!echo && previousNo === 44 && ['s4', 's5', 's6', 'installationWaterCustomer', 'installationDishwasherCustomer'].includes(this.screen?.id)
        && scenario.no === 9 && previous.installationProduct) {
        this.context.priorReinstallProduct = previous.installationProduct;
        entry = 'phoneInput';
      }
      if (depositReceipt) {
        Object.assign(this.context, { billingVerified: true, product: previous.product, verifiedMonthReceipt: depositReceipt });
        entry = 's4';
      }
      if (!echo && previousNo === 44 && scenario.no === 34 && previous.installationAppointment
        && ['s7', 'valveBooked', 'installationNotice', 'E8'].includes(this.screen?.id)) {
        this.context.installationAppointment = previous.installationAppointment;
        entry = 'visitCallbackNote';
      }
      if (reuseBilling) {
        Object.assign(this.context, { billingVerified: true, product: previous.product });
        const contractScreen = billingContractScreens[scenario.no];
        const choices = singleContract ? [singleContract.action] : auditFlows[scenario.no]?.screens?.[contractScreen]?.actions;
        const selected = previous.product && choices?.find(([label]) => label === previous.product + ' 선택');
        const otherContract = { '정수기 멤버십': 'membershipPaymentDetails', '전기레인지': 'electricPaymentDetails' }[previous.product];
        if (scenario.no === 3 && this.screen?.naverRegistrationRequired) {
          entry = 'naverArrearsApplication';
        } else if (scenario.no === 3 && previousNo === 4 && previous.product === '매트리스') {
          entry = 'naverContract';
        } else if (scenario.no === 3 && otherContract) {
          entry = otherContract;
        } else if (scenario.no === 5 && previousNo === 1 && otherContract) {
          entry = previous.product === '정수기 멤버십' ? 'membershipArrearsClear' : 'electricArrearsClear';
        } else if (scenario.no === 7 && (otherContract || previousNo === 4 && previous.product === '매트리스') && penaltyIntent.test(customerText)) {
          if (previousNo === 4 && previous.product === '매트리스') this.context.product = '매트리스 · MAT-1000';
          entry = 'selectedPenaltyUnavailable';
        } else {
          entry = (scenario.no !== 7 || /위약금|해약비/.test(customerText))
            ? selected?.[1] ?? billingEntry : billingEntry;
        }
      }
      if (!echo && scenario.no === 3 && [39, 47, 48].includes(previousNo) && this.isKnownSessionOwner()) {
        const cashReceiptContract = previousNo === 48 && this.screen?.id === 'receiptPaymentChange'
          ? /^sk261125(049|051)$/.exec(previous.billingLinkedContract)?.[1] : undefined;
        if (cashReceiptContract) {
          this.synthetic('현금영수증을 발행하기 위해 선택하신 계약의 결제정보를 바꾸려면 상담사 확인이 필요해요.', {
            id: 'cashReceiptPaymentChangeReview', kind: 'handoff',
            items: [{ title: '대상 계약', detail: paymentContractDisplay(`SK-261125-${cashReceiptContract}`) },
              { title: '변경 목적', detail: '다음 달 현금영수증 발행' }],
            actions: [['상담사 연결', '$handoff'], ['현금영수증 다시 확인', '@48'], ['상담 종료', '$finish']]
          });
          return;
        }
        const contract = { water: 'ordinaryPaymentDetails', air: 'airPaymentDetails', bidet: 'naverPaymentDetails' }[previous.billingLinkedContract];
        if (contract) {
          this.context.billingVerified = true;
          this.context.product = { water: '직수 정수기', air: '공기청정기', bidet: '비데' }[previous.billingLinkedContract];
          entry = contract;
        }
      }
      if (reuseVisit) {
        Object.assign(this.context, { phoneVerified: true, maskedPhone: previous.maskedPhone,
          serviceVisit: previous.serviceVisit, sameDayVisit: previous.sameDayVisit, subscriptionVisit: previous.subscriptionVisit,
          visitProfile: previous.visitProfile, visitEdits: previous.visitEdits, cancelledVisits: previous.cancelledVisits,
          visitAddressNeedsDate: previous.visitAddressNeedsDate, verifiedVisitScope: duplicateVisitLink || previous.verifiedVisitScope });
        if (duplicateVisitLink) {
          this.context.serviceVisit = duplicateVisitLink;
          entry = this.visitDetailScreen();
        } else if (visitCallbackLink) {
          entry = scenario.no === 34 ? 's4' : this.visitDetailScreen();
        } else if (scenario.no === 13) {
          this.showVisitResults();
          return;
        } else {
          entry = this.visitRequestEntry();
        }
      }
      const first = this.screenSource(entry) ?? originalEntry;
      if (echo && first?.kind !== 'internal-only') this.sayUser(customerText || scenario.displayTitle || scenario.title);
      this.show(first);
    }

    showDemoScreen(id) {
      const screen = this.screenSource(id);
      if (!screen) return this.getState();
      this.remember();
      this.context = {};
      this.show(screen, { demo: true });
      return this.getState();
    }

    screenSource(id) {
      if (!id || !this.scenario) return undefined;
      return this.scenario.screens.find((screen) => screen.id === id)
        ?? (auditFlows[this.scenario.no]?.screens?.[id] ? { id } : undefined);
    }

    show(screen, properties = {}) {
      if (!screen) return;
      const patch = auditFlows[this.scenario.no]?.screens?.[screen.id];
      if (patch) {
        const { actions, fields, ...display } = patch;
        screen = { ...screen, ...display };
        if (actions) screen.explicitActions = actions;
        if (fields) screen.explicitFields = fields;
      }
      if (!properties.demo && this.scenario.no === 10 && this.isKnownSessionOwner()) {
        this.applyTransferRecordDisplay(screen);
      }
      if (!properties.demo && this.scenario.no === 3 && (screen.id === 'changeContract' || paymentEditDetails.has(screen.id))) {
        this.recordPaymentEditEvent('IF_AICC_R008');
        if (this.demoPaymentEditCase() === 'lookupFailure') {
          this.execute('paymentEditLookupFailure');
          return;
        }
      }
      if (!properties.demo && isBillingContractList(this.scenario.no, screen.id)) {
        const count = this.demoBillingContractCount(this.scenario.no);
        if (count >= 5) {
          this.synthetic('상담사 연결을 통해 안내해드릴 수 있어요.', {
            id: 'paymentContractHandoff', kind: 'handoff', actions: [['상담사 연결', '$handoff']], demo: false
          });
          return;
        }
        if (count === 1) {
          const { action, item } = this.billingSingleContract(this.scenario.no, screen);
          screen.explicitActions = [action];
          screen.items = [item];
        }
        if (this.scenario.no === 5 && screen.id === 'arrearsContract') {
          screen.items = screen.items.map((item) => this.#settledBillPayments.get(this.billPaymentKey(item.title))?.past
            ? { ...item, detail: item.detail.replace(/\d[\d,]*원 \(당월 미포함\)/u, '0원 (당월 미포함)') } : item);
        }
      }
      if (!properties.demo && this.scenario.no === 1 && screen.id === 'monthlyPaymentList') {
        screen.items = screen.items.map((item) => this.#settledBillPayments.get(this.billPaymentKey(item.title))?.current
          ? { ...item, detail: item.detail.replace('납부 미완료', '납부 완료') } : item);
      }
      if (!properties.demo && [4, 5].includes(this.scenario.no) && this.continueAfterBillPayment(screen.id)) return;
      if (!properties.demo && this.scenario.no === 1 && this.showReviewedCurrentPayment(screen.id)) return;
      if (!properties.demo && this.context.billingVerified && [1, 2, 4, 5].includes(this.scenario.no) && screen.items) {
        const edited = this.editedPaymentInstrument();
        const paid = this.#settledBillPayments.get(this.billPaymentKey());
        if (paid && screen.items.some(({ title }) => title === '청구·납부')) {
          screen.items = screen.items.map((item) => item.title === '청구·납부'
            ? { ...item, detail: this.reviewedBillSummary(item.detail, paid) } : item);
        }
        if (edited && screen.items.some(({ title }) => title === '결제정보')) {
          screen.items = screen.items.map((item) => item.title === '결제정보'
            ? { ...item, detail: `출금유형 ${edited.method}\n${edited.instrument}\n${item.detail.split('\n').at(-1)}` } : item);
          if (edited.appliesFrom > estimateDateRange().today.slice(0, 7)) {
            screen.items.push({ title: '새 결제수단 적용', detail: '다음 달 납부부터 적용' });
          }
        }
      }
      if (this.scenario.no === 42 && !properties.demo && ['s3', 'E7', 's4', 'optOutReason'].includes(screen.id)) {
        if (this.#membershipOptOut || screen.id !== 's3' && membershipOptOutDeadlinePassed()) {
          this.execute(this.#membershipOptOut ? 'optOutStatus' : 'optOutDeadline');
          return;
        }
      }
      if (this.scenario.no === 48 && screen.id === 's7' && !properties.demo && this.isKnownSessionOwner()
        && this.#enabledCashReceiptContracts.has(this.context.receiptSettingKey)) {
        this.execute('receiptSettingActive');
        return;
      }
      if (screen.resolve && !properties.demo) {
        const key = this.scenario.no + ':' + screen.id;
        if (this.resolving.has(key)) throw new Error('Circular workflow resolution: ' + key);
        const matched = screen.resolve.rules?.find((rule, index) => {
          const matches = this.context.routeMatches?.[screen.id + ':' + index] ?? [];
          return rule.all ? rule.fields.every((field) => matches.includes(field)) : matches.length > 0;
        });
        const target = matched?.target ?? screen.resolve.default;
        if (target && target !== screen.id) {
          this.screen = screen;
          this.resolving.add(key);
          try {
            this.execute(target);
          } finally {
            this.resolving.delete(key);
          }
          return;
        }
      }
      const collectsIdentity = screen.id === 'phoneInput'
        || screen.options?.some((label) => /인증번호 받기/.test(label))
        || screen.explicitActions?.some(([, target]) => target === '$sendOtp');
      const sharedSms = screen.explicitActions?.some(([, target]) => target === '$auditSms');
      if (this.#sessionIdentity && !properties.demo && (collectsIdentity || sharedSms)) {
        const next = sharedSms ? screen.auth?.success
          : auditFlows[this.scenario.no]?.screens?.phoneConfirm?.auth?.success ?? phoneSuccess[this.scenario.no];
        if (next) {
          this.screen = screen;
          this.applyVerifiedIdentity();
          this.execute(next);
          return;
        }
      }
      if (collectsIdentity && !this.context.nativeSmsConsent) {
        this.context.nativeSmsReturn = screen.id;
        const supportsBusiness = this.supportsBusinessSms();
        this.synthetic(supportsBusiness ? phoneConsent + ' 개인사업자는 사업자등록번호도 확인해요.' : phoneConsent, {
          id: '$nativeSmsConsent',
          actions: [['동의하고 계속', '$nativeSmsConsent'],
            ...(supportsBusiness ? [['개인사업자로 동의하고 계속', [16, 17].includes(this.scenario.no)
              ? '$deliveryBusinessConsent' : '$nativeSmsBusinessConsent']] : []),
            ['동의하지 않음', '$auditSmsDecline']]
        });
        return;
      }
      this.screen = screen;
      if (!properties.demo && [8, 9].includes(this.scenario.no) && (screen.id === 'S05' || screen.bookingStage)
        && !this.scheduleDates().length) {
        this.execute('moveNoAppointments');
        return;
      }
      if (typeof screen.paymentAmount === 'number') {
        this.context.paymentAmount = screen.paymentAmount;
        this.context.paymentOptions = screen.id;
        const edited = this.editedPaymentInstrument();
        const active = edited && edited.appliesFrom <= estimateDateRange().today.slice(0, 7);
        this.context.registeredPayment = active ? edited : screen.registeredPayment === 'account' ? savedAccount : savedCard;
        if (active && ['chargeOtherPayer', 'highArrearsPayment'].includes(screen.id)) {
          screen.explicitActions = screen.explicitActions.map(([label, target]) =>
            [label, label === '등록 결제수단' ? '$savedPicker' : target]);
        }
        this.context.paymentReceiptRequested = undefined;
        this.context.payment = undefined;
      }
      if (this.context.transferPaymentReturn && ['S07', 'installmentResult'].includes(screen.id)) {
        const amount = this.context.paymentAmount;
        if (amount === 59700 || amount === 79600) this.#transferPayment.arrears = true;
        if (amount === 19900 || amount === 79600) this.#transferPayment.current = true;
      }
      this.candidates = [];
      this.fields = this.buildFields(screen);
      if (!this.fields.length && !properties.demo && this.#sessionIdentity
        && !this.context.billingIdentityMismatch && this.isReusablePass(screen.id)) {
        const targets = optionTargets[this.scenario.no]?.[screen.id] ?? [];
        const choices = screen.explicitActions
          ?? (screen.options ?? []).map((label, index) => [label, targets[index] ?? this.graphTarget(label)]);
        const lookup = choices.find(([label, target]) => this.passMethod(label) === 'PASS 본인인증' && target !== screen.id);
        if (lookup) {
          this.completePass({ method: 'PASS 본인인증', target: lookup[1], source: screen.id, failure: screen.auth?.failure });
          return;
        }
      }
      if (this.context.continuePaymentEdit && paymentEditDetails.has(screen.id)) {
        this.context.continuePaymentEdit = false;
        this.showPaymentEditContext({ items: screen.items.map((item) => ({ ...item })) }, screen.id);
        this.execute('$paymentEditEligibility');
        return;
      }
      this.sayScreen(properties);
    }

    synthetic(text, { id = '$synthetic', kind = 'choice', condition = '', actions = [], fields = [], items = [], demo = true, lookupOnSubmit, advanceOnSubmit } = {}) {
      this.show({ id, kind, condition, message: text, explicitActions: actions, explicitFields: fields, items, demo, lookupOnSubmit, advanceOnSubmit });
    }

    buildFields(screen) {
      if (!this.scenario) return [];
      const original = screen.explicitFields ?? fieldsFor(this.scenario.no, screen, this.context);
      const definitions = this.context.nativeSmsBusiness && screen.id === this.context.nativeSmsReturn
        ? [...original, businessRegistration] : original;
      return definitions.map((definition, index) => {
        const item = typeof definition === 'string' ? fieldTemplates[definition] : definition;
        if (!item) throw new Error('Unknown workflow field: ' + definition);
        const type = item.type ?? 'text';
        const no = this.scenario.no;
        let sample = item.sample;
        if (type === 'date') {
          const { today } = estimateDateRange();
          if (item.label === '희망 배송일') sample = offsetDate(today, 7);
          if (no === 20 && item.label === '희망 회수일') sample = today;
          if ([24, 45].includes(no) && item.label === '납부 마감일') sample = offsetDate(today, 1);
          if ([8, 9, 14, 44].includes(no) && item.label === '이사 예정일') sample = offsetDate(today, 5);
          if (no === 44 && item.label === '희망 날짜') {
            sample = this.context.installationMoveDate ? nextWeekday(this.context.installationMoveDate) : nextWeekday(today);
          }
        }
        if (item.label === '인증번호') sample = this.context.otpCode;
        if (item.label === '카드번호' && this.context.issuer?.last4) sample = '000000000000' + this.context.issuer.last4;
        const keyboard = type === 'password' ? 'numeric' : type === 'tel' ? 'tel' : type === 'email' ? 'email' : undefined;
        return {
          ...item, sample, id: `field-${index}`, type, inputMode: keyboard, required: item.required !== false && !item.readonly,
          value: item.readonly ? item.value ?? this.context.maskedPhone ?? maskNumber(demoPhone) : undefined
        };
      });
    }

    sayScreen(properties) {
      const screen = this.screen;
      const no = this.scenario.no;
      const displayItems = (entries = []) => entries.map((item) => ({ ...item, title: this.fill(item.title), detail: this.fill(item.detail) }));
      const recordGroups = screen.recordGroups?.map(({ title, items }) => ({ title, items: displayItems(items) }));
      const items = recordGroups ? recordGroups.flatMap((record) => record.items) : displayItems(screen.items);
      const message = {
        role: 'bot', text: this.fill(screen.message), items,
        demo: Boolean(screen.demo || properties.demo), status: properties.status, links: screen.links,
        ...(recordGroups && { recordGroups })
      };
      if (this.activeSelection()?.kind === 'service-product') message.items = [];
      if (visitListScreens[no] === screen.id) {
        const visits = this.availableVisits();
        message.text = `미처리 접수가 ${visits.length}건 있어요. 방문예정일이 가까운 순으로 최대 5건을 보여드려요. 확인할 접수를 선택해 주세요.${visits.length > 5 ? ' 다른 접수는 상담사에게 문의해 주세요.' : ''}`;
        message.items = visits.slice(0, 5).map((key) => ({
          title: [serviceVisits[key].product, serviceVisits[key].service].filter(Boolean).join(' '),
          detail: `${this.visitDetail(key)} · ${dateLabel(this.serviceVisitDate(key))}`
        }));
      }
      const visitKey = this.context.serviceVisit;
      if (this.context.duplicateVisit && ([8, 9].includes(no) && ['customMoveDuplicate', 'pairDuplicate'].includes(screen.id)
        || no === 12 && screen.id === 'S03')) {
        message.items = this.visitItems(this.context.duplicateVisit).filter(({ title }) =>
          ['접수번호', '접수제품', '접수증상', '서비스 종류', '방문 예정일'].includes(title));
      }
      if (no === 13 && ['S03', 'S04'].includes(screen.id) || no === 14 && ['visitDetails', 'S02', 'S10'].includes(screen.id)
        || no === 15 && ['visitDetails', 'S03', 'S04', 'S05'].includes(screen.id) || no === 34 && screen.id === 's4') {
        const key = visitKey ?? (screen.id === 'S04' && no === 13 ? 'bidet' : 'water');
        message.items = this.visitItems(key);
        if (no === 15 && this.context.cancellationReason && ['S04', 'S05'].includes(screen.id)) {
          message.items.push({ title: '취소 사유', detail: this.context.cancellationReason });
        }
      }
      if ([16, 17].includes(no) && screen.id === 'S02') {
        message.items = this.deliveryOrderKeys().map((key) => {
          const order = deliveryOrders[key];
          const detail = this.deliveryItems({ key }).filter(({ title }) => title !== '제품명')
            .map(({ title, detail }) => `${title} ${detail}`).join('\n');
          return { title: order.product, detail: order.components ? `제품명 ${order.components}\n${detail}` : detail };
        });
      }
      if ([16, 17].includes(no) && ['S03', 'subscriptionOrder'].includes(screen.id)) {
        message.items = this.deliveryItems();
      }
      if (no === 17 && screen.id === 'S07' && this.context.deliveryChange) {
        message.items = this.deliveryItems(this.context.deliveryChange);
        if (this.context.deliveryChange.reason) message.items.push({ title: '일정 변경 사유', detail: this.context.deliveryChange.reason });
        if (this.context.deliveryChange.note) message.items.push({ title: '배송 변경 메모', detail: this.context.deliveryChange.note });
        if (this.deliveryOrderType() === 'created') {
          message.text += ' 납품생성 주문의 변경 내용은 설치마스터에게 안내돼요.';
        }
        message.text += ' 추가로 문의하실 내용이 있으신가요?';
      }
      if (no === 17 && screen.id === 'S08' && this.context.deliveryNote) {
        message.items = [{ title: '요청사항', detail: this.context.deliveryNote }];
      }
      if (no === 28) this.showCustomerProfile(message, screen.id);
      if (no === 32 && screen.id === 'membershipPrintedSerial' && this.context.membershipSerialCodes) {
        const { year, month } = this.context.membershipSerialCodes;
        message.items = [{ title: '생산연도 코드', detail: year }, { title: '생산월 코드', detail: month }];
      }
      if (no === 38 && ['s4', 's5', 'orderHandoff'].includes(screen.id) && this.context.confirmedCancellationOrder) {
        message.items = [...this.context.confirmedCancellationOrder, ...items,
          { title: '취소 사유', detail: this.context.orderCancellationReason }];
      }
      if (no === 40 && ['s6', 's8', 'refundRequest'].includes(screen.id) && this.context.withdrawal?.reason) {
        const { contract, reason, note, refundBank, refundAccount } = this.context.withdrawal;
        message.items = [
          { title: '대상 계약', detail: contract },
          { title: '철회 사유', detail: reason },
          ...(note ? [{ title: '철회 상세 내용', detail: note }] : []),
          ...(screen.id === 'refundRequest' ? [
            { title: '환불 은행', detail: refundBank }, { title: '환불 계좌번호', detail: refundAccount }
          ] : []),
          ...items
        ];
      }
      if (no === 12 && screen.id === 'S06' && this.context.serviceProduct && this.context.serviceSymptom) {
        message.items = [...items];
        if (!items.some(({ title }) => /^접수\s*제품$/.test(title))) {
          message.items.push({ title: '접수 제품', detail: this.serviceProductLabel() });
        }
        if (!items.some(({ title }) => /^접수\s*증상$/.test(title))) {
          message.items.push({ title: '접수 증상', detail: this.context.serviceSymptom });
        }
      }
      if ([8, 9].includes(no)) {
        if (this.context.movePackage && ['S04', 'pairInstallAddress'].includes(screen.id)) {
          message.items.push({ title: '묶음 계약의 주소', detail: '서비스 완료 후 패키지 상품 전체에 주소 변경이 적용돼요. 개별 주소 변경은 어려워요.' });
        }
        if (['S05', 'pairSplitSchedule', 'pairInstallSchedule'].includes(screen.id)) {
          const separate = no === 8 && screen.id === 'S05' || screen.id === 'pairSplitSchedule';
          const knownProduct = !this.context.customMoveProduct && !this.context.movePackage;
          const fee = separate ? '28,000원' : this.context.moveValve ? '43,000원' : '38,000원';
          message.items = [
            { title: '구독 제품 예상 비용', detail: knownProduct
              ? `가정용 정수기 기본비 예시 ${fee}. 현장 조건에 따라 달라질 수 있어요.`
              : '제품 모델과 구독 계약 상태, 설치 환경을 확인한 뒤 적용 비용을 안내해요.' },
            { title: '멤버십·일시불 제품 비용', detail: '제품과 판매 유형, 작업 내용을 확인한 뒤 적용 비용을 안내해요.' }
          ];
        }
      }

      if (no === 10 && screen.id === 'S04' && this.#transferPayment.arrears) {
        message.items = items.map((item) => item.title === '미납금(당월 미포함)' ? { ...item, detail: '0원' } : item);
      }
      if (screen.kind === 'internal-only') message.status = '별도 검토';
      this.showRequestContext(no, screen.id, message);
      if (this.scenario.phase === '별도 검토' && !message.status) message.status = '별도 검토';
      if (no === 49 && screen.id === 's5' && this.context.consent === '동의하기') {
        message.items = [{ title: '변경 결과', detail: '동의' }];
      }
      if (no === 23 && this.context.cardReceiptTransaction && ['s2', 's7'].includes(screen.id)) {
        message.items = [...this.context.cardReceiptTransaction];
        if (screen.id === 's7') message.items.push(
          { title: '발송 방법', detail: this.context.channel },
          { title: '수신처', detail: this.context.receiptRecipient }
        );
      }
      if (no === 48 && this.context.approvedCashReceipt && ['approvedReceiptDelivery', 's6'].includes(screen.id)) {
        message.items = [...this.context.approvedCashReceipt, ...items];
      }
      if (no === 19 && ['s7', 'billMonthlySaved'].includes(screen.id)) {
        const settings = this.context.billDocumentSettings ?? {};
        message.items = [
          ...items,
          ...Object.entries(settings).filter(([, detail]) => detail).map(([title, detail]) => ({ title, detail }))
        ];
      }
      if (no === 19 && ['s6', 's1', 'unavailableDocument', 'documentPaymentDecision'].includes(screen.id) && this.context.billContract) {
        message.items = [{ title: '대상 계약', detail: paymentContractDisplay(this.context.billContract) }, ...items];
      }
      if (no === 22 && screen.id === 's6' && this.context.serviceDocumentRecord) {
        const { product, code, date } = this.context.serviceDocumentRecord;
        message.items = [...items, { title: '대상 제품', detail: `${product} · ${code}` }, { title: '서비스 처리일', detail: date }];
      }
      if (no === 24 && ['s5', 's6', 's7', 'fixedAccountArrearsUnavailable'].includes(screen.id) && this.context.giroSelectedContract) {
        message.items = [
          { title: '대상 계약', detail: this.context.giroSelectedContract },
          ...(['s5', 's6'].includes(screen.id) ? [
            { title: '발송 방법', detail: this.context.channel },
            { title: '수신처', detail: this.context.receiptRecipient }
          ] : items)
        ];
      }
      if (no === 24 && ['virtualAccountPaymentOptions', 'virtualAccountIssue', 'virtualAccountIssueReview'].includes(screen.id)) {
        message.items = [{ title: '대상 계약', detail: this.context.giroSelectedContract }, ...items,
          ...(screen.id === 'virtualAccountIssueReview' ? this.context.giroVirtualIssue ?? [] : [])].filter(({ detail }) => detail);
      }
      if (no === 20 && screen.id === 'terminationInquirySent') message.items.push(...(this.context.terminationDocumentRequest ?? []));
      if (no === 37 && screen.id === 's8' && this.context.document) {
        const recipients = this.context.documentRecipients ?? {};
        message.text = `${this.context.document} 발송 요청 정보를 확인했어요. 실제 발송 여부는 담당 상담사가 확인할 수 있어요.`;
        message.items = [
          ...this.documentDeliveryItems(no, screen),
          { title: '발송 방식', detail: this.context.channel },
          recipients.email && { title: '수신 이메일', detail: recipients.email },
          recipients.fax && { title: '수신 팩스', detail: recipients.fax }
        ].filter(Boolean);
      }
      if (no === 3 && screen.id === 'S08' && this.context.payment) {
        const { account, bank, masked, title } = this.context.payment;
        message.items = [
          { title: '변경된 수단', detail: account ? '은행계좌 자동이체 · ' + bank : title + ' 자동납부' },
          { title: account ? '계좌번호' : '카드번호', detail: masked },
          { title: account ? '이체일' : '결제일', detail: items[2].detail }
        ];
      }
      if (no === 39 && screen.id === 's4' && this.context.verifiedMonthReceipt) {
        message.text = '선택하신 계약의 이번 달 납부가 확인됐어요.';
        message.items = this.context.verifiedMonthReceipt.map((entry) => ({ ...entry }));
      }
      if (no === 7 && screen.id === 'selectedPenaltyUnavailable' && this.context.product) {
        message.items = [{ title: '선택한 계약', detail: this.context.product }];
      }
      if ([4, 5].includes(no) && ['S07', 'installmentResult', 'paymentTransactionFailed'].includes(screen.id)) {
        if (this.context.product) message.items = [{ title: '납부 대상', detail: this.context.product }, ...items];
        if (this.context.payment) {
          const { account, bank, masked, title, registered } = this.context.payment;
          const method = account ? (registered ? '등록계좌 이체' : '실시간 계좌이체') : (registered ? '등록 카드 결제' : '카드 결제');
          message.items.push({ title: '납부 방법', detail: `${method} · ${account ? bank : title} · ${masked}` });
        }
      }
      if ((no === 4 && screen.id === 'S07V' || no === 5 && screen.id === 'S08') && this.context.virtualBank) {
        message.items = [
          ...(this.context.product ? [{ title: '납부 대상', detail: this.context.product }] : []),
          { title: '가상계좌', detail: this.context.virtualBank + ' · ••••-••••-1234' },
          { title: '입금할 금액', detail: this.fill('[납부 금액]') },
          { title: '안내받을 연락처', detail: this.context.maskedPhone || maskNumber(demoPhone) },
          { title: '납부 상태', detail: '입금 대기' }
        ];
      }
      if ([4, 5].includes(no) && typeof this.context.paymentReceiptRequested === 'boolean') {
        const requested = this.context.paymentReceiptRequested;
        if (screen.id === 'S06' || screen.id === (no === 4 ? 'S05' : 'S05T')) {
          const receipt = requested ? '계약자 명의로 현금영수증을 신청해요.' : '현금영수증을 신청하지 않았어요.';
          message.text = `${receipt} ${message.text}`;
        } else if (['S07', 'S07V', 'S08'].includes(screen.id)) {
          message.items.push({ title: '현금영수증', detail: requested ? '계약자 명의로 발행 신청' : '발행 신청 안 함' });
        }
      }
      if (no === 45 && ['prepaidCardConfirm', 'prepaidTransferSign', 'prepaidPaid', 'prepaidVirtualIssued',
        'prepaidVirtualSent', 's6', 's7', 'prepaidReceiptSent', 'prepaidPendingPayment', 'prepaidReceiptUnavailable', 'prepaidRestartReview'].includes(screen.id)) {
        const { prepaid, prepaidContract, prepaidPayment, prepaidPaymentDate } = this.context;
        const quote = screen.id === 's7';
        const confirmed = ['prepaidPaid', 'prepaidReceiptSent'].includes(screen.id) && prepaidPaymentDate;
        const method = ['prepaidCardConfirm', 'prepaidTransferSign'].includes(screen.id) || confirmed;
        message.items = [
          ...(prepaidContract ? [{ title: '대상 계약', detail: prepaidContract }] : []),
          ...(prepaid ? [{ title: '선납 적용 기간', detail: `${prepaid.months}개월` }] : []),
          ...(prepaid?.start ? [{ title: '적용 회차 범위', detail: this.fill('[선납 적용 회차]') }] : []),
          ...items,
          ...(method && prepaidPayment ? [
            { title: '결제수단', detail: prepaidPayment.instrument },
            ...(prepaidPayment.installment ? [{ title: '할부 기간', detail: prepaidPayment.installment }] : [])
          ] : []),
          ...(confirmed ? [{ title: '결제일', detail: prepaidPaymentDate }] : []),
          ...(prepaid && (quote || screen.id === 'prepaidReceiptSent' && confirmed) ? [
            { title: quote ? '견적 금액' : '결제 금액', detail: this.fill('[선납 금액]') }
          ] : [])
        ];
      }
      if (no === 46 && this.context.refundOrderDetails && ['s4', 's5', 's6', 'refundReasonMismatch', 'refundNotApplicable'].includes(screen.id)) {
        message.items = [...this.context.refundOrderDetails, ...items];
      }
      if (no === 47 && this.context.refundContract && [
        's3', 's4', 's5', 's8', 'refundRequested', 'refundComplete', 'refundAccountReview', 'retryCardCancellation', 'retryAfterPayment',
        'retryPriorMonth', 'retryCms', 'switchCancellation', 'switchRefundVerified', 'switchRefundAccountReview',
        'replacementRefundVerified', 'transferRefundVerified'
      ].includes(screen.id)) {
        message.items = [{ title: '대상 계약', detail: this.context.refundContract }, ...items];
        if (['refundAccountReview', 'switchRefundAccountReview'].includes(screen.id) && this.context.refundAccount) {
          if (this.context.refundReason) message.items.push({ title: '환불 사유', detail: this.context.refundReason });
          message.items.push({ title: '입력한 환불 계좌', detail: this.context.refundAccount });
        }
        if (screen.id === 's8' && this.context.refundDeposit) {
          const { account, date, amount } = this.context.refundDeposit;
          message.items = [
            ...message.items,
            { title: '확인된 입금 계좌', detail: account },
            { title: '입금일', detail: date },
            { title: '입금 금액', detail: amount }
          ];
        }
      }
      if (no === 25 && ['s6', 'giroEvidenceReview'].includes(screen.id) && this.context.giroGroupRequest) {
        message.items = [...this.context.giroGroupRequest, ...items,
          ...(this.context.giroEvidence ? [{ title: '증빙 발행 요청', detail: this.context.giroEvidence }] : []),
          { title: '처리 상태', detail: '담당자 확인 필요' }];
      }
      if (no === 26 && screen.id === 's7' && this.context.mergeMembers) {
        message.items = [{ title: '통합 대상 계약', detail: this.context.mergeMembers }, ...items];
      }
      if (no === 27 && ['s5', 's6'].includes(screen.id) && this.context.representativeContract) {
        message.items = [
          { title: '대표 계약', detail: this.context.representativeContract },
          { title: '분리 범위', detail: screen.id === 's5' ? '묶음 전체' : '선택한 계약만' }, ...items
        ];
      }
      if ((no === 4 && screen.id === 'S02') || (no === 5 && screen.id === 'S04')) {
        message.text = '같은 요금을 이미 납부하셨는지 먼저 확인해 주세요.\n' + message.text;
      }
      if ([3, 4, 5].includes(no) && this.context.issuer && screen.fields?.some((field) => field.label === '카드번호')) {
        message.items = [...items, { title: '선택한 카드', detail: this.context.issuer.title }];
      }
      if (no === 6 && screen.id === 'S02') {
        message.items = [];
        if (this.partnerCards().length) message.demo = false;
      }
      if (no === 6 && screen.id === 'S04' && this.context.partnerCard) {
        const { id, title, issuer, detail, phone, phoneLabel, href } = this.context.partnerCard;
        message.items = [{ title, detail: [issuer, detail].filter(Boolean).join('\n'), mediaKey: id }];
        if (phone) message.items.push({ title: phoneLabel || '카드사 신청 문의', detail: phone });
        message.links = [{ label: href ? '카드사 상세·신청 안내' : 'SK매직몰 제휴카드 혜택', href: href || partnerBenefitsUrl }];
        message.demo = !id;
      }
      if (screen.id === '$auth') message.status = '인증 안내';
      if (screen.id === '$handoff') message.status = '상담사 연결';
      this.showFirstPhaseEditContext(message, screen.id, visitKey);
      this.showLateCurrentContext(message, screen.id);
      this.messages.push(message);
    }

    documentDeliveryItems(no, screen) {
      const context = this.context;
      if (no === 19 && context.document) {
        return [{ title: '발송 문서', detail: context.document },
          ...Object.entries(context.billDocumentSettings ?? {}).map(([title, detail]) => ({ title, detail })),
          { title: '정기 발송일', detail: screen.id === 'billMonthlyChannel' ? context.documentSchedule : undefined }]
          .filter(({ detail }) => detail);
      }
      if ([20, 21].includes(no) && context.terminationDocumentContracts?.length) {
        const inquiry = screen.delivery?.target === 'terminationInquirySent';
        return [
          { title: '발송 문서', detail: no === 21 ? '해약확인서' : inquiry ? '해약 위약금 문의내역서' : '해약 위약금 산정내역서' },
          { title: '대상 계약', detail: context.terminationDocumentContracts.map(({ label }) => label).join(' · ') },
          { title: '출력 구분', detail: screen.delivery?.format },
          ...(inquiry ? context.terminationDocumentRequest ?? [] : [])
        ].filter(({ detail }) => detail);
      }
      if (no === 22 && context.serviceDocumentRecord) {
        const { product, code, date } = context.serviceDocumentRecord;
        return [
          { title: '발송 문서', detail: '서비스처리내역확인서' },
          { title: '대상 제품', detail: product + ' · ' + code },
          { title: '서비스 종류', detail: context.serviceKind },
          { title: '조회 기간', detail: context.documentPeriod },
          { title: '서비스 처리일', detail: date }
        ];
      }
      if (no === 23 && context.cardReceiptTransaction) {
        const slip = screen.id === 's4';
        return [{ title: '요청 문서', detail: slip ? '카드매출전표 · 상담사 확인' : '카드영수증' },
          ...context.cardReceiptTransaction, { title: '조회 기간', detail: context.cardReceiptPeriod }];
      }
      if (no === 37 && context.document) {
        return [
          { title: '요청 서류', detail: context.document },
          { title: '대상 계약', detail: context.companyDocumentContract },
          { title: '발송 구분', detail: context.recurring ? '매월 정기 발송' : '일회성 발송' },
          { title: '서류 기간', detail: context.documentPeriod },
          { title: '정기 발송일', detail: context.documentSchedule }
        ].filter(({ detail }) => detail);
      }
      return [];
    }

    showRequestContext(no, id, message) {
      const context = this.context;
      const prepend = (rows) => {
        const existing = new Set(message.items.map(({ title }) => title));
        message.items = [...rows.filter(({ title, detail }) => detail && !existing.has(title)), ...message.items];
      };
      if (this.screen.delivery || no === 23 && id === 's4') {
        prepend(this.documentDeliveryItems(no, this.screen));
      }
      if (no === 25) {
        if (id === 'giroMergeContracts') {
          prepend([{ title: '확인한 지로 계약', detail: context.giroSourceContract }]);
        }
        const splitReview = id === 's5' && context.giroGroupRequest?.[0]?.detail.includes('분리');
        if ((['giroSplitChoice', 'giroSplitAll', 'giroSplitSome'].includes(id) || splitReview) && context.giroSourceContract) {
          const group = auditFlows[25].existingGiroGroup;
          prepend([{ title: '현재 대표 계약', detail: group.representative },
            { title: '현재 함께 발행되는 계약', detail: group.members.join(' · ') }]);
        }
        if (id === 's5' && context.giroGroupRequest) prepend(context.giroGroupRequest);
      }
      const documentContracts = context.terminationDocumentContracts;
      if (documentContracts?.length && [20, 21].includes(no)) {
        if (['terminationMixedStatus', 'returnMixedStatus'].includes(id)) {
          prepend(documentContracts.map(({ label, stage }) => ({ title: label, detail: terminationStageLabels[stage] })));
        } else if (['s2', 's3', 's4', 's6', 'terminationCombinedChannel', 'terminationInquiryChannel', 'terminationInquiryCombinedChannel',
          'terminationInquirySent', 'returnCombinedChannel', 'returnBeforeApplication'].includes(id)) {
          prepend([{ title: '대상 계약', detail: documentContracts.map(({ label }) => label).join(' · ') }]);
        }
      }
      if (no === 26 && ['s3', 's4', 'mergeExistingBundle', 'mergePaymentUnknown', 's5'].includes(id) && context.mergeMembers) {
        prepend([{ title: '통합 대상 계약', detail: context.mergeMembers },
          { title: '대표 계약', detail: context.representativeContract }]);
      }
      if (no === 26 && id === 'mergePaymentEditUnavailable') {
        prepend([{ title: '선택한 계약', detail: context.mergePaymentEditSelection }]);
      }
      if (no === 27 && id === 'splitNotRepresentative') {
        prepend([{ title: '입력한 계약', detail: context.representativeContract }]);
      }
      if (no === 27 && ['s2', 's4', 'splitSelection', 'splitAllConfirm'].includes(id) && context.representativeContract) {
        prepend([{ title: '대표 계약', detail: context.representativeContract },
          { title: '현재 묶인 계약', detail: auditFlows[27].groupMembers.join(' · ') }]);
      }
      if (no === 29 && ['thirdPartyFilterReview', 's7'].includes(id)) {
        prepend(context.filterPickupContact ?? []);
      }
      if (no === 29 && id === 'filterUpcoming') {
        const [year, month] = offsetDate(estimateDateRange().today.slice(0, 7) + '-01', 32).split('-');
        prepend([{ title: '배송 예정월', detail: year + '년 ' + Number(month) + '월' }]);
      }
      if (no === 29 && ['s4', 'filterRegisteredAddress', 'filterAddressScope', 'filterChangedAddress', 'filterAddressOnly', 's5', 'filterAddressSaved',
        'filterQuantityReview', 'filterOldAddress', 'filterRecoveryReview', 'filterUndeliveredReview', 'filterPreDispatch'].includes(id)) {
        prepend([{ title: '대상 계약', detail: context.filterContract },
          ['s5', 'filterAddressSaved'].includes(id) && context.filterPreviousAddress
            ? { title: '이전 배송 주소', detail: context.filterPreviousAddress }
            : { title: '등록 배송 주소', detail: context.filterRegisteredAddress },
          { title: '새 배송 주소', detail: id === 'filterRecoveryReview' ? context.filterProposedAddress : null },
          { title: '도착 예정일', detail: id === 'filterPreDispatch' ? dateLabel(offsetDate(estimateDateRange().today, 3)) : null }]);
      }
      if (no === 30 && ['s5', 's6', 'careAddress', 'careReschedule', 'careEarlier', 'careCallback', 'careStopNotice', 'careRequested',
        'careVisitMonth', 'careVisitMonthChange'].includes(id)) {
        prepend([
          { title: '대상 계약', detail: context.careContract },
          { title: '현재 방문 예정일', detail: ['careVisitMonth', 'careVisitMonthChange'].includes(id)
            || context.careRequestKind === '방문월 변경' ? undefined : context.careAppointmentDate },
          ...(id === 'careAddress' ? [{ title: '현재 제품 사용 주소', detail: context.careAddress }] : []),
          ...(id === 'careRequested' && context.careRequestKind ? [
            { title: '요청 항목', detail: context.careRequestKind },
            { title: '요청 사항', detail: context.careRequestNote },
            { title: '처리 상태', detail: '관할 지국 확인 필요' }
          ] : [])
        ]);
      }
      if (no === 31 && ['subscriptionWaterMatch', 'subscriptionAirMatch', 'subscriptionBidetMatch', 'subscriptionMattressMatch',
        's5', 'subscriptionSignupReview', 'subscriptionCallbackDate', 'subscriptionCallbackReview'].includes(id)) {
        prepend([{ title: '관심 제품', detail: context.subscriptionProduct }, ...(context.subscriptionPreferences ?? []),
          { title: '희망 재통화일', detail: id === 'subscriptionCallbackReview' ? context.subscriptionCallbackDate : null }]);
      }
      if (no === 33 && context.contactInquiry && ['s3', 's4', 's5', 'callbackPending', 's6'].includes(id)) {
        prepend([{ title: '선택한 문의', detail: context.contactInquiry }]);
        if (id === 's5' && context.contactInquiry !== '이전에 통화한 담당자와 연결') {
          message.text += ' 이 기록이 문의하신 건과 같은지는 상담에서 확인해 주세요.';
        }
      }
      if (no === 34 && ['s5', 'visitCallbackNote', 's6'].includes(id)) {
        const appointment = context.installationAppointment;
        if (appointment) {
          prepend([{ title: '대상 접수', detail: 'ES-261125-044' },
            { title: '방문 희망일', detail: appointment.date }, { title: '방문 연락처', detail: appointment.phone }]);
        } else if (context.serviceVisit) {
          const subset = ['접수번호', '접수제품', '방문 예정일', '방문 연락처'];
          prepend(this.visitItems(context.serviceVisit).filter(({ title }) => subset.includes(title)));
        }
        if (id === 's6') {
          message.items.push({ title: '요청 대상', detail: '담당 사업장 · 방문 매니저' },
            { title: '연락 상태', detail: '담당 사업장 확인 필요' });
          if (context.visitCallbackNote) message.items.push({ title: '요청 사항', detail: context.visitCallbackNote });
        }
      }
      if (no === 36 && ['s3', 's4', 's5', 's6', 's7', 's8', 'returnInquiry', 'returnSettled', 'returnPendingPickup',
        'returnToday', 'returnUnavailable', 'returnNote'].includes(id) && context.returnContract) {
        const initialDate = this.scenario.screens.find(({ id: screenId }) => screenId === 's4')?.items
          ?.find(({ title }) => title === '회수 요청일')?.detail;
        const today = estimateDateRange().today;
        const currentDate = dateLabel(context.returnSameDay ? today : nextWeekday(today));
        if (id === 's4' && initialDate) {
          message.text = message.text.replace(initialDate, currentDate);
          message.items = message.items.map((item) => item.title === '회수 요청일' ? { ...item, detail: currentDate } : item);
        }
        prepend([
          { title: '대상 계약', detail: context.returnContract },
          { title: '현재 회수 요청일', detail: ['s3', 's4', 'returnInquiry', 'returnSettled', 'returnPendingPickup'].includes(id) ? undefined : currentDate },
          ...(id === 'returnNote' || id === 's8' ? [{ title: '선택한 희망 회수일', detail: context.date }] : []),
          ...(id === 's8' ? [{ title: '요청 항목', detail: '방문 담당자 전달' },
            { title: '요청 사항', detail: context.returnRequestNote },
            { title: '요청 대상', detail: '회수 담당 설치 매니저' },
            { title: '처리 상태', detail: '방문 담당자 확인 필요' }] : [])
        ]);
      }
    }

    showLateCurrentContext(message, id) {
      const detail = (title, value) => ({ title, detail: value });
      const context = this.context;
      switch (this.scenario.no) {
        case 38:
          if (context.confirmedCancellationOrder && ['subscriptionReason', 'singleReason', 's6', 'dispatchReason',
            'pendingOrderMemo', 'pendingOrderMemoReview'].includes(id)) {
            message.items.unshift(...context.confirmedCancellationOrder);
          }
          if (id === 'pendingOrderMemoReview' && context.orderMemo) {
            message.items.push(detail('요청 사항', context.orderMemo));
          }
          break;
        case 42:
          if (context.membershipContract && ['membershipTerminationArrears', 's6', 'membershipTerminationReview',
            'membershipExpiry', 's7', 'membershipReplacementReview'].includes(id)) {
            message.items.unshift(detail('멤버십 계약', context.membershipContract));
          }
          if (id === 'membershipTerminationReview' && context.membershipTerminationArrears) {
            message.items.push(detail('확인된 계약 상태', '미납 확인 필요'));
          }
          break;
        case 40:
          if (context.withdrawal?.contract && ['cardWithdrawal', 'accountWithdrawal', 'withdrawalReason', 'withdrawalCardReason',
            'withdrawalAccountReason', 's7', 'withdrawalRefundPeriod', 'withdrawalRefundAmount', 'refundOwnership', 'refundAccount'].includes(id)) {
            const { contract, status, payment } = context.withdrawal;
            message.items.unshift(detail('대상 계약', contract), ...(status ? [detail('해약 상태', status)] : []),
              ...(payment ? [detail('해약 정산금 납부 방법', payment)] : []));
          }
          break;
        case 43:
          if (this.isKnownSessionOwner() && context.giftDisplaySource && ['s4', 's5', 'digitalGiftChange', 'giftPhysicalOpenedCheck', 'giftReceivedDate',
            'giftReview', 'giftLate', 'giftSupport', 'giftEvidence', 's7'].includes(id)) {
            const gift = auditFlows[43].screens[context.giftDisplaySource].items;
            message.items.unshift(...gift.filter(({ title }) => title === '혜택 종류' || title === '사은품'));
          }
          break;
        case 44:
          if (context.installationProduct && ['s3', 's4', 's5', 's6', 'installationApplicant', 'installationMoveDate',
            'installationBookingReview', 'installationMultipleCustomers', 'valveChoice', 's7', 'valveBooked', 'installationNotice', 'E8'].includes(id)) {
            const appointment = context.installationAppointment ?? context.installationVisitDraft;
            const items = [detail('재설치할 제품', receiptReason(context.installationProduct))];
            if (context.installationPlace && ['s3', 's4', 's5', 'installationBookingReview', 's7', 'valveBooked'].includes(id)) {
              items.push(detail('설치 장소', context.installationPlace));
            }
            if (appointment && ['s6', 'installationBookingReview', 's7', 'valveBooked', 'E8'].includes(id)) {
              items.push(detail('방문 주소', appointment.address));
              if (id === 'installationBookingReview') {
                items.push(detail('방문 희망일', appointment.date), detail('방문 연락처', appointment.phone));
                if (context.installationValve !== undefined) {
                  items.push(detail('조리수 밸브', context.installationValve ? '함께 설치' : '설치 안 함'));
                }
              }
            }
            if (id === 's6' && context.installationApplicantPhone) {
              items.push(detail('확인한 연락처', context.installationApplicantPhone));
            }
            message.items.unshift(...items.filter(({ detail: value }) => value));
          }
          break;
        case 47:
          if (id === 's6' && context.refundContract) message.items.unshift(detail('대상 계약', context.refundContract));
          if (['s6', 'refundAccountReview', 'switchRefundAccountReview', 'retryCardCancellation'].includes(id) && context.refundSelectedPayment) {
            message.items.push(...context.refundSelectedPayment);
          }
          break;
        case 48:
          if (this.isKnownSessionOwner() && context.receiptSettingKey && ['s7', 'receiptChangeReview', 'receiptEnabled', 'receiptSettingActive'].includes(id)) {
            message.items.unshift(detail('대상 계약', context.receiptContract));
            if (id === 's7') message.items.push(detail('현재 발행 상태', '미발행'));
          }
          break;
        case 49:
          if (this.isKnownSessionOwner() && ['marketingConsent', 'commercialConsent'].includes(id)) {
            const marketing = id === 'marketingConsent';
            const title = marketing ? '마케팅 활용' : '영리성 정보 수신';
            const enabled = this.#consentSettings[marketing ? 'marketing' : 'commercial'] !== false;
            message.items.unshift(detail('회사', 'SK매직'), detail('변경할 항목', title), detail('현재 동의 상태', enabled ? '동의' : '미동의'));
          }
          break;
      }
    }

    fill(value) {
      const variables = this.scenario.demoValues ?? {};
      let text = String(value ?? '').replace(/\[([^\[\]]+)\]/g, (token, key) => {
        const no = this.scenario.no;
        if ([14, 17].includes(no) && key === '확인할 새 주소') return neighborhood(this.context.modifiedAddress ?? '');
        if (no === 19 && key === '발송 문서') return this.context.document ?? '확인한 문서';
        if (no === 19 && key === '정기 발송일') return this.context.documentSchedule ?? '미지정';
        if (no === 19 && key === '등록 휴대폰 번호') return this.registeredDocumentPhone();
        if ([20, 21].includes(no) && key === '출력 구분') return this.context.documentFormat ?? '개별 출력';
        if (no === 22 && key === '서비스 종류') return this.context.serviceKind ?? '확인한 서비스';
        if (no === 22 && key === '조회 기간') return this.context.documentPeriod ?? '확인한 기간';
        if (no === 25 && key === '고지서 수령 방법') return this.context.giroDeliveryMethod ?? '미지정';
        if (no === 37 && key === '증명서 기준 월') return Number(estimateDateRange().today.slice(5, 7)) + '월';
        if ([26, 27].includes(no) && key === '대표 계약') return this.context.representativeContract ?? '확인한 대표 계약';
        if (no === 26 && key === '증빙 발행') return this.context.mergeEvidence ?? '기존 정보 유지';
        if (no === 26 && key === '통합 대상 계약') return this.context.mergeMembers ?? '확인한 계약';
        if (no === 27 && key === '분리한 계약') return this.context.splitSelectedContract ?? '확인한 계약';
        if (no === 29 && key === '필터 배송 주소') {
          const proposed = ['s5', 'filterAddressSaved'].includes(this.screen.id) ? this.context.filterProposedAddress : undefined;
          return proposed ?? this.context.filterRegisteredAddress ?? '배송 주소 확인 필요';
        }
        if ([19, 20, 21, 22].includes(no) && key === '마스킹된 수신처') {
          return this.context.receiptRecipient ?? '수신처 확인 필요';
        }
        if (key === '납부 금액' && [4, 5].includes(this.scenario.no)) {
          return (this.context.paymentAmount ?? 29900).toLocaleString('ko-KR') + '원';
        }
        if (key === '할부 기간' && [4, 5].includes(this.scenario.no)) return this.context.installmentPeriod ?? '일시불';
      if (no === 42 && key === '멤버십 해약 사유') return this.context.membershipTerminationReason || '사유 확인 필요';
      if (no === 42 && key === '선택한 날짜') return this.context.membershipTerminationDate || '희망일 확인 필요';
      if (this.scenario.no === 45) {
          const prepaid = this.context.prepaid;
          if (key === '선납 기간') return prepaid ? `${prepaid.months}개월` : '기간 확인 필요';
          if (key === '선납 할인율') return prepaid ? `${prepaid.rate}%` : '할인율 확인 필요';
          if (key === '선납 금액') return prepaid ? prepaid.amount.toLocaleString('ko-KR') + '원' : '금액 확인 필요';
          if (key === '선납 시작 회차') return prepaid?.start ? `${prepaid.start}회차` : '회차 확인 필요';
          if (key === '선납 적용 회차') return prepaid?.start ? `${prepaid.start}~${prepaid.start + prepaid.months - 1}회차` : '회차 확인 필요';
          if (key === '선납 가상계좌 은행') return this.context.prepaidBank || '은행 확인 필요';
          if (key === '선택한 날짜') return this.context.date || '마감일 확인 필요';
          if (key === '선납 계산서') {
            return this.context.prepaidTax === undefined ? '선택 확인 필요' : this.context.prepaidTax ? '발행 요청' : '발행 안 함';
          }
        }
        if (this.scenario.no === 49) {
          if (key === '마케팅 활용 상태') return this.#consentSettings.marketing === false ? '미동의' : '동의';
          if (key === '영리성 수신 상태') return this.#consentSettings.commercial === false ? '미동의' : '동의';
        }
        if (no === 48 && key === '일회성 납부 방법') return this.context.receiptOneTimeMethod ?? '선택 필요';
        if (no === 48 && key === '일회성 발행번호') return this.context.receiptOneTimeNumber ?? '입력한 번호 확인 필요';
        if (this.scenario.no === 44) {
          if (key === '선택한 날짜') return this.context.date || dateLabel(offsetDate(estimateDateRange().today, 3));
          if (key === '마스킹된 번호') return this.context.installationAppointment?.phone || this.context.maskedPhone || maskNumber(demoPhone);
        }
        if ([41, 45, 48].includes(this.scenario.no) && key === '마스킹된 수신처') {
          return this.context.receiptRecipient || '등록된 수신처';
        }
        if (key === '방문 제품' && [8, 9].includes(this.scenario.no)) return this.context.product || '직수 정수기';
        if ([8, 9, 12].includes(this.scenario.no)) {
          const details = {
            '받으실 분': this.context.visitApplicant || '김○○',
            '방문 주소': this.context.visitAddress || demoAddress,
            '분리 방문 주소': this.context.splitVisitAddress || demoAddress,
            '재설치 방문 주소': this.context.reinstallVisitAddress || demoAddress,
            '방문 연락처': this.context.visitPhone || this.context.maskedPhone || maskNumber(demoPhone),
            '분리 방문 연락처': this.context.splitVisitPhone || this.context.maskedPhone || maskNumber(demoPhone),
            '재설치 방문 연락처': this.context.reinstallVisitPhone || this.context.maskedPhone || maskNumber(demoPhone),
            '분리 방문일': this.context.splitDate ? dateLabel(this.context.splitDate) : undefined,
            '재설치 방문일': this.context.reinstallDate ? dateLabel(this.context.reinstallDate) : undefined,
            '접수 제품': this.serviceProductLabel() || registeredServiceProduct.title,
            '접수 증상': this.context.serviceSymptom || '미입력'
          };
          if (details[key]) return details[key];
        }
        if (/발송|전송/.test(key) && /방법|채널|방식/.test(key) && this.context.channel) return this.context.channel;
        if (/마스킹된\s*수신처/.test(key) && this.context.receiptRecipient) return this.context.receiptRecipient;
        if (key === '마스킹된 번호' && this.context.maskedPhone) return this.context.maskedPhone;
        if (key === '선택한 날짜' && this.context.date) return this.context.date;
        if (key === '마스킹된 수신처' && this.context.receiptRecipient) return this.context.receiptRecipient;
        return variables[key] ?? token;
      });
      text = text.replace(/이메일으로/g, '이메일로').replace(/팩스으로/g, '팩스로');
      if (this.screen.kind === 'result' && this.context.date && (dateScenarios.has(this.scenario.no) || [7, 36].includes(this.scenario.no))) {
        const sample = [17, 36].includes(this.scenario.no) ? '12월 2일(수)'
          : this.scenario.no === 14 ? '11월 30일(월)' : this.scenario.no === 7 ? '11월 30일' : '11월 27일(금)';
        text = text.replaceAll(sample, this.context.date);
      }
      if (this.screen.kind === 'result' && this.scenario.no === 17 && this.screen.id === 'S07' && this.context.modifiedAddress) {
        text = text.replace(/배송 예정일 · .+/, `배송주소 · ${customerAddressDistrict(this.context.modifiedAddress)}`);
      }
      return text;
    }

    sayUser(text) {
      if (text) this.messages.push({ role: 'user', text });
    }

    sayBot(text, extra = {}) {
      this.messages.push({ role: 'bot', text, ...extra });
    }

    partnerCards() {
      return window.SKIX_PARTNER_CARDS ?? [];
    }

    serviceProductLabel() {
      const item = this.context.serviceProduct;
      return item ? [item.title, item.detail].filter(Boolean).join(' · ') : '';
    }

    serviceVisitDate(key) {
      const changed = this.context.visitEdits?.[key]?.date;
      if (changed) return changed;
      const { today } = estimateDateRange();
      const days = key === 'water' && this.context.sameDayVisit ? 0 : serviceVisits[key].days;
      return offsetDate(today, days);
    }

    visitDetail(key) {
      const visit = serviceVisits[key];
      return visit.service || this.context.visitEdits?.[key]?.symptom || visit.symptom;
    }

    visitItems(key) {
      const { id, product, service } = serviceVisits[key];
      const changed = this.context.visitEdits?.[key];
      return [
        { title: '접수번호', detail: id },
        { title: '접수제품', detail: product },
        { title: service ? '서비스 종류' : '접수 증상', detail: this.visitDetail(key) },
        { title: '방문 예정일', detail: dateLabel(this.serviceVisitDate(key)) },
        { title: '담당 매니저', detail: '영등포센터 김○○ 매니저' },
        { title: '서비스 받으실 분', detail: '김○○' },
        { title: '방문 연락처', detail: changed?.phone || this.context.maskedPhone || maskNumber(demoPhone) },
        { title: '방문 주소', detail: changed?.address ? neighborhood(changed.address) : demoAddress }
      ];
    }

    availableVisits() {
      const keys = this.context.verifiedVisitScope ? [this.context.verifiedVisitScope] : this.context.visitProfile === 'single' ? ['water']
        : this.context.visitProfile === 'multiple' ? Object.keys(serviceVisits) : ['water', 'bidet'];
      return keys.filter((key) => !this.context.cancelledVisits?.includes(key)).sort((left, right) =>
        this.serviceVisitDate(left).localeCompare(this.serviceVisitDate(right))
        || serviceVisits[left].id.localeCompare(serviceVisits[right].id));
    }

    showVisitResults() {
      const no = this.scenario.no;
      const visits = this.availableVisits();
      if (!visits.length) this.execute({ 13: 'S06', 14: 'S09', 15: 'S06', 34: 'visitNotFound' }[no]);
      else if (visits.length === 1) {
        this.context.serviceVisit = visits[0];
        this.execute(no === 13 ? this.visitDetailScreen() : no === 34 ? 's4' : 'visitDetails');
      } else this.execute(visitListScreens[no]);
    }

    visitDetailScreen() {
      return serviceVisits[this.context.serviceVisit]?.service ? 'S04' : 'S03';
    }

    visitRequestEntry() {
      const sameDay = this.context.serviceVisit && this.serviceVisitDate(this.context.serviceVisit) === estimateDateRange().today;
      if (this.scenario.no === 14) return sameDay ? 'S06' : 'S02';
      return sameDay ? 'S07' : 'S03';
    }

    deliveryOrderKeys() {
      if (this.context.deliveryProfile === 'multiple') return Object.keys(deliveryOrders);
      return [this.context.deliveryType === 'package' ? 'package' : 'water'];
    }

    deliveryOrderType(key = this.context.deliveryOrderKey ?? this.deliveryOrderKeys()[0]) {
      return this.context.deliveryProfile === 'multiple' ? deliveryOrders[key].type : this.context.deliveryType;
    }

    deliveryOrderDate(key, today) {
      return this.context.deliveryOrderEdits?.[key]?.date ?? offsetDate(today, deliveryOrders[key].days);
    }

    deliveryItems({ address, date, key = this.context.deliveryOrderKey ?? this.deliveryOrderKeys()[0] } = {}) {
      const order = deliveryOrders[key];
      const type = this.deliveryOrderType(key);
      const previous = this.context.deliveryOrderEdits?.[key];
      const currentAddress = address || previous?.address;
      const currentDate = date || this.deliveryOrderDate(key, estimateDateRange().today);
      return [
        { title: '수령인', detail: '김○○' },
        { title: '수령인 연락처', detail: this.context.maskedPhone || maskNumber(demoPhone) },
        { title: '배송지', detail: currentAddress ? customerAddressDistrict(currentAddress) : demoAddress },
        { title: '배송일자', detail: dateLabel(currentDate) },
        { title: '주문번호', detail: order.id },
        { title: '제품명', detail: order.components || order.product },
        { title: '주문상태', detail: { created: '납품생성', dispatched: '출고' }[type] || '납품대기' },
        { title: '판매유형', detail: type === 'subscription' ? '구독' : '일시불' }
      ];
    }

    showFirstPhaseEditContext(message, id, visitKey) {
      const no = this.scenario.no;
      const select = (items, titles) => items.filter(({ title }) => titles.includes(title));
      if (no === 3 && this.context.billingVerified) {
        this.showPaymentEditContext(message, id);
      }
      if (no === 10 && this.isKnownSessionOwner()) {
        if (['transferContractDetails', 'transferAirPaid'].includes(id)) {
          this.context.transferTarget = id === 'transferContractDetails' ? '직수 정수기 · WPU-1000' : '공기청정기 · ACL-1000';
        }
        if (this.context.transferTarget && ['S06', 'transfereePersonal', 'transfereeBusiness', 'transfereeConsent', 'transfereePapers'].includes(id)) {
          message.items = [{ title: '대상 계약', detail: this.context.transferTarget },
            { title: '현재 계약자', detail: maskCustomerField('계약자 이름', this.#sessionIdentity.name) },
            ...(id === 'transfereeConsent' ? this.context.transfereePreview ?? [] : []), ...message.items];
        }
      }
      if (no === 14 && visitKey && this.context.phoneVerified) {
        const field = visitEditFields[id];
        if (field) {
          const original = this.visitItems(visitKey);
          const newAddress = id === 'S04' && this.context.modifiedAddress
            ? [{ title: '새 방문주소', detail: neighborhood(this.context.modifiedAddress) }] : [];
          message.items = [...select(original, ['접수번호', '접수제품']),
            ...select(original, [field]).map(({ title, detail }) => ({ title: `현재 ${title}`, detail })), ...newAddress, ...message.items];
        } else if (id === 'S10' && this.context.visitEditBefore?.length) {
          message.items = [...message.items, ...this.context.visitEditBefore.map(({ title, detail }) => ({ title: `변경 전 ${title}`, detail }))];
        }
      }
      if (no === 17 && this.context.deliveryOrderKey && this.context.phoneVerified) {
        const fields = deliveryEditFields[id];
        const original = this.deliveryItems();
        if (fields) {
          const newAddress = id === 'S05' && this.context.modifiedAddress
            ? [{ title: '새 배송주소', detail: customerAddressDistrict(this.context.modifiedAddress) }] : [];
          message.items = [...select(original, ['주문번호', '제품명']),
            ...select(original, fields).map(({ title, detail }) => ({ title: `현재 ${title}`, detail })), ...newAddress, ...message.items];
        } else if (id === 'S07' && this.context.deliveryChange) {
          message.items = [...message.items,
            ...this.context.deliveryChange.before.map(({ title, detail }) => ({ title: `변경 전 ${title}`, detail }))];
        } else if (id === 'S08' && this.context.deliveryNote) {
          message.items = [...select(original, ['주문번호', '제품명', '배송일자']), ...message.items];
        }
      }
    }

    showPaymentEditContext(message, id) {
      if (id === 'changeContract') this.context.paymentEdit = undefined;
      if (paymentEditDetails.has(id)) {
        const record = message.items.find(({ title }) => title === '결제정보');
        if (record) {
          const [method, instrument, day] = record.detail.split('\n');
          const contract = id === 'bundlePaymentDetails' ? '정수기·공기청정기 묶음' : message.items[0].title;
          const updated = this.editedPaymentInstrument(contract);
          const current = updated?.display ?? `${method.replace(/^출금유형 /, '')} · ${instrument}`;
          const summary = message.items.find(({ title }) => title === '청구·납부');
          const testCase = this.demoPaymentEditCase();
          const bundled = id === 'bundlePaymentDetails';
          const naver = id === 'naverPaymentDetails';
          const settled = this.#settledBillPayments.get(this.billPaymentKey(contract));
          const paid = Boolean(settled?.current || summary?.detail.includes('당월 요금 납부 여부 납부 완료')
            || bundled && testCase === 'paidBundle');
          const arrears = naver ? testCase === 'naverArrears' ? 3 : 2 : 0;
          if (summary && paid) summary.detail = this.reviewedBillSummary(summary.detail, { ...settled, current: paid });
          else if (summary && settled?.past) summary.detail = this.reviewedBillSummary(summary.detail, settled);
          if (naver) {
            if (testCase === 'naverArrears' && summary) summary.detail = summary.detail.replace('33,800원', '50,700원');
            message.items.push({ title: '미납 회차', detail: `${arrears}회` });
          }
          this.context.paymentEdit = { id, contract, current, day, bundled, naver, paid, arrears };
          if (updated) record.detail = `${updated.display}\n${day}`;
        }
      } else if (id === 'naverArrearsApplication') {
        this.context.paymentEdit = { contract: message.items[0].detail, current: '', day: '' };
      }
      const target = this.context.paymentEdit;
      if (!target) return;
      const payment = this.context.payment;
      const newMethod = payment && `${payment.account ? '계좌 자동이체 · ' + payment.bank : payment.title + ' 자동납부'} · ${payment.masked}`;
      if (paymentEditSteps.has(id)) {
        message.items = [{ title: '대상 계약', detail: target.contract },
          ...(target.current ? [{ title: '현재 결제수단', detail: target.current }] : []),
          ...(target.day ? [{ title: '현재 결제일', detail: target.day.replace(/^이체일·결제일 /, '') }] : []),
          ...(id === '$auth' && newMethod ? [{ title: '등록할 결제수단', detail: newMethod }] : []), ...message.items];
        if (['S04', 'S05', '$auth'].includes(id)) message.recordGroups = [{ items: message.items, compact: true }];
      } else if (id === 'S08' && newMethod) {
        message.items = [{ title: '대상 계약', detail: target.contract },
          ...(target.current ? [{ title: '변경 전 결제수단', detail: target.current }] : []), ...message.items,
          { title: '적용 시점', detail: target.paid ? '다음 달 납부부터' : '이번 달 납부부터' }];
      }
    }

    recordPaymentEditEvent(event) {
      this.context.paymentEditEvents = [...(this.context.paymentEditEvents ?? []), event];
    }

    paymentEditKey(product) {
      const owner = this.#sessionIdentity;
      return owner && product ? `${normalize(owner.name)}:${normalize(owner.phone)}:${product}` : null;
    }

    editedPaymentInstrument(product = this.context.product) {
      const key = this.paymentEditKey(product);
      return key && this.context.billingVerified ? this.#editedPaymentMethods[key] : undefined;
    }

    billPaymentKey(product = this.context.product) {
      const key = this.paymentEditKey(product);
      return key && this.context.billingVerified ? key + ':' + estimateDateRange().today.slice(0, 7) : '';
    }

    reviewedBillSummary(detail, paid) {
      const cleared = paid.past ? detail.replace(/미납금\(당월 미포함\) \d[\d,]*원/u, '미납금(당월 미포함) 0원') : detail;
      return paid.current ? cleared.replace('당월 요금 납부 여부 납부 미완료', '당월 요금 납부 여부 납부 완료') : cleared;
    }

    currentPaymentItems(receipt) {
      const product = this.context.product;
      const model = { '직수 정수기': 'WPU-1000', '공기청정기': 'ACL-1000', 전기레인지: 'ERA-1000' }[product];
      const target = [product, model].filter(Boolean).join(' · ');
      return [
        { title: '당월 납부 상태', detail: '납부 완료' },
        { title: '납부 대상', detail: target },
        { title: '납부 금액', detail: billingAmountText(receipt.amounts.current) },
        { title: '납부 방법', detail: receipt.method },
        ...(receipt.amounts.past ? [{ title: '이전 미납금을 포함한 결제액', detail: billingAmountText(receipt.total) }] : [])
      ];
    }

    showReviewedCurrentPayment(screen) {
      if (!['waterPaymentStatus', 'airPaymentStatus', 'S04', 'S05', 'S06', 'electricPaymentToday', 'paymentBefore'].includes(screen)) return false;
      const paid = this.#settledBillPayments.get(this.billPaymentKey());
      if (screen === 'airPaymentStatus' && !paid?.past) return false;
      if (!paid?.current) {
        if (screen !== 'airPaymentStatus') return false;
        this.execute('airMonthlyUnpaid');
        return true;
      }
      const items = this.currentPaymentItems(paid.current);
      this.context.verifiedMonthReceipt = items;
      this.synthetic('선택하신 계약의 이번 달 요금 납부가 확인됐어요.', {
        id: 'reviewedCurrentPayment', kind: 'result', items,
        actions: [['구독료 입금 내역 확인', '@39'], ['다른 계약 확인', 'monthlyPaymentList'], ['추가 문의', '$menu'], ['상담 종료', '$finish']]
      });
      return true;
    }

    continueAfterBillPayment(screen) {
      const no = this.scenario.no;
      const settled = this.#settledBillPayments.get(this.billPaymentKey());
      if (!settled) return false;
      const paymentScope = billPaymentScopes[no][screen] ?? [];
      const airRequest = no === 4 && ['airChargeDetails', 'paymentScope', 'chargeCombined'].includes(screen);
      if (airRequest && settled.past !== settled.current) {
        this.execute(settled.past ? 'chargeAirCurrent' : 'chargePast');
        return true;
      }
      const paidDetail = no === 4
        ? ['chargeDetails', 'electricChargeDetails'].includes(screen) && settled.current
          || airRequest && settled.past && settled.current
        : ['S02', 'airArrears', 'dishwasherArrears'].includes(screen) && settled.past;
      const alreadyPaid = paymentScope.length > 0 && paymentScope.every((term) => settled[term]);
      if (!paidDetail && !alreadyPaid) return false;
      const terms = no === 5 ? ['past'] : airRequest ? ['current', 'past']
        : paymentScope.length ? paymentScope : ['current'];
      const receipts = terms.map((term) => [term, settled[term]]).filter(([, receipt]) => receipt);
      const [first, second] = receipts;
      const compact = first && (!second || first[1] === second[1]);
      const result = ([term, receipt], amount, prefix = '') => [
        { title: `${prefix}납부 금액`, detail: billingAmountText(amount ?? receipt.amounts[term]) },
        { title: `${prefix}납부 방법`, detail: receipt.method }
      ];
      const paymentItems = compact ? result(first, second && first[1].total)
        : receipts.flatMap((entry) => result(entry, undefined, entry[0] === 'current' ? '당월 ' : '이전 미납금 '));
      this.synthetic('이 대화에서 확인한 해당 요금은 이미 납부됐어요.', {
        id: 'billPaymentAlreadySettled', kind: 'result',
        items: [{ title: '납부 대상', detail: this.context.product }, { title: '납부 상태', detail: '납부 완료' }, ...paymentItems],
        actions: [['다른 계약 보기', no === 4 ? 'chargeContract' : 'arrearsContract'], ['추가 문의', '$menu'], ['상담 종료', '$finish']]
      });
      return true;
    }

    finishPaymentEdit(source) {
      const card = source === 'S04';
      const operation = card ? 'IF_AICC_P006' : 'IF_AICC_P007';
      this.recordPaymentEditEvent(operation);
      if (this.demoPaymentEditCase() === (card ? 'cardSaveFailure' : 'cmsSaveFailure')) {
        this.execute('paymentEditSaveFailure');
        return;
      }
      const target = this.context.paymentEdit;
      const payment = this.context.payment;
      const key = this.paymentEditKey(target?.contract);
      if (target?.id && payment && key) {
        const title = payment.account ? payment.bank : payment.title;
        const method = payment.account ? '계좌 자동이체' : '신용·체크카드 자동납부';
        const month = estimateDateRange().today.slice(0, 7);
        const instrument = [title === '신용·체크카드' ? undefined : title, payment.masked].filter(Boolean).join(' · ');
        this.#editedPaymentMethods[key] = {
          title, method, instrument, masked: payment.masked, kind: payment.account ? 'transfer' : 'saved',
          display: `${method} · ${instrument}`,
          appliesFrom: target.paid ? offsetDate(`${month}-01`, 32).slice(0, 7) : month
        };
      }
      this.recordPaymentEditEvent('IF_AICC_P021');
      this.execute('S08');
    }

    deliveryOrderEntry() {
      return { subscription: 'subscriptionOrder', dispatched: 'createdOrder' }[this.deliveryOrderType()] || 'S03';
    }

    resetDeliveryDraft() {
      this.context.modifiedAddress = undefined;
      this.context.dateIso = undefined;
      this.context.date = undefined;
      this.context.deliveryDate = undefined;
      this.context.deliveryDateRequest = undefined;
    }

    recordDeliveryEvent(event) {
      this.context.deliveryEvents = [...(this.context.deliveryEvents ?? []), event];
    }

    serviceRegistrationEntry() {
      return this.context.serviceProduct?.detail || this.context.serviceProduct?.model ? 'S02' : 'serviceModel';
    }

    showServiceProvider(provider, back) {
      this.synthetic('이 제품의 서비스는 해당 대행업체에서 접수해 주세요.', {
        id: '$externalServiceProvider', kind: 'handoff', items: [{ title: '서비스 대행업체', detail: provider }],
        actions: [['대행업체 연락처 안내', '@41'], ['제품 다시 선택', back]]
      });
    }

    applyTransferRecordDisplay(screen) {
      if (['transferStatusList', 'transferCancelList'].includes(screen.id)) {
        const cancel = screen.id === 'transferCancelList';
        const records = [...this.#transferApplications.values()].filter((record) => !cancel || !record.cancelled);
        screen.items = records.map((record) => ({
          title: transferLabel(record), detail: `${record.number} · ${record.model} · ${record.cancelled ? '취소 완료' : '신청 접수'}`
        }));
        screen.explicitActions = [
          ...records.map((record) => [transferLabel(record) + ' 선택', cancel ? '$reviewTransferCancellation' : '$viewTransferApplication']),
          ...screen.explicitActions.filter(([label]) => !label.endsWith('선택'))
        ];
        return;
      }
      const record = this.#transferApplications.get(this.context.transferReceipt);
      if (!record || !['S07', 'S08', 'transferPending', 'transferCancelConfirm', 'transferCancelled', 'transferAlreadyCancelled'].includes(screen.id)) return;
      screen.items = [
        { title: '접수번호', detail: record.number },
        { title: '대상 계약', detail: `${record.product} · ${record.model}` },
        ...(screen.items ?? []).filter(({ title }) => !['접수번호', '대상 계약', '대상 제품'].includes(title))
      ];
    }

    transferAirScreen() {
      return this.#transferPayment.arrears && this.#transferPayment.current ? 'transferAirPaid' : 'S04';
    }

    symptomStep() {
      const id = this.screen?.id;
      if ((this.scenario?.no === 11 && id === 'S02') || id === 'serviceSymptom' || id === 'editSymptomPicker') return 0;
      if (id === '$symptomGroup') return 1;
      if (id === '$symptomIssue') return 2;
      return null;
    }

    symptomOptions(step) {
      const path = this.context.symptomPath ?? [];
      const family = this.context.serviceProduct?.family ?? serviceVisits[this.context.serviceVisit]?.family ?? 'water';
      const categories = [...(productSymptoms[family] ?? []), ...commonSymptoms];
      if (step === 0) return categories;
      const category = categories.find((item) => item.title === path[0]);
      if (step === 1) return category?.groups ?? [];
      return category?.groups.find((item) => item.title === path[1])?.issues ?? [];
    }

    selectedScheduleDate() {
      const key = pairedDateKeys[this.screen?.bookingStage];
      return key ? (this.context[key] ? dateLabel(this.context[key]) : '') : this.context.date || '';
    }

    scheduleCalendar(actions) {
      const { no } = this.scenario ?? {};
      const screen = this.screen;
      if (!screen || this.candidates.length || !(screen.id === schedulingScreens[no] || screen.bookingStage)) return null;
      const key = pairedDateKeys[screen.bookingStage];
      const selected = key ? this.context[key] : this.context.dateIso;
      if (!selected && !actions.some(({ target }) => target === '$date')) return null;
      const dates = this.scheduleDates(true);
      if (!dates.length) return null;
      return {
        key: `${no}:${screen.id}`,
        today: estimateDateRange().today,
        dates,
        selected: dates.includes(selected) ? selected : undefined,
        preferred: no === 17 ? this.context.deliveryDate : undefined,
        moreActionId: actions.find(({ target }) => target === '$moreDates')?.id,
        requestId: actions.find(({ target }) => scheduleRequests.has(target))?.id
      };
    }

    chooseCalendarDate(iso) {
      const calendar = this.scheduleCalendar(this.actionList());
      if (!calendar?.dates.includes(iso) || calendar.selected === iso) return this.getState();
      return this.applyAction({ id: 'calendar:' + iso, label: dateLabel(iso) + ' 선택', target: '$date' }, {});
    }

    serviceBookingReview() {
      if (this.scenario?.no !== 12 || this.screen?.id !== 'S05' || !this.context.date) return [];
      return [
        { title: '제품', detail: this.serviceProductLabel() },
        { title: '증상', detail: this.context.serviceSymptom },
        { title: '연락처', detail: this.context.visitPhone || this.context.maskedPhone },
        { title: '방문 일정', detail: this.context.date },
        { title: '방문 주소', detail: this.context.visitAddress },
      ].filter(({ detail }) => detail);
    }

    saveScheduleDate(label, stage = this.screen.bookingStage) {
      const date = label.replace(/ 선택$/, '');
      const key = pairedDateKeys[stage];
      const iso = this.scheduleDates(true, stage).find((day) => dateLabel(day) === date);
      if (key) {
        this.context[key] = iso;
      } else {
        this.context.date = date;
        this.context.dateIso = iso;
      }
      return date;
    }

    continueFromSchedule(date) {
      const nextScreen = this.screen.afterDateSelection;
      if (nextScreen) {
        this.sayBot(`${date}을 분리 방문일로 선택했어요.`, { demo: true });
        this.execute(nextScreen);
        return;
      }
      const request = this.actionList().find(({ target, disabled }) => !disabled && scheduleRequests.has(target));
      this.sayBot(request ? `${date}을 선택했어요. ‘${request.label}’을 눌러 주세요.` : `${date}을 선택했어요.`, { demo: true });
    }

    scheduleDates(all = false, stage = this.screen?.bookingStage) {
      const no = this.scenario.no;
      const { today } = estimateDateRange();
      if (no === 36) {
        const firstAvailable = nextWeekday(offsetDate(today, 1));
        return [firstAvailable, nextWeekday(firstAvailable)];
      }
      let first = offsetDate(today, [14, 17].includes(no) ? 0 : 1);
      let last = offsetDate(today, 30);
      const move = this.context.moveDate;
      const visitService = serviceVisits[this.context.serviceVisit]?.service;
      const split = stage === 'split' || !stage && (no === 8 || no === 14 && visitService === '분리');
      const reinstall = stage === 'reinstall' || !stage && (no === 9 || no === 14 && visitService === '재설치');
      if (move && split && move <= last) last = offsetDate(move, -1);
      if (move && reinstall) {
        const minimum = no === 14 ? nextWeekday(move) : offsetDate(move, 1);
        if (minimum > first) first = minimum;
      }
      if (stage === 'reinstall' && this.context.splitDate) {
        const minimum = offsetDate(this.context.splitDate, 1);
        if (minimum > first) first = minimum;
      }
      if (no === 17 && this.deliveryOrderType() === 'unavailable') return [];
      if (no === 17 && !all) {
        const requested = this.context.deliveryDate || offsetDate(today, 7);
        const minimum = offsetDate(requested, -2);
        const maximum = offsetDate(requested, 2);
        if (minimum > first) first = minimum;
        if (maximum < last) last = maximum;
      }
      const visit = this.context.serviceVisit;
      const order = this.context.deliveryOrderKey;
      const unavailableDate = no === 14 && visit && this.context.modifiedAddress && this.context.visitAddressNeedsDate
        ? this.serviceVisitDate(visit) : no === 17 && order && this.context.modifiedAddress && this.deliveryOrderType() === 'reschedule'
          ? this.deliveryOrderDate(order, today) : undefined;
      return Array.from({ length: 31 }, (_, index) => offsetDate(first, index)).filter((date) => date <= last && date !== unavailableDate);
    }

    showSymptomStep(step) {
      if (step === 0) {
        this.execute({ 11: 'S02', 12: 'serviceSymptom', 14: 'editSymptomPicker' }[this.scenario.no]);
        return;
      }
      this.synthetic(step === 1 ? '어느 항목에 문제가 있나요?' : '가장 가까운 증상을 선택해 주세요.', {
        id: step === 1 ? '$symptomGroup' : '$symptomIssue', demo: false
      });
    }

    finishSymptom(text, outcome) {
      this.context.serviceSymptom = text;
      if (this.scenario.no === 11) {
        this.execute(outcome === 'urgent' ? 'S04' : outcome === 'noWater' ? 'S05' : 'S06');
      } else if (this.scenario.no === 12) {
        this.execute(outcome === 'urgent' ? 'serviceSafety' : outcome === 'noWater' ? 'serviceSelfHelp' : this.serviceRegistrationEntry());
      } else {
        this.execute('editSymptomConfirm');
      }
    }

    activeSelection() {
      const no = this.scenario?.no;
      const id = this.screen?.id;
      if (no === 9 && id === 'priorReinstallProduct') return { kind: 'service-product', title: '재설치 제품 확인' };
      if ([11, 12].includes(no) && id === 'S01') {
        return { kind: 'service-product', title: this.isKnownSessionOwner() ? '나의 보유제품' : '제품 선택' };
      }
      if ([8, 9].includes(no) && id === 'S02') {
        return { kind: 'service-product', title: '보유 제품 선택' };
      }
      const step = this.symptomStep();
      if (step !== null) {
        return { kind: 'service-symptom', title: '증상 선택', step,
          detail: this.serviceProductLabel(), path: [...(this.context.symptomPath ?? [])] };
      }
      if (no === 6 && id === 'S02') {
        return { kind: 'partner-card', title: '제휴카드 선택', detail: '카드별 혜택과 신청 안내를 확인해 주세요.' };
      }
      if (id === '$issuerPicker' || id === '$installmentIssuerPicker' || id === '$savedPicker') {
        return { kind: 'card-issuer', title: id === '$savedPicker' ? '등록된 결제수단 선택' : '사용할 카드 선택' };
      }
      if (id === '$receiptPicker') {
        return { kind: 'card-transaction', title: '카드 결제 내역 선택' };
      }
      if ([4, 5].includes(no) && (
        typeof this.screen.paymentAmount === 'number' || ['oneTimeMethods', 'receiptPaymentMethods', 'invoiceReceiptMethods'].includes(id)
      )) {
        return { kind: 'payment-method', title: '결제수단 선택' };
      }
      return null;
    }

    selectionActions() {
      const no = this.scenario.no;
      const id = this.screen.id;
      if (no === 26 && id === 'mergePaymentEditScope') {
        const choices = (this.context.mergePaymentCandidates ?? []).map(({ label, product }, index) => ({
          id: `merge-payment-edit:${index}`, label: `${label} 선택`, target: product ? '@3' : 'mergePaymentEditUnavailable'
        }));
        return [...choices, { id: 'merge-payment-back', label: '뒤로', target: 's4' }];
      }
      if (visitListScreens[no] === id) {
        const visits = this.availableVisits();
        const target = no === 13 ? '$visitDetails' : no === 34 ? 's4' : 'visitDetails';
        const actions = visits.slice(0, 5).map((key) => {
          const { product, service } = serviceVisits[key];
          return { id: 'visit:' + key, label: [product, service, '접수 선택'].filter(Boolean).join(' '),
            target };
        });
        if (visits.length > 5) actions.push({ id: 'visit:handoff', label: '다른 접수 건 상담사 문의', target: '$handoff' });
        return actions;
      }
      if ([16, 17].includes(no) && id === 'S02') return this.deliveryOrderKeys().map((key) => ({
        id: 'delivery:' + key, label: `${deliveryOrders[key].product} 주문 선택`, target: no === 16 ? 'S03' : '$deliveryOrder'
      }));
      const step = this.symptomStep();
      if (step !== null) {
        const choices = this.symptomOptions(step).map((item, index) => ({
          id: `symptom:${step}:${index}`, label: item.title, target: '$selectSymptom',
          card: { kind: 'symptom', title: item.title, detail: item.detail, icon: item.icon }
        }));
        const modelChoice = no === 11 && step === 0 && this.context.serviceProduct
          && !this.context.serviceProduct.detail && !this.context.serviceProduct.model;
        return [...choices, ...(modelChoice ? [{ id: 'symptom:model', label: '제품 모델명 입력', target: 'serviceDiagnosticModel' }] : []),
          { id: 'symptom:manual', label: '증상 직접 입력', target: 'customSymptom' },
          { id: 'symptom:back', label: step === 0 && no === 14 ? '변경 항목으로' : step === 0 ? '제품 다시 선택' : '이전 단계', target: '$symptomBack' }];
      }
      const list = this.partnerCards();
      if (no === 6 && id === 'S02') {
        const cards = list.length ? list : [samplePartner];
        return cards.map((card, index) => ({
          id: 'partner:' + index, target: 'S04',
          label: list.length ? card.title : '제휴카드 혜택 보기',
          card: {
            id: card.id, title: card.title, issuer: card.issuer, detail: card.detail, phone: card.phone,
            phoneLabel: card.phoneLabel, href: card.href, mediaKey: card.id, kind: 'partner'
          }
        }));
      }
      if (no === 6 && id === 'S04' && this.context.partnerCard) {
        return [
          { id: 'partner:restart', label: '다른 제휴카드 보기', target: 'S02' },
          { id: 'partner:ask', label: '추가 문의', target: '$menu' },
          { id: 'partner:finish', label: '상담 종료', target: '$finish' }
        ];
      }
      if (id === '$issuerPicker' || id === '$installmentIssuerPicker') {
        const target = id === '$installmentIssuerPicker' ? 'installmentCard' : no === 5 ? 'S05' : 'S04';
        return sampleIssuers.map((card, index) => ({
          id: 'issuer:' + index, target, label: card.title, card
        }));
      }
      if (id === '$savedPicker') {
        const instrument = this.context.registeredPayment ?? savedCard;
        return [
          { id: 'saved:sample', label: instrument.title + ' 선택', target: '$confirmPayment',
            card: { ...instrument, detail: instrument.masked + ' · 계약자 본인 명의' } },
          { id: 'saved:back', label: '다른 납부 방법', target: '$paymentOptions' }
        ];
      }
      if (id === '$receiptPicker') {
        return [{ id: 'receipt:sample', label: '11월 카드 결제 내역 선택', target: 's2', card: sampleTransaction }];
      }
      return null;
    }

    actionList() {
      if (this.candidates.length) return this.candidates.map((scenario) => ({
        id: `intent:${scenario.no}`, label: scenario.displayTitle || scenario.title, target: `@${scenario.no}`
      }));
      const screen = this.screen;
      if (!screen || screen.kind === 'internal-only' || screen.kind === 'closed') return [];
      const no = this.scenario.no;
      const targets = optionTargets[no]?.[screen.id] ?? [];
      const steps = screen.explicitActions ?? (screen.options ?? []).map((label, index) => [label, targets[index] ?? this.graphTarget(label)]);
      const extras = screen.explicitActions ? [] : continuation[no]?.[screen.id] ?? [];
      const custom = this.selectionActions();
      const defaults = [...steps, ...extras];
      if (no === 28 && screen.id === 's7' && this.context.careCustomerReturn && this.context.customerChange) {
        defaults.unshift(['안심OK 관할 지국 연락 요청', '@30']);
      }
      if (no === 19 && screen.id === 's7') {
        const knownOutstanding = giroContractKey(this.context.billContract) === 'air' && this.context.document !== '완납증명서';
        const paymentAction = defaults.findIndex(([, target]) => target === 'documentPaymentDecision');
        if (!knownOutstanding && paymentAction >= 0) defaults.splice(paymentAction, 1);
      }
      if ([11, 12].includes(no) && screen.id === 'S01' && this.isKnownSessionOwner()) {
        defaults.splice(1, 0, ...additionalServiceProducts.map(({ title }) => [title + ' 선택', no === 11 ? 'S02' : 'serviceSymptom']));
      }
      if (no === 10 && screen.id === 'S04' && this.#transferPayment.arrears) defaults.shift();
      if ([4, 5].includes(no) && this.context.transferPaymentReturn && ['S07', 'installmentResult'].includes(screen.id)) {
        defaults.unshift(['명의변경 계속', '@10']);
      }
      if (no === 9 && screen.id === 'S02' && this.context.priorReinstallProduct && this.context.phoneVerified) {
        defaults.unshift(['앞서 확인한 제품 선택', '$selectPriorReinstallProduct']);
      }
      if (no === 4 && screen.id === 'S07' && this.context.carePaymentReturn && this.context.product === carePaymentProduct) {
        defaults.unshift(['안심OK 방문 일정 다시 확인', '$resumeCareVisit']);
      }
      const selectedDate = this.selectedScheduleDate();
      if ((schedulingScreens[no] === screen.id || screen.bookingStage) && defaults.some(([, target]) => target === '$date')) {
        const dates = this.scheduleDates();
        const ordinary = defaults.filter(([, target]) => target !== '$date' && target !== '$moreDates');
        if (!dates.length) return [
          { id: 'schedule:unavailable', label: '예약 상담 연결', target: '$handoff', variant: 'primary' },
          ...ordinary.filter(([label]) => label === '뒤로').map(([label, target]) => ({ id: 'schedule:back', label, target, variant: 'secondary' }))
        ];
        const initialCount = no === 17 ? 5 : 4;
        defaults.splice(0, defaults.length, ...dates.slice(0, initialCount).map((date) => [dateLabel(date) + ' 선택', '$date']),
          ...(this.scheduleDates(true).length > Math.min(dates.length, initialCount) ? [['더보기', '$moreDates']] : []), ...ordinary);
      }
      const additions = (screen.addActions ?? []).filter(([label]) => !defaults.some(([original]) => original === label));
      const defaultActions = [...defaults, ...additions].map(([label, target], index) => ({ id: `action:${index}`, label, target }))
        .filter(({ target, label }) => (target !== '$date' || label !== `${selectedDate} 선택`)
          && (target !== '$address' || this.context.checkedAddress !== screen.id));
      const actions = custom ?? defaultActions;
      const selectionKind = this.activeSelection()?.kind;
      if (selectionKind === 'payment-method') {
        for (const action of actions) action.card = methodCards[action.label];
      }
      if (selectionKind === 'service-product') {
        for (const action of actions) {
          if (/^(직수 )?정수기 선택$/.test(action.label)) action.card = registeredServiceProduct;
          if ([11, 12].includes(no)) action.card ??= additionalServiceProducts.find(({ title }) => action.label === title + ' 선택');
          if (action.target === '$selectPriorReinstallProduct' && this.context.priorReinstallProduct) {
            action.card = { kind: 'product', title: this.context.priorReinstallProduct, detail: '앞서 확인한 제품' };
          }
        }
      }
      if (this.fields.length && !actions.length) actions.push({ id: 'submit', label: '확인', target: inputTargets[no]?.[screen.id] || this.graphTarget('확인') });
      if (!actions.length && screen.kind !== 'input') {
        if (screen.kind === 'handoff' && !/전달했|완료|등록됐/.test(screen.message) && screen.id !== '$handoff') {
          actions.push({ id: 'handoff', label: '상담사 연결', target: '$handoff' });
        }
        actions.push({ id: 'menu', label: '다른 문의', target: '$menu' });
      }
      const cancellationIntake = (no === 38 && ['subscriptionReason', 'singleReason', 'dispatchReason'].includes(screen.id))
        || (no === 40 && screen.id === 'withdrawalCardReason');
      return actions.map((action, index) => ({
        ...action,
        requiresFields: Boolean(this.fields.length && !['$resendOtp', 'membershipSerialGuide'].includes(action.target) && !/재전송|뒤로|나가기/.test(action.label)
          && !(no === 20 && screen.id === 's3' && action.target === '$handoff')
          && (cancellationIntake || !/취소/.test(action.label))),
        ...(action.target === '$commitVisitCancellation' && { disabled: !this.context.cancellationReason }),
        ...(screen.bookingStage && ['다음', '분리·재설치 접수'].includes(action.label) && { disabled: !selectedDate }),
        ...(no === 17 && screen.id === 'S05' && action.target === '$commitDeliveryChange' && { disabled: !selectedDate }),
        ...(no === 36 && screen.id === 's6' && action.label === '이 날짜로 요청' && { disabled: !selectedDate }),
        variant: (action.label === selectedDate + ' 선택'
          || action.target === '$selectCancellationReason' && action.label === this.context.cancellationReason)
          ? 'selected' : index === 0 ? 'primary' : 'secondary'
      }));
    }

    graphTarget(label) {
      const screen = this.screen;
      if (screen.id === 'phoneConfirm' || screen.id === '$phoneConfirm') {
        return /재전송/.test(label) ? '$resendOtp' : '$verifyOtp';
      }
      if (/인증번호 받기|휴대폰 확인/.test(label) && this.fields.some((field) => /휴대폰/.test(field.label))) return '$sendOtp';
      if (/상담사 연결|상담 문의하기/.test(label)) return '$handoff';
      if (/추가 문의|다른 문의/.test(label)) return '$menu';
      if (/상담 종료|나가기|여기서 마치기/.test(label)) return '$finish';
      const queue = this.scenario.edges.filter((edge) => edge.from === screen.stepId);
      const visited = new Set([screen.stepId]);
      while (queue.length) {
        queue.sort((a, b) => this.edgeScore(b, label) - this.edgeScore(a, label));
        const edge = queue.shift();
        if (visited.has(edge.to)) continue;
        visited.add(edge.to);
        const candidate = this.scenario.screens.find((item) => item.stepId === edge.to && ['choice', 'input', 'result'].includes(item.kind));
        if (candidate) return candidate.id;
        queue.push(...this.scenario.edges.filter((next) => next.from === edge.to));
      }
      return '$finish';
    }

    edgeScore(edge, label) {
      const text = normalize(edge.label);
      const word = normalize(label);
      if (text.length > 1 && word.length > 1 && (text.includes(word) || word.includes(text))) return 10;
      return /실패|미확인|불가|없음/.test(edge.label ?? '') ? -1 : 0;
    }

    submit(text) {
      const query = String(text ?? '').trim();
      if (!query || ['internal-only', 'closed'].includes(this.screen?.kind) || this.screen?.id === '$auth') return this.getState();
      const action = this.actionList().find((item) => normalize(item.label) === normalize(query));
      if (action && !action.requiresFields) return this.choose(action.id);
      if (this.fields.length === 1) return this.submitFields({ [this.fields[0].id]: query });
      if (this.fields.length) return this.getState();
      const scope = SKIXChat.corporateReply(query) || SKIXChat.inboundReviewReply(query);
      if (scope) {
        this.remember();
        this.clearWorkflow();
        this.sayUser(query);
        this.sayBot(scope);
        return this.getState();
      }
      if (/^(?:처음으로|다른\s*문의|상담\s*메뉴)$/.test(query)) {
        this.remember();
        this.sayUser(query);
        this.execute('$menu');
        return this.getState();
      }
      if (/^(?:상담사|상담원|상담사\s*연결|상담원\s*연결)$/.test(query)) {
        this.remember();
        this.sayUser(query);
        if (this.scenario) this.execute('$handoff');
        else this.sayBot('문의 내용을 먼저 알려주시면 적합한 상담을 안내할게요.');
        return this.getState();
      }
      if (monthlyPaymentIntent.test(query) && this.publicScenarios.some(({ no }) => no === 1)) return this.start(1, query);
      if (SKIXChat.screeningCallback(query) && this.publicScenarios.some(({ no }) => no === 33)) return this.start(33, query);
      const candidates = rankedScenarios(this.publicScenarios.filter(({ screens }) => screens[0]?.kind !== 'internal-only'), query);
      const first = candidates[0];
      const next = candidates[1];
      if (first && first.score >= 6 && (!next || first.score >= 200 || first.score - next.score > 0.015)) {
        return this.start(first.scenario.no === 3 ? 1 : first.scenario.no, query);
      }
      this.remember();
      this.sayUser(query);
      const possible = candidates.filter(({ score }) => score >= Math.max(1, (first?.score ?? 0) - 4));
      this.candidates = possible.slice(0, 4).map(({ scenario }) => scenario);
      this.sayBot(this.candidates.length
        ? '말씀하신 내용과 관련 있는 상담이에요. 원하시는 항목을 선택해 주세요.'
        : '어떤 업무를 도와드릴까요? ‘결제일’, ‘배송조회’, ‘AS 접수’처럼 궁금한 내용을 짧게 입력해 주세요.');
      return this.getState();
    }

    choose(actionId, values = {}, options = {}) {
      const action = this.actionList().find((item) => item.id === actionId || item.label === actionId);
      if (!action || action.disabled) return this.getState();
      return action.requiresFields ? this.submitFields(values, action.id, options) : this.applyAction(action, {}, options);
    }

    validateFieldValue(id, input, actionId, values = {}) {
      const field = this.fields.find((item) => item.id === id);
      if (!field) return '';
      const action = this.actionList().find((item) => item.id === actionId);
      if (action?.target === '$address' && !field.label.endsWith('주소')) return '';
      const error = validationError(field, input);
      if (!error && this.scenario.no === 20 && field.label === '희망 회수일' && input < estimateDateRange().today) {
        return '오늘 또는 그 이후 날짜를 선택해 주세요.';
      }
      if (!error && this.scenario.no === 26 && field.label === '통합할 계약') {
        const contracts = mergeContractList(input).map(giroContractKey);
        if (contracts.length < 3 || new Set(contracts).size !== contracts.length) {
          return '서로 다른 계약 세 건 이상을 쉼표로 구분해서 입력해 주세요.';
        }
      }
      if (!error && this.scenario.no === 26 && this.screen.id === 'mergeContracts' && field.label === '두 번째 계약') {
        const first = this.fields.find(({ label }) => label === '첫 번째 계약');
        const firstValue = values[first.id] ?? values[first.label];
        if (firstValue && giroContractKey(firstValue) === giroContractKey(input)) return '첫 번째 계약과 다른 계약을 입력해 주세요.';
      }
      if (!error && this.scenario.no === 28 && field.label === '발행 월'
        && (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(input) || input > estimateDateRange().today.slice(0, 7))) {
        return '이미 발행된 월을 YYYY-MM 형식으로 입력해 주세요.';
      }
      if (!error && this.scenario.no === 31 && field.label === '사용 평수' && !/^[1-9]\d*(?:\.\d+)?$/.test(input)) {
        return '사용 평수를 0보다 큰 숫자로 입력해 주세요.';
      }
      if (!error && this.scenario.no === 31 && field.label === '희망 재통화일' && input < estimateDateRange().today) {
        return '오늘 또는 그 이후 날짜를 선택해 주세요.';
      }
      if (!error && this.scenario.no === 45 && field.label === '선납 개월 수'
        && (!/^[1-9]\d*\s*(?:개월)?$/.test(input)
          || !Number.isSafeInteger(Number.parseInt(input, 10) * 29900))) return '1개월 이상의 개월 수를 숫자로 입력해 주세요.';
      if (!error && [24, 45].includes(this.scenario.no) && field.label === '납부 마감일' && input < estimateDateRange().today) {
        return '오늘 이후 날짜를 입력해 주세요.';
      }
      if (!error && this.scenario.no === 24 && field.label === '매출 회차' && !/^[1-9]\d*\s*회차$/.test(input)) {
        return '납부할 매출 회차를 숫자와 회차로 입력해 주세요.';
      }
      if (!error && this.scenario.no === 47 && field.label === '입금 금액'
        && !/^[1-9][\d,]*(?:\s*원)?$/.test(input)) return '입금 금액을 원 단위로 입력해 주세요.';
      if (!error && this.scenario.no === 44 && field.type === 'date' && input) {
        const { today } = estimateDateRange();
        const move = this.context.installationMoveDate;
        if (field.label === '희망 날짜' && move && input < nextWeekday(move)) {
          return '이사 예정일의 다음 영업일 이후 날짜를 입력해 주세요.';
        }
        if (input < today) return '오늘 이후 날짜를 입력해 주세요.';
      }
      if (!error && input && this.scenario.no === 7 && field.type === 'date') {
        const { today, until } = estimateDateRange();
        if (input < today || input > until) return '오늘부터 한 달 이내의 날짜를 입력해 주세요.';
      }
      if (!error && input && field.type === 'date') {
        const no = this.scenario.no;
        const { today } = estimateDateRange();
        if (no === 17 && field.label === '희망 배송일' && (input < today || input > offsetDate(today, 30))) {
          return '희망 배송일은 오늘부터 30일 이내에서 입력해 주세요.';
        }
        if ([8, 9].includes(no)) {
          if (field.label === '이사 예정일' && input <= today) return '이사 예정일은 내일 이후 날짜를 입력해 주세요.';
          if (/방문 희망일$/.test(field.label) && (input <= today || input > offsetDate(today, 30))) {
            return '방문 희망일은 내일부터 30일 이내에서 입력해 주세요.';
          }
          if (field.label === '재설치 방문 희망일' && this.context.moveDate && input <= this.context.moveDate) {
            return '재설치 방문 희망일은 이사 예정일 다음 날부터 입력해 주세요.';
          }
        }
      }
      return error;
    }

    submitFields(values, actionId, options = {}) {
      const choices = this.actionList().filter((action) => action.requiresFields);
      const action = (actionId && choices.find((item) => item.id === actionId || item.label === actionId))
        || choices.find((item) => item.target !== '$address') || choices[0];
      if (!action) return this.getState();
      const inputs = {};
      for (const field of this.fields) {
        inputs[field.label] = String(values?.[field.id] ?? values?.[field.label] ?? field.value ?? '').trim();
      }
      const allowed = this.screen.validate?.oneOf;
      const dateOrder = this.screen.validate?.dateOrder ?? [];
      const giroMembers = this.scenario.no === 25 && this.screen.id === 'giroMergeContracts'
        ? ['첫 번째 계약', '두 번째 계약', '추가할 계약'] : [];
      const mergeCount = this.scenario.no !== 26 ? undefined
        : { mergeContracts: 'two', mergeAdditionalContracts: 'multiple' }[this.screen.id];
      const additionalMergeKeys = mergeCount === 'multiple' ? mergeContractList(inputs['통합할 계약']).map(giroContractKey) : [];
      this.fields = this.fields.map((field) => {
        const input = inputs[field.label];
        let error = this.validateFieldValue(field.id, input, action.id, inputs);
        if (!error && allowed?.field === field.label
          && !allowed.sources.some((name) => giroMembers.length || mergeCount ? giroContractKey(inputs[name]) === giroContractKey(input)
            : normalize(inputs[name]) === normalize(input))) {
          error = '입력하신 계약 중에서 대표 계약을 입력해 주세요.';
        }
        if (!error && input && giroMembers.includes(field.label)
          && giroMembers.slice(0, giroMembers.indexOf(field.label)).some((member) => giroContractKey(inputs[member]) === giroContractKey(input))) {
          error = '이미 선택한 계약과 다른 계약을 입력해 주세요.';
        }
        const datePair = dateOrder.find(([earlier, later]) => earlier === field.label && inputs[later]);
        if (!error && mergeCount === 'multiple' && field.label === '대표 계약' && !additionalMergeKeys.includes(giroContractKey(input))) {
          error = '입력하신 계약 중에서 대표 계약을 입력해 주세요.';
        }
        if (!error && input && datePair && (datePair[2] ? input > inputs[datePair[1]] : input >= inputs[datePair[1]])) {
          error = datePair[2] ? `${datePair[0]}은 ${datePair[1]}과 같거나 그보다 앞서야 해요.`
            : `${datePair[0]}은 ${datePair[1]}보다 앞선 날짜를 입력해 주세요.`;
        }
        return { ...field, value: field.readonly ? field.value : undefined, error };
      });
      return this.fields.some((field) => field.error) ? this.getState() : this.applyAction(action, inputs, options);
    }

    applyAction(action, values, options = {}) {
      if (action.disabled) return this.getState();
      this.remember();
      if (options.echo !== false) this.sayUser(action.label);
      if (this.candidates.length) {
        this.candidates = [];
        this.openScenario(action.target.slice(1), action.label, false);
        return this.getState();
      }
      this.capture(action.label, values, action.card, action.id);
      const dateRequired = (['접수 요청', '변경 요청'].includes(action.label)
        || this.scenario.no === 17 && action.label === '확인') && schedulingScreens[this.scenario.no] === this.screen.id;
      if (dateRequired && !this.context.date) {
        this.sayBot('날짜를 먼저 선택해 주세요.');
        return this.getState();
      }
      const method = this.passMethod(action.label);
      if (method === 'PASS 본인인증' && this.isReusablePass(this.screen.id) && this.#sessionIdentity
        && !this.context.billingIdentityMismatch) {
        this.completePass({ method, target: action.target, source: this.screen.id, failure: this.screen.auth?.failure });
      } else if (method) {
        this.openAuth(method, action.target);
      } else {
        if (this.scenario.no === 28) this.saveCustomerChange(this.screen.id, action.target);
        this.execute(action.target, action.label, values);
      }
      return this.getState();
    }

    capture(label, values, card, actionId = '') {
      const screen = this.screen.id;
      const no = this.scenario.no;
      if (no === 10 && this.isKnownSessionOwner()) {
        const number = values['명의변경 접수번호'];
        if (number) this.context.transferReceipt = number.toUpperCase();
        if (['transferStatusList', 'transferCancelList'].includes(screen)) {
          const selected = [...this.#transferApplications.values()].find((record) => label === transferLabel(record) + ' 선택');
          if (selected) this.context.transferReceipt = selected.number;
        }
        if ((screen === 'transfereeConsent' && label === '동의하고 신청하기') || (screen === 'transfereePapers' && label === '신청 접수')) {
          const picked = transferContracts[this.context.transferTarget];
          if (picked) {
            this.#transferApplications.set(picked.number, picked);
            this.context.transferReceipt = picked.number;
          }
        }
      }
      if (no === 10 && ['transfereePersonal', 'transfereeBusiness'].includes(screen) && values.이름 && values['휴대폰 번호']) {
        this.context.transfereePreview = [
          { title: '새 계약자', detail: maskCustomerField('계약자 이름', values.이름) },
          { title: '새 계약자 연락처', detail: maskNumber(values['휴대폰 번호']) }
        ];
      }
      if (card?.kind === 'product' && [11, 12].includes(no)) {
        this.context.serviceProduct = card;
        this.context.symptomPath = [];
        this.context.serviceSymptom = undefined;
      }
      if (visitListScreens[no]) {
        const visitKey = actionId.startsWith('visit:') ? actionId.slice(6) : '';
        if (serviceVisits[visitKey]) this.context.serviceVisit = visitKey;
      }
      if ([16, 17].includes(no) && actionId.startsWith('delivery:')) {
        this.context.deliveryOrderKey = actionId.slice(9);
      }
      if ((no === 12 && screen === 'serviceModel' || no === 11 && screen === 'serviceDiagnosticModel') && values.모델명) {
        this.context.serviceProduct = { ...this.context.serviceProduct, detail: values.모델명 };
      }
      if ([8, 9, 12].includes(no)) {
        if (values.이름) this.context.visitApplicant = Array.from(values.이름)[0] + '○○';
        if (values.주소) {
          const address = neighborhood(values.주소);
          this.context.visitAddress = address;
          if (screen === 'pairSplitAddress') this.context.splitVisitAddress = address;
          if (screen === 'pairInstallAddress') this.context.reinstallVisitAddress = address;
        }
        const phone = values['서비스 당일 연락받으실 휴대폰 번호'];
        if (phone) this.context.visitPhone = maskNumber(phone);
        if (no === 12 && screen === 'registeredServiceAddress' && phone) this.context.visitAddress = demoAddress;
        if (screen === 'pairSplitAddress' && phone) {
          this.context.splitVisitPhone = maskNumber(phone);
          this.context.splitDate = undefined;
        }
        if (screen === 'pairInstallAddress' && phone) {
          this.context.reinstallVisitPhone = maskNumber(phone);
          this.context.reinstallDate = undefined;
        }
      }
      this.captureRouteMatches(label, values);
      if (card?.kind === 'partner') this.context.partnerCard = card;
      if (card?.kind === 'issuer') this.context.issuer = card;
      if (no === 23) {
        if (['receiptContractLookup', 'receiptPeriod'].includes(screen)) {
          this.context.cardReceiptTransaction = undefined;
          this.context.receiptRecipient = undefined;
          this.context.cardSlipHandoff = undefined;
        }
        if (screen === 'receiptPeriod') this.context.cardReceiptPeriod = values.시작일 + ' ~ ' + values.종료일;
        if (screen === '$receiptPicker' && card?.kind === 'payment-record') {
          this.context.cardReceiptTransaction = card.receiptItems;
        }
      }
      if ([4, 5].includes(no) && screen === 'eligibleInstallments' && /일시불|개월 할부/.test(label)) {
        this.context.installmentPeriod = label;
      }
      if ([4, 5].includes(no) && ['receiptTransfer', 'receiptVirtual', 'otherPayerReceiptVirtual'].includes(screen)) {
        this.context.paymentReceiptRequested = label === '뒤로' ? undefined : label === '현금영수증 신청';
      }
      if ([8, 9].includes(no)) {
        const product = values['제품명 또는 모델명'];
        if (product || screen === 'S02' && /정수기 선택$/.test(label)) {
          this.context.product = product || registeredServiceProduct.title;
          this.context.customMoveProduct = Boolean(product);
          this.context.movePackage = /묶음 계약의 직수 정수기 선택/.test(label);
        }
        if (['valveOption', 'pairValveOption'].includes(screen)) this.context.moveValve = label === '조리수 밸브 포함';
      }
      if ([3, 4, 5].includes(no) && values.카드번호) {
        const number = values.카드번호.replace(/\D/g, '');
        this.context.payment = {
          title: this.context.issuer?.title || (no === 3 ? '신용·체크카드' : '신한카드'),
          masked: '••••-••••-••••-' + number.slice(-4),
          passDeclined: number === declinedDemoPassInput.card,
          transactionDeclined: number === declinedDemoChargeInput.card
        };
      }
      if ([3, 4, 5].includes(no) && values.계좌번호) {
        const number = values.계좌번호.replace(/\D/g, '');
        this.context.payment = {
          account: true, bank: no === 3 ? values.은행명 : values.은행,
          masked: '••••-••••-' + number.slice(-4),
          passDeclined: number === declinedDemoPassInput.account,
          transactionDeclined: number === declinedDemoChargeInput.account
        };
      }
      if ([4, 5].includes(no) && screen === 'S06') this.context.virtualBank = values.은행;
      if (no === 45 && screen === 'quoteDelivery'
        || this.screen.explicitActions?.some(([, target]) => target === '$deliverNow' || target === '$slipHandoff')) {
        const email = values['이메일 주소'];
        const fax = values[no === 37 ? 'FAX 번호' : '팩스 번호'];
        const phone = values['휴대폰 번호'];
        if (email) {
          const [name, host] = email.split('@');
          this.context.receiptRecipient = name.slice(0, 1) + '••@' + host;
        }
        if (fax) this.context.receiptRecipient = '••-••••-' + fax.replace(/\D/g, '').slice(-4);
        if (phone) this.context.receiptRecipient = maskNumber(phone);
        if (no === 37) {
          this.context.documentRecipients = {
            email: email ? email.replace(/^(.).*?@/, '$1••@') : undefined,
            fax: fax ? '••-••••-' + fax.replace(/\D/g, '').slice(-4) : undefined
          };
        }
      }
      if (isBillingContractList(no, screen) && / 선택$/.test(label)) {
        this.context.product = label.replace(/ 선택$/, '');
        if ([4, 5].includes(no) && this.context.product !== '공기청정기') this.context.transferPaymentReturn = false;
      } else if (/정수기 선택|공기청정기 선택/.test(label)) {
        this.context.product = label.replace(' 선택', '');
      }
      if ((no !== 28 && /주소/.test(label)) || no === 17) {
        this.context.modifiedAddress = values.주소 || values['배송 주소'] || this.context.modifiedAddress;
      }
      if (no === 35 && ['s1', 'serviceOwnedKind'].includes(screen)) this.context.serviceKind = label;
      if (no === 33 && screen === 's1') this.context.contactInquiry = label;
      if (no === 31 && screen === 'subscriptionFamily') {
        this.context.subscriptionProduct = label;
        this.context.subscriptionPreferences = [];
      }
      if (no === 31 && ['s2', 'subscriptionWaterSetup', 'subscriptionAirSetup', 'subscriptionMattressSetup'].includes(screen)) {
        if (screen === 's2') this.context.subscriptionProduct = receiptReason(values['제품명 또는 모델명']);
        this.context.subscriptionPreferences = Object.entries(values)
          .filter(([field, value]) => field !== '제품명 또는 모델명' && value)
          .map(([title, value]) => ({ title, detail: title === '사용 평수' ? value + '평' : receiptReason(value) }));
      }
      if (no === 31 && screen === 'subscriptionCallbackDate' && values['희망 재통화일']) {
        this.context.subscriptionCallbackDate = dateLabel(values['희망 재통화일']);
      }
      if (no === 39) {
        if (screen === 's1') this.context.paymentKind = label;
        if (screen === 's2') this.context.billingLinkedContract = giroContractKey(values['계약 또는 제품명']);
      }
      if (screen === 's1' && no === 44) this.context.installationKind = label;
      if (no === 43) {
        if (screen === 's1') this.context.giftDisplaySource = undefined;
        if (['giftLookup', 'giftChangeLookup', 'giftSupportLookup', 'giftSellerLookup'].includes(screen)) {
          const key = normalize(values['계약 또는 제품명']);
          const fixtures = { sk261125060: 's3', sk261125061: 'naverBenefit', sk261125062: 'physicalGift' };
          this.context.giftDisplaySource = fixtures[key] ?? (/^(?:직수)?정수기(?:계약)?$/.test(key) ? 's3' : undefined);
        }
      }
      if (no === 44) {
        if (label === '직수 정수기 재설치 선택') this.context.installationProduct = '직수 정수기 WPU-1000';
        if (label === '식기세척기 재설치 선택') this.context.installationProduct = '식기세척기 DWA-2000';
        if (screen === 's2') {
          this.context.installationProduct = values['제품명 또는 모델명'];
          this.context.installationPlace = receiptReason(values['설치 장소'] ?? '');
        }
        if (screen === 's4' || screen === 's5') {
          this.context.installationMoveDate = undefined;
          this.context.installationAfterMove = label === '이사 후 설치 환경 확인';
          this.context.installationValve = undefined;
          this.context.installationVisitDraft = undefined;
          this.context.installationAppointment = undefined;
        }
        if (screen === 'installationApplicant' && values['휴대폰 번호'] && values.주소) {
          this.context.installationApplicantPhone = maskNumber(values['휴대폰 번호']);
          this.context.installationApplicantAddress = customerAddressDistrict(values.주소);
        }
        if (screen === 'valveChoice' && label.startsWith('조리수 밸브')) {
          this.context.installationValve = label === '조리수 밸브 함께 설치';
        }
        if (screen === 'installationMoveDate') this.context.installationMoveDate = values['이사 예정일'];
        if (screen === 's6' && values['희망 날짜']) {
          this.context.installationVisitDraft = {
            date: dateLabel(values['희망 날짜']),
            phone: values['방문 연락처'] ? maskNumber(values['방문 연락처']) : this.context.installationApplicantPhone,
            address: this.context.installationApplicantAddress
          };
        }
      }
      if (no === 46) {
        if (screen === 's1') this.context.refundKind = label;
        if (label === '이 주문이 맞아요') this.context.refundOrderDetails = this.screen.refundOrderDetails;
        if (screen === 's2') this.context.refundOrderDetails = undefined;
      }
      if (screen === 's2' && no === 18) this.context.contactTopic = label;
      if (no === 19) {
        if (['s1', 'invoiceFormats'].includes(screen)) {
          this.context.document = { 완납: '완납증명서', 수납: '수납내역서', 미납: '미납내역서', 계약서: '구독계약서' }[label] ?? label;
          this.context.documentSchedule = undefined;
          this.context.billDocumentSettings = { ...this.context.billDocumentSettings, '조회 기간': undefined,
            '선수금': undefined, '가해약 계약': undefined, '부가세 기준': undefined };
        }
        if (/^매월 \d+일$/.test(label)) this.context.documentSchedule = label;
        const option = {
          billAdvance: '선수금', billMonthlyAdvance: '선수금', billProvisional: '가해약 계약',
          billTax: '부가세 기준', billMonthlyTax: '부가세 기준'
        }[screen];
        if (option) this.context.billDocumentSettings = { ...this.context.billDocumentSettings, [option]: label };
        if (values.시작일 && values.종료일) this.context.billDocumentSettings = {
          ...this.context.billDocumentSettings, '조회 기간': `${values.시작일} ~ ${values.종료일}`
        };
        if (values['계약 또는 제품명']) {
          this.context.billContract = values['계약 또는 제품명'];
          this.context.billDocumentSettings = { ...this.context.billDocumentSettings, '대상 계약': paymentContractDisplay(this.context.billContract) };
        }
      }
      if (no === 20 && screen === 's3' && values['희망 회수일']) {
        const reason = values['해약 사유'];
        this.context.terminationDocumentRequest = [
          { title: '해약 유형', detail: receiptReason(values['해약 유형']) },
          { title: '해약 사유', detail: normalize(reason) === '이용종료' ? '제품 이용 종료' : receiptReason(reason) },
          { title: '희망 회수일', detail: values['희망 회수일'] }
        ];
      }
      if (no === 22) {
        if (screen === 's1') {
          this.context.serviceDocumentContract = undefined;
          this.context.serviceDocumentProduct = undefined;
        }
        if (screen === 'serviceContractLookup') this.context.serviceDocumentContract = values['계약 또는 제품명'];
        if (screen === 'serviceProductGroup') this.context.serviceDocumentProduct = label;
        if (screen === 's3') this.context.serviceKind = label;
      }
      if (no === 24 && values['계약 또는 제품명']) {
        const contract = values['계약 또는 제품명'];
        this.context.giroSelectedContract = paymentContractDisplay(contract);
        this.context.giroPaymentContract = giroContractKey(contract);
      }
      if (no === 24 && screen === 'virtualAccountIssue') {
        this.context.giroVirtualIssue = ['매출 회차', '납부 마감일', '은행'].map((title) => ({ title, detail: values[title] }));
      }
      if (no === 25 && screen === 'giroGroupContract') {
        this.context.giroSourceContract = paymentContractDisplay(values['계약 또는 제품명']);
        this.context.giroGroupRequest = undefined;
      }
      if (no === 25 && screen === 'giroMergeContracts') {
        this.context.giroGroupRequest = [
          { title: '요청 구분', detail: '고지서 통합' },
          { title: '대표 계약', detail: paymentContractDisplay(values['대표 계약']) },
          { title: '통합 대상 계약', detail: [values['첫 번째 계약'], values['두 번째 계약'], values['추가할 계약']]
            .filter(Boolean).map(paymentContractDisplay).join(' · ') }
        ];
      }
      if (no === 25 && ['giroSplitAll', 'giroSplitSome'].includes(screen)) {
        const all = screen === 'giroSplitAll';
        const contractLabel = all ? '대표 계약' : '분리할 계약';
        this.context.giroGroupRequest = [
          { title: '요청 구분', detail: all ? '묶음 전체 분리' : '일부 계약 분리' },
          { title: contractLabel, detail: paymentContractDisplay(values[contractLabel]) }
        ];
      }
      if (no === 25 && screen === 's5') {
        this.context.giroDeliveryMethod = label;
        this.context.giroEvidence = undefined;
      }
      if (no === 25 && screen === 'giroEvidence' && label !== '뒤로') this.context.giroEvidence = label;
      if (no === 26 && ['mergeContracts', 'mergeAdditionalContracts'].includes(screen)) {
        this.context.mergeSelectionScreen = screen;
        this.context.representativeContract = paymentContractDisplay(values['대표 계약']);
        const contracts = screen === 'mergeContracts' ? [values['첫 번째 계약'], values['두 번째 계약']]
          : mergeContractList(values['통합할 계약']);
        this.context.mergeMembers = contracts.map(paymentContractDisplay).join(' · ');
        this.context.mergePaymentCandidates = contracts.map((contract) => ({
          key: giroContractKey(contract), label: paymentContractDisplay(contract), product: paymentGroupProducts.get(giroContractKey(contract))
        }));
      }
      if (no === 26 && screen === 'mergePaymentEditScope' && actionId.startsWith('merge-payment-edit:')) {
        const { label: selected, product } = this.context.mergePaymentCandidates[Number(actionId.split(':')[1])];
        this.context.mergePaymentEditSelection = selected;
        if (product) Object.assign(this.context, { product, billingVerified: true });
      }
      if (no === 26 && screen === 's5') {
        this.context.mergeEvidence = label === '증빙 정보도 변경' ? '대표 계약 기준으로 변경' : '기존 정보 유지';
      }
      if (no === 27 && screen === 'splitLookup') {
        this.context.representativeContract = paymentContractDisplay(values['계약 또는 제품명']);
      }
      if (no === 27 && screen === 'splitSelection') this.context.splitSelectedContract = values['분리할 계약'];
      if (no === 29) {
        if (screen === 's6' && values.주소 && values['휴대폰 번호']) {
          this.context.filterPickupContact = [
            { title: '회수할 주소', detail: customerAddressDistrict(values.주소) },
            { title: '회수 연락처', detail: maskNumber(values['휴대폰 번호']) }
          ];
        }
        if (screen === 'filterLookup') {
          const contract = values['계약 또는 제품명'];
          this.context.filterContract = paymentContractDisplay(contract);
          this.context.filterContractKey = giroContractKey(contract);
          this.context.filterVerified = false;
          this.context.filterRegisteredAddress = neighborhood(this.#filterAddresses.get(this.context.filterContractKey)?.delivery ?? values.주소);
          this.context.filterAddressDraft = undefined;
          this.context.filterProposedAddress = undefined;
          this.context.filterPreviousAddress = undefined;
        }
        if (['filterChangedAddress', 'filterAddressOnly'].includes(screen) && values.주소) {
          this.context.filterAddressDraft = values.주소;
          this.context.filterProposedAddress = neighborhood(values.주소);
        }
        if (screen === 'filterIssue' || screen === 's4' && label === '기존 주소 사용'
          || screen === 'filterOldAddress' && label === '등록 배송지 유지') {
          this.context.filterAddressDraft = undefined;
          this.context.filterProposedAddress = undefined;
          this.context.filterPreviousAddress = undefined;
        }
        const approved = screen === 'filterAddressOnly' && label === '주소 변경'
          || screen === 'filterRecoveryReview' && label === '회수·재발송 요청';
        if (approved && this.context.filterAddressDraft && this.context.filterVerified) {
          const key = this.context.filterContractKey;
          const delivery = this.context.filterAddressDraft;
          const use = screen === 'filterAddressOnly' ? delivery : this.#filterAddresses.get(key)?.use;
          this.#filterAddresses.set(key, { delivery, use });
          this.context.filterPreviousAddress = this.context.filterRegisteredAddress;
          this.context.filterRegisteredAddress = this.context.filterProposedAddress;
          this.context.filterAddressDraft = undefined;
        }
      }
      if (no === 30 && screen === 'careLookup') {
        this.context.careContract = paymentContractDisplay(values['계약 또는 제품명']);
        this.context.careAddress = neighborhood(values.주소);
        this.context.careAppointmentDate = undefined;
      }
      if (no === 30 && screen === 's2') {
        this.context.careAppointmentDate = this.fill(this.screen.items?.find(({ title }) => title === '방문 예정일')?.detail);
      }
      if (no === 30 && values['요청 내용']) {
        this.context.careRequestKind = {
          careVisitMonthChange: '방문월 변경', careReschedule: '방문 날짜 변경', careEarlier: '사전 점검',
          careCallback: '방문 담당자 연락', careStopNotice: '방문 중지·특별관리 확인'
        }[screen];
        if (this.context.careRequestKind) this.context.careRequestNote = receiptReason(values['요청 내용']);
      }
      if (no === 32 && screen === 's2' && values['제품 제조번호']) {
        const serial = values['제품 제조번호'];
        this.context.membershipSerialCodes = serial.length === 22
          ? { year: serial.slice(14, 15), month: serial.slice(15, 17) }
          : { year: serial.slice(15, 17), month: serial.slice(17, 18).toUpperCase() };
      }
      if (no === 34 && screen === 'visitCallbackNote') {
        const note = values['요청 사항'];
        this.context.visitCallbackNote = note ? receiptReason(note) : undefined;
      }
      if (no === 36 && screen === 's2') {
        const contract = values['계약 또는 제품명'];
        this.context.returnContract = paymentContractDisplay(contract);
        this.context.returnSameDay = /^SK-261125-037$/i.test(contract);
        this.context.date = undefined;
        this.context.dateIso = undefined;
      }
      if (no === 36 && screen === 'returnNote') this.context.returnRequestNote = receiptReason(values['요청 내용']);
      if (no === 42 && ['membershipLookup', 'extensionLookup', 'terminationLookup', 'replacementLookup'].includes(screen)
        && values['계약 또는 제품명']) {
        this.context.membershipContract = paymentContractDisplay(values['계약 또는 제품명']);
        this.context.membershipTerminationArrears = /^SK-261125-043$/i.test(values['계약 또는 제품명']);
      }
      if (no === 42 && screen === 's6' && values['해약 희망일']) {
        const date = values['해약 희망일'];
        this.context.membershipTerminationDate = date.slice(0, 4) + '년 ' + dateLabel(date);
        this.context.membershipTerminationReason = receiptReason(values['해약 사유']);
      }
      if (no === 45) {
        if (values['계약 또는 제품명']) this.context.prepaidContract = prepaidRefundContractDisplay(values['계약 또는 제품명']);
        const years = screen === 'prepaidTerms' ? Number(/^([1-5])년/.exec(label)?.[1]) : 0;
        const months = years ? years * 12 : Number.parseInt(values['선납 개월 수'], 10);
        if (months) {
          const rate = years ? 2 + years * 2 : 0;
          const subtotal = 29900 * months;
          this.context.prepaid = { months, rate, start: years ? 12 : undefined,
            amount: rate ? Math.round(subtotal * (100 - rate) / 100) : subtotal };
        }
        const start = screen === 'prepaidStartChoice' && /^(12|13)회차/.exec(label)?.[1];
        if (start && this.context.prepaid?.start) this.context.prepaid = { ...this.context.prepaid, start: Number(start) };
        if (screen === 'prepaidPaymentMethods') {
          this.context.prepaidPayment = undefined;
          this.context.prepaidPaymentDate = undefined;
        }
        if (screen === 'prepaidCard' && label === '등록 카드로 납부') {
          this.context.prepaidPayment = { instrument: `${savedCard.title} · ${savedCard.masked}` };
        } else if (screen === 'prepaidNewCard' && values.카드번호) {
          this.context.prepaidPayment = { instrument: '카드 · 끝자리 ' + values.카드번호.replace(/\D/g, '').slice(-4),
            installment: values.할부기간, passDeclined: normalize(values.카드번호) === declinedDemoPassInput.card };
        } else if (screen === 'prepaidTransfer' && label === '등록 계좌로 이체') {
          this.context.prepaidPayment = { instrument: '실시간 계좌이체 · KB국민은행 · ••••-••••-1234' };
        } else if (screen === 'prepaidNewAccount' && values.계좌번호) {
          this.context.prepaidPayment = { instrument: '실시간 계좌이체 · ' + values.은행
            + ' · 끝자리 ' + values.계좌번호.replace(/\D/g, '').slice(-4), passDeclined: normalize(values.계좌번호) === declinedDemoPassInput.account };
        }
        if (screen === 's5') this.context.prepaidTax = label === '세금계산서 발행';
        if (screen === 'prepaidVirtual' && values['납부 마감일']) {
          this.context.prepaidBank = values.은행;
          this.context.date = dateLabel(values['납부 마감일']);
        }
      }
      if (no === 47) {
        if (values['계약 또는 제품명']) {
          this.context.billingLinkedContract = giroContractKey(values['계약 또는 제품명']);
          this.context.refundContract = prepaidRefundContractDisplay(values['계약 또는 제품명']);
          this.context.refundSelectedPayment = undefined;
        }
        if (screen === 'refundReasons') {
          this.context.refundReason = label;
          this.context.refundSelectedPayment = undefined;
        }
        const selected = this.screen.explicitActions?.find(([name]) => name === label)?.[1];
        if (['switchRefundVerified', 'replacementRefundVerified', 'transferRefundVerified'].includes(screen) && selected === 's6'
          || screen === 's5' && selected === 'retryCardCancellation') {
          this.context.refundSelectedPayment = this.screen.items.filter(({ title }) =>
            ['필터 교체비 납부', '납부 대상 월', '이전 계약자 출금액', '확인된 출금액', '현재 결제수단', '다시 결제할 금액'].includes(title));
        }
        if (screen === 's6' && values.계좌번호) {
          this.context.refundAccount = values.은행 + ' · ••••-••••-' + values.계좌번호.replace(/\D/g, '').slice(-4);
        }
      }
      if (no === 48) {
        if (values['계약 또는 제품명']) this.context.billingLinkedContract = giroContractKey(values['계약 또는 제품명']);
        if (screen === 'receiptOneTimeMethods') {
          this.context.receiptOneTimeMethod = label;
          this.context.receiptOneTimeNumber = undefined;
        }
        if (screen === 'receiptOneTimeNumber' && values['발행용 휴대폰 번호']) {
          this.context.receiptOneTimeNumber = maskNumber(values['발행용 휴대폰 번호']);
        }
        if (screen === 'receiptLookup') {
          const contract = values['계약 또는 제품명'];
          this.context.receiptSettingKey = /^SK-261125-048$/i.test(contract) ? 'SK-261125-048' : undefined;
          this.context.receiptContract = prepaidRefundContractDisplay(contract);
        }
        if (screen === 'receiptChangeReview' && label === '발행 변경 요청' && this.context.receiptSettingKey && this.isKnownSessionOwner()) {
          this.#enabledCashReceiptContracts.add(this.context.receiptSettingKey);
        }
      }
      if (no === 49) {
        if (screen === 's4') this.context.consent = label;
        if (label === '동의하기' || label === '동의 철회') {
          if (screen === 'marketingConsent') this.#consentSettings.marketing = label === '동의하기';
          if (screen === 'commercialConsent') this.#consentSettings.commercial = label === '동의하기';
        }
      }
      if (no === 28) {
        if (screen === 's1') {
          this.context.customerDraft = undefined;
          this.context.customerChange = undefined;
        }
        if (screen === 'customerInvoicePeriod') this.context.customerInvoicePeriod = values['발행 월'];
        const edit = customerEditScreens[screen];
        if (edit && this.context.phoneVerified && this.isKnownSessionOwner()) {
          const entries = Object.entries(edit.fields);
          if (entries.every(([, field]) => values[field])) {
            this.context.customerDraft = { source: screen,
              passDeclined: normalize(values[edit.fields['계약자 휴대폰 번호']]) === declinedDemoPassInput.phone,
              profile: Object.fromEntries(entries.map(([title, field]) =>
              [title, maskCustomerField(title, values[field])])) };
          }
        }
      }
      if (no === 37) {
        if (screen === 's1') {
          this.context.document = label;
          this.context.companyDocumentContract = undefined;
        }
        if (screen === 's3') this.context.companyDocumentContract = paymentContractDisplay(values['계약 또는 제품명']);
        if (['s1', 's5'].includes(screen)) {
          Object.assign(this.context, {
            recurring: screen === 's5' && label === '정기성',
            documentPeriod: undefined, documentSchedule: undefined, documentRecipients: undefined, channel: undefined
          });
        }
        if (label === '전월분 받기') this.context.documentPeriod = '전월분';
        if (screen === 's6') this.context.documentSchedule = values['정기 발송일'];
      }
      if (no === 38) {
        if (screen === 's2') {
          this.context.oneTimeOrder = /일시불/.test(values['계약 또는 제품명']);
          this.context.confirmedCancellationOrder = undefined;
        }
        if (['이 주문이 맞아요', '주문 메모로 남기기'].includes(label)) {
          this.context.confirmedCancellationOrder = this.screen.items.filter(({ title }) => ['제품', '주문번호', '배송 상태'].includes(title));
        }
        if (values['취소 사유']) this.context.orderCancellationReason = receiptReason(values['취소 사유']);
        if (screen === 'pendingOrderMemo') this.context.orderMemo = receiptReason(values['주문에 남길 내용']);
      }
      if (no === 40) {
        if (screen === 's2') this.context.withdrawal = { contract: paymentContractDisplay(values['계약 또는 제품명']) };
        const withdrawal = this.context.withdrawal;
        if (withdrawal && label === '해약철회 진행') {
          withdrawal.status = this.screen.items?.find(({ title }) => title === '해약 상태')?.detail ?? '해약 접수';
          withdrawal.payment = { cardWithdrawal: '카드', accountWithdrawal: '계좌' }[screen];
        }
        if (withdrawal && values['해약취소 사유']) {
          this.context.withdrawal = { ...withdrawal, reason: receiptReason(values['해약취소 사유']),
            note: values['취소 상세내용'] ? receiptReason(values['취소 상세내용']) : undefined };
        }
        if (withdrawal && screen === 'refundAccount') {
          this.context.withdrawal = { ...withdrawal, refundBank: receiptReason(values.은행),
            refundAccount: '••••-••••-' + values.계좌번호.replace(/\D/g, '').slice(-4) };
        }
      }
      const requestedDate = no === 7 && Object.hasOwn(values, '해약접수 예정일')
        ? values['해약접수 예정일'] || estimateDateRange().today : values['희망 날짜'];
      if (requestedDate) this.context.date = dateLabel(requestedDate);
      if (['moveStatus', 'customMoveStatus', 'pairMoveStatus'].includes(screen) && ['이사·이동 완료', '기타 · 공사 등'].includes(label)) {
        this.context.moveDate = undefined;
      }
      if ([8, 9, 14, 17].includes(no) && (Object.hasOwn(values, '이사 예정일') || Object.hasOwn(values, '희망 배송일'))) {
        if (Object.hasOwn(values, '이사 예정일')) this.context.moveDate = values['이사 예정일'];
        if (Object.hasOwn(values, '희망 배송일')) this.context.deliveryDate = values['희망 배송일'];
        this.context.date = '';
        this.context.dateIso = '';
      }
      if (values['휴대폰 번호'] && !values['인증번호']) this.context.maskedPhone = maskNumber(values['휴대폰 번호']);
      if (label === '등록된 번호로 받기') this.context.channel = '알림톡';
      if (no === 14 && screen === 'S02') {
        this.context.modifiedAddress = undefined;
        this.context.dateIso = undefined;
        this.context.date = undefined;
        this.context.moveDate = undefined;
        this.context.visitEditBefore = undefined;
      }
      if (no === 17 && screen === 'requestedDeliveryDate') this.context.deliveryDateRequest = {
        reason: values['일정 변경 사유'] && receiptReason(values['일정 변경 사유']),
        note: values['배송 변경 메모'] && receiptReason(values['배송 변경 메모'])
      };
      if (no === 17 && screen === 'S06') this.context.deliveryNote = receiptReason(values['전달 요청 사항']);
    }

    captureRouteMatches(label, values, editable = new Set(this.fields.filter((field) => !field.readonly).map((field) => field.label))) {
      const previous = this.context.routeMatches ?? {};
      const matches = { ...previous };
      for (const [id, data] of Object.entries(auditFlows[this.scenario.no]?.screens ?? {})) {
        for (const [index, rule] of (data.resolve?.rules ?? []).entries()) {
          const key = id + ':' + index;
          const prior = matches[key] ?? [];
          const eligible = rule.fields ?? ['$choice'];
          const pattern = new RegExp(rule.match, 'iu');
          const observed = eligible.filter((field) => field === '$choice'
            ? pattern.test(label) : editable.has(field) && Object.hasOwn(values, field));
          if (!observed.length) continue;
          matches[key] = [
            ...prior.filter((field) => !observed.includes(field)),
            ...observed.filter((field) => {
              const value = String(field === '$choice' ? label : values[field]);
              const fieldPattern = rule.patterns?.[field] ? new RegExp(rule.patterns[field], 'iu') : pattern;
              return fieldPattern.test(/휴대폰|전화번호/.test(field) ? value.replace(/\D/g, '') : value);
            }),
          ];
        }
      }
      this.context.routeMatches = matches;
    }

    passMethod(label) {
      if (!/PASS/.test(label) || !/인증|서명|재시도|다시 시도/.test(label)) return undefined;
      return /서명/.test(label) ? 'PASS 전자서명' : 'PASS 본인인증';
    }

    isReusablePass(source) {
      return !freshPassScreens[this.scenario.no]?.includes(source);
    }

    isKnownSessionOwner() {
      return this.#sessionIdentity?.name === demoIdentity.name
        && normalize(this.#sessionIdentity.phone) === normalize(demoIdentity.phone);
    }

    demoBillingContractCount(no) {
      const screen = billingContractScreens[no];
      if (!screen || this.#sessionIdentity?.name !== demoIdentity.name) return undefined;
      const phone = normalize(this.#sessionIdentity.phone);
      const count = no === 7 && demoPenaltyCases[phone] ? 1 : demoBillingContractCounts[phone];
      return count === 1 && !this.billingSingleContract(no, auditFlows[no]?.screens?.[screen]) ? undefined : count;
    }

    billingSingleContract(no, screen) {
      const penaltyCase = no === 7 ? demoPenaltyCases[normalize(this.#sessionIdentity?.phone)] : undefined;
      return screen?.singleContractByCase?.[penaltyCase] ?? screen?.singleContract;
    }

    demoPaymentEditCase() {
      if (this.#sessionIdentity?.name !== demoIdentity.name) return undefined;
      return demoPaymentEditCases[normalize(this.#sessionIdentity.phone)];
    }

    serviceUpdatesKey() {
      const identity = this.#sessionIdentity;
      return identity ? JSON.stringify([identity.name, normalize(identity.phone)]) : undefined;
    }

    rememberServiceUpdate(field) {
      const key = this.serviceUpdatesKey();
      if (key) this.#serviceUpdates.set(key, { ...this.#serviceUpdates.get(key), [field]: this.context[field] });
    }

    applyVerifiedIdentity() {
      const { name, phone } = this.#sessionIdentity;
      const no = this.scenario.no;
      const digits = phone.replace(/\D/g, '');
      this.context.phoneVerified = true;
      this.context.maskedPhone = maskNumber(phone);
      const values = { 이름: name, '휴대폰 번호': phone };
      this.captureRouteMatches('', values, new Set(Object.keys(values)));
      if ([8, 9, 12].includes(no)) this.context.visitApplicant = Array.from(name)[0] + '○○';
      if (visitListScreens[no]) {
        this.context.sameDayVisit = digits === '01000000001';
        this.context.subscriptionVisit = digits === '01000000007';
        this.context.visitAddressNeedsDate = digits === '01000000011';
        this.context.visitProfile = digits === '01000000008' ? 'single'
          : digits === '01000000009' || no === 14 && this.context.visitAddressNeedsDate ? 'multiple' : undefined;
        const updates = this.#serviceUpdates.get(this.serviceUpdatesKey());
        this.context.visitEdits = updates?.visitEdits;
        this.context.cancelledVisits = updates?.cancelledVisits;
      }
      if ([16, 17].includes(no)) {
        this.context.deliveryProfile = digits === '01000000001' ? 'multiple' : undefined;
        this.context.deliveryType = { '01000000003': 'subscription', '01000000004': 'dispatched',
          '01000000006': 'created', '01000000007': 'package', '01000000009': 'unavailable',
          '01000000011': 'reschedule' }[digits];
        this.context.deliveryOrderEdits = this.#serviceUpdates.get(this.serviceUpdatesKey())?.deliveryOrderEdits;
      }
    }

    showCustomerProfile(message, id) {
      if (!this.context.phoneVerified || !this.isKnownSessionOwner()) return;
      const collect = (titles, profile) => titles.map((title) => ({ title, detail: profile[title] }));
      const titles = customerProfileSections[id] ?? Object.keys(customerEditScreens[id]?.fields ?? {});
      const change = this.context.customerChange;
      if (titles.length) {
        message.items = collect(titles, this.#customerProfile);
        message.recordGroups = [{ title: id === 's1' ? '등록된 고객정보' : '현재 등록 정보', items: message.items, compact: true }];
      } else if (change?.result === id) {
        message.items = change.after;
        message.recordGroups = [
          { title: '변경 전', items: change.before, compact: true },
          { title: '변경 후', items: change.after, compact: true }
        ];
      } else if (id === 's8' && this.context.customerInvoicePeriod) {
        message.items = [
          { title: '확인할 발행 월', detail: this.context.customerInvoicePeriod },
          ...collect(['세금계산서 수신 이메일'], this.#customerProfile),
          { title: '발송 구분', detail: '기존 발행분 재발송 · 담당 확인 필요' }
        ];
      }
    }

    saveCustomerChange(source, target) {
      const draft = this.context.customerDraft;
      const editSource = source === 'passRetry' ? 's2' : source;
      if (!draft || draft.source !== editSource || customerEditScreens[editSource]?.result !== target
        || !this.context.phoneVerified || !this.isKnownSessionOwner()) return;
      const entries = Object.entries(draft.profile);
      this.context.customerChange = {
        result: target,
        before: entries.map(([title]) => ({ title, detail: this.#customerProfile[title] })),
        after: entries.map(([title, detail]) => ({ title, detail }))
      };
      this.#customerProfile = { ...this.#customerProfile, ...draft.profile };
      this.context.customerDraft = undefined;
    }

    completePass({ method, target, source, failure }) {
      const no = this.scenario.no;
      if (method === 'PASS 본인인증' && this.isReusablePass(source)) {
        this.#sessionIdentity ??= { ...demoIdentity };
        const billingLookup = target === billingLookupTarget(no);
        const demoContractCount = billingLookup ? this.demoBillingContractCount(no) : undefined;
        if (billingLookup && unavailableBillingScreens[no] && normalize(this.#sessionIdentity.phone) === '01000000000') {
          this.execute(unavailableBillingScreens[no]);
          return;
        }
        // The demo contract holder and a service address's eligibility are separate checks.
        const changeDemo = billingLookup && no === 3 && this.demoPaymentEditCase();
        if (!this.isKnownSessionOwner() && !demoContractCount && !changeDemo && ![8, 9, 12].includes(no)) {
          if (billingLookup) this.context.billingIdentityMismatch = true;
          const rejected = failure ?? authFailures[no]?.[source];
          if (rejected && rejected !== source) {
            this.execute(rejected);
          } else {
            this.synthetic('이 상담에서 확인한 고객 정보로 조회할 수 있는 계약이 없어요. 계약 정보를 확인하려면 상담사에게 문의해 주세요.', {
              id: '$identityNoMatch', kind: 'exception',
              actions: [['상담사 연결', '$handoff'], ['다른 문의', '$menu']]
            });
          }
          return;
        }
        this.applyVerifiedIdentity();
        if (no === 1 && billingLookup && monthlyPaymentIntent.test(this.context.request)) {
          target = 'monthlyPaymentList';
        }
        if (no === 7 && billingLookup && penaltyIntent.test(this.context.request)) target = 'S04';
        if (demoContractCount >= 5) {
          this.execute(target);
          return;
        }
        if (billingLookup) this.context.billingVerified = true;
      }
      if (no === 3 && target === 'S08' && ['S04', 'S05'].includes(source)) {
        this.finishPaymentEdit(source);
        return;
      }
      if ([4, 5].includes(no) && ['S07', 'installmentResult'].includes(target) && this.context.payment?.transactionDeclined) {
        this.execute('paymentTransactionFailed');
        return;
      }
      if ([4, 5].includes(no) && ['S07', 'installmentResult'].includes(target) && this.context.payment) {
        const key = this.billPaymentKey();
        const terms = billPaymentScopes[no][this.context.paymentOptions] ?? [];
        if (key && terms.length) {
          const settled = this.#settledBillPayments.get(key) ?? {};
          if (terms.some((term) => settled[term]) && this.continueAfterBillPayment(this.context.paymentOptions)) return;
          const total = this.context.paymentAmount;
          const past = terms.length > 1 ? auditFlows[4].screens.chargePast.paymentAmount : total;
          const { account, bank, masked, title, registered } = this.context.payment;
          const method = account ? (registered ? '등록계좌 이체' : '실시간 계좌이체') : (registered ? '등록 카드 결제' : '카드 결제');
          const receipt = { total, amounts: {}, method: `${method} · ${account ? bank : title} · ${masked}` };
          if (terms.includes('past')) receipt.amounts.past = past;
          if (terms.includes('current')) receipt.amounts.current = total - (receipt.amounts.past ?? 0);
          for (const term of terms) settled[term] = receipt;
          this.#settledBillPayments.set(key, settled);
        }
      }
      if (no === 28) this.saveCustomerChange(source, target);
      if (no === 4 && target === 'chargeContract' && this.context.carePaymentReturn) {
        this.context.product = carePaymentProduct;
        this.execute('paymentScope');
      } else if (no === 4 && target === 'chargeContract' && this.context.documentPaymentProduct) {
        this.context.product = this.context.documentPaymentProduct;
        this.execute(this.context.product === '직수 정수기' ? 'chargeDetails' : 'paymentScope');
      } else {
        if (no === 45 && target === 'prepaidPaid' && this.context.prepaidPayment) {
          const today = estimateDateRange().today;
          this.context.prepaidPaymentDate = today.slice(0, 4) + '년 ' + dateLabel(today);
        }
        this.execute(target);
      }
    }

    openAuth(method, target, source = this.screen.id) {
      this.context.auth = { method, target, source, failure: this.screen.auth?.failure };
      const signing = method === 'PASS 전자서명';
      const transfer = [4, 5].includes(this.scenario.no) ? '계좌이체' : '자동이체';
      const payment = [4, 5].includes(this.scenario.no) && ['S07', 'installmentResult'].includes(target);
      this.synthetic(signing
        ? `PASS에서 ${transfer} 내용을 확인하고 전자서명을 진행해 주세요.`
        : 'PASS 본인인증 화면에서 명의자 정보를 확인해 주세요.', {
        id: '$auth', condition: method,
        items: payment ? [{ title: '납부 금액', detail: this.fill('[납부 금액]') }] : [],
        actions: [[signing ? '전자서명 확인' : '본인인증 확인', '$authSuccess'], ['취소', '$authCancel']]
      });
    }

    failPass(auth) {
      this.context.passFailures = (this.context.passFailures ?? 0) + 1;
      if (this.context.passFailures > passRetryLimit) {
        this.context.auth = undefined;
        this.synthetic('인증 시도 횟수를 초과했어요. 추가 문의가 있으세요?', {
          id: 'commonPassRetryLimit', kind: 'exception', actions: [['추가 문의', '$menu'], ['상담 종료', '$finish']]
        });
        return;
      }
      const actions = [['다시 인증하기', '$retryPass']];
      const { no } = this.scenario;
      const changeEntry = no === 3 && ['S04', 'S05'].includes(auth.source) || no === 28 && ['s2', 'passRetry'].includes(auth.source);
      const prepaidEntry = no === 45 ? { prepaidCardConfirm: 'prepaidNewCard', prepaidTransferSign: 'prepaidNewAccount' }[auth.source] : undefined;
      const billingPaymentEntry = [4, 5].includes(no) && ['S07', 'installmentResult'].includes(auth.target)
        && !this.context.payment?.registered;
      const entry = changeEntry || billingPaymentEntry ? auth.source : prepaidEntry;
      if (entry) actions.push(['정보 다시 입력', entry]);
      this.synthetic(`${auth.method}을 완료하지 못했어요. 다시 시도해 주세요.`, { id: 'commonPassRetry', kind: 'exception', actions });
    }

    execute(target, label = '', values = {}) {
      if (!target) return;
      if (target.startsWith('@')) {
        const no = Number(target.slice(1));
        if (this.scenarios.some((scenario) => scenario.no === no)) this.openScenario(no, label, false);
        else if (this.scenario && this.publicScenarios.length < this.scenarios.length) this.command('$handoff', label, values);
        return;
      }
      if (target.startsWith('$')) {
        this.command(target, label, values);
        return;
      }
      this.show(this.screenSource(target));
    }

    issueOtp() {
      this.context.otpCode = nextOtp(this.context.otpCode);
      this.context.otpExpiresAt = Date.now() + otpValidityMs;
      this.context.phoneVerified = false;
      this.#pendingIdentity.code = this.context.otpCode;
    }

    command(target, label, values) {
      if (target === '$menu') {
        this.clearWorkflow();
        this.sayBot('다른 문의를 입력하거나 상담 메뉴에서 선택해 주세요.');
        return;
      }
      const no = this.scenario.no;
      const screen = this.screen.id;
      switch (target) {
        case '$finish':
          this.#pendingIdentity = null;
          this.context = {};
          this.synthetic('상담을 마쳤어요. 도움이 필요하시면 다시 찾아와 주세요.', { kind: 'closed', demo: false });
          break;
        case '$handoff': {
          const laterPhase = no >= 18;
          const hasSummary = handoffSummaryScreens[no]?.includes(screen);
          const { phoneVerified, serviceVisit, deliveryOrderKey } = this.context;
          const visitHandoff = phoneVerified && serviceVisit && ((no === 14 && ['S06', 'S07', 'S08'].includes(screen))
            || (no === 15 && screen === 'S07'));
          const deliveryHandoff = phoneVerified && deliveryOrderKey && no === 17 && screen === 'noDeliveryDates';
          const keepDetails = laterPhase || hasSummary || visitHandoff || deliveryHandoff || this.context.handoffDetails?.length;
          const items = keepDetails && screen === '$handoff'
            ? this.screen.items.filter(({ title }) => !['운영시간 안내', '상담사 운영시간'].includes(title))
            : [{ title: '상담 분류', detail: this.scenario.displayTitle || this.scenario.title }];
          if (visitHandoff) {
            items.push(...this.visitItems(serviceVisit)
              .filter(({ title }) => ['접수번호', '접수제품', '방문 예정일'].includes(title)));
          }
          if (deliveryHandoff) {
            items.push(...this.deliveryItems()
              .filter(({ title }) => ['주문번호', '제품명', '배송일자'].includes(title)));
          }
          if (no === 21 && screen === 's3') {
            items.push(...(this.context.terminationDocumentContracts ?? []).map(({ label: detail }) => ({ title: '대상 계약', detail })),
              { title: '상담 사유', detail: '제품 회수 완료 · 해약 확정 여부 다음 날 재확인' });
          }
          if (no === 23 && screen !== '$handoff' && this.context.cardSlipHandoff) items.push(...this.context.cardSlipHandoff);
          if (no === 25 && screen !== '$handoff' && this.context.giroEvidence) items.push({ title: '증빙 발행 요청', detail: this.context.giroEvidence });
          if (hasSummary) {
            const review = this.messages.findLast(({ role }) => role === 'bot');
            items.push(...(review?.items ?? []));
          }
          if (keepDetails) this.context.handoffDetails = items.filter(({ title }) => title !== '상담 분류');
          if (counselorIsAvailable()) {
            this.synthetic('상담사가 문의 내용을 확인할 수 있도록 채팅 상담 연결을 요청하시겠어요?', {
              id: '$handoff', kind: 'handoff', items,
              actions: [['채팅 상담 연결 요청', '$chatHandoffReview'], ['다른 문의', '$menu']]
            });
          } else {
            this.synthetic('지금은 상담사 운영 시간이 아니에요. 서비스 접수를 진행하거나 전화 상담을 예약할 수 있어요.', {
              id: '$handoff', kind: 'handoff', items: [...items, {
                title: laterPhase ? '운영시간 안내' : '상담사 운영시간', detail: laterPhase ? '평일 09~18시' : '평일 09:00–18:00'
              }],
              actions: [['서비스 접수', '@12'], ['상담사 전화 예약', '$callbackIntake']]
            });
          }
          break;
        }
        case '$chatHandoffReview':
          if (!counselorIsAvailable()) {
            this.execute('$handoff');
            break;
          }
          this.synthetic('채팅 상담 연결 요청을 확인했어요. 실제 상담사 연결은 운영 환경에서 진행돼요.', {
            id: '$chatHandoffReview', kind: 'result',
            items: this.context.handoffDetails ?? [],
            actions: [['다른 문의', '$menu'], ['상담 종료', '$finish']]
          });
          break;
        case '$callbackIntake':
          this.form('전화 상담을 받으실 휴대폰 번호를 입력해 주세요.', ['phone'], '$callbackReview', '전화 예약 요청', {
            items: this.context.handoffDetails ?? []
          });
          break;
        case '$callbackReview':
          this.synthetic('전화 상담 요청 내용을 확인했어요. 실제 예약 등록은 운영 환경에서 진행돼요.', {
            id: '$callbackReview', kind: 'result',
            items: [
              { title: '전화 예약 연락처', detail: maskNumber(values['휴대폰 번호']) },
              ...(this.context.handoffDetails ?? [])
            ],
            actions: [['다른 문의', '$menu'], ['상담 종료', '$finish']]
          });
          break;
        case '$reviewRenameEvidence':
          this.synthetic('선택하신 방법의 서류 제출 절차와 본인 확인을 상담사가 안내해요.', {
            id: 'renameEvidenceReview', kind: 'handoff',
            items: [{ title: '상담 사유', detail: '계약자 개명 증빙 제출' }, { title: '제출 방법', detail: label }],
            actions: [['상담사 연결', '$handoff'], ['제출 방법 다시 선택', 'renameEvidence']]
          });
          break;
        case '$authSuccess': {
          const auth = this.context.auth;
          const paymentEditDenied = no === 3 && ['S04', 'S05'].includes(auth.source) && this.demoPaymentEditCase() === 'authFailure';
          const phoneChangeDenied = no === 28 && auth.target === 's7' && this.context.customerDraft?.passDeclined;
          const prepaidDenied = no === 45 && auth.target === 'prepaidPaid' && this.context.prepaidPayment?.passDeclined;
          const billingDenied = [4, 5].includes(no) && ['S07', 'installmentResult'].includes(auth.target) && this.context.payment?.passDeclined;
          if (paymentEditDenied || phoneChangeDenied || prepaidDenied || billingDenied) {
            this.failPass(auth);
            break;
          }
          this.context.auth = undefined;
          this.context.passFailures = 0;
          if (this.context.billingIdentityMismatch && auth.method === 'PASS 본인인증'
            && auth.target === billingLookupTarget(no) && this.isReusablePass(auth.source)) {
            this.#sessionIdentity = { ...demoIdentity };
            this.context.billingIdentityMismatch = false;
          }
          this.completePass(auth);
          break;
        }
        case '$retryPass': {
          const { method, target: next, source } = this.context.auth;
          this.openAuth(method, next, source);
          break;
        }
        case '$paymentEditEligibility': {
          const { naver, arrears, paid, bundled } = this.context.paymentEdit ?? {};
          if (!this.context.paymentEdit) this.execute('paymentEditLookupFailure');
          else if (naver && arrears < 3) this.execute('naverContract');
          else if (paid) this.execute(bundled ? 'applyNextMonthBundle' : 'applyNextMonth');
          else this.execute(bundled ? 'applyThisMonth' : 'applyThisMonthSingle');
          break;
        }
        case '$resumeCareVisit':
          this.scenario = this.scenarios.find(({ no: number }) => number === 30);
          this.context = this.context.carePaymentReturn;
          this.execute('overduePaid');
          break;
        case '$authFailure': {
          this.failPass(this.context.auth);
          break;
        }
        case '$authCancel': {
          const auth = this.context.auth;
          if (no === 3 && ['S04', 'S05'].includes(auth?.source)) {
            this.context.auth = undefined;
            this.context.payment = undefined;
            this.execute(auth.source);
          } else {
            this.goBack();
            this.goBack();
            this.sayBot('인증을 취소했어요. 다시 시도할 수 있어요.', { status: '인증 안내' });
          }
          break;
        }
        case '$nativeSmsConsent':
          this.context.nativeSmsConsent = true;
          this.context.nativeSmsBusiness = false;
          this.context.smsApplicantType = 'personal';
          this.execute(this.context.nativeSmsReturn);
          break;
        case '$nativeSmsBusinessConsent':
          this.context.nativeSmsConsent = true;
          this.context.nativeSmsBusiness = true;
          this.context.smsApplicantType = 'business';
          this.execute(this.context.nativeSmsReturn);
          break;
        case '$deliveryBusinessConsent':
          this.context.nativeSmsConsent = true;
          this.context.smsApplicantType = 'business';
          this.execute('deliveryBusinessInput');
          break;
        case '$retrySmsApplicant': {
          const entry = this.screen.retryApplicant;
          if (!entry) {
            this.execute('$handoff');
            break;
          }
          this.#sessionIdentity = null;
          this.#pendingIdentity = null;
          Object.assign(this.context, {
            phoneVerified: false, maskedPhone: undefined, smsApplicantType: undefined,
            nativeSmsConsent: false, nativeSmsBusiness: false, nativeSmsReturn: undefined,
            auditAuth: undefined, otpCode: undefined, otpExpiresAt: undefined, otpTries: 0
          });
          this.execute(entry);
          if (this.screen.id === entry && this.screen.explicitActions?.some(([, action]) => action === '$auditSms')) {
            this.execute('$auditSms');
          }
          break;
        }
        case '$auditSms': {
          if (this.#sessionIdentity && this.screen.auth?.success) {
            this.applyVerifiedIdentity();
            this.execute(this.screen.auth.success);
            break;
          }
          const supportsBusiness = this.supportsBusinessSms();
          this.context.auditAuth = this.screen.auth;
          this.synthetic(supportsBusiness ? phoneConsent + ' 개인사업자는 사업자등록번호도 확인해요.' : phoneConsent, {
            id: '$auditSmsConsent',
            actions: [['동의하고 계속', '$auditSmsInput'],
              ...(supportsBusiness ? [['개인사업자로 동의하고 계속', '$auditSmsBusinessInput']] : []),
              ['동의하지 않음', '$auditSmsDecline']]
          });
          break;
        }
        case '$auditSmsDecline':
          this.synthetic('휴대폰 확인을 진행하려면 개인정보 수집 및 이용 동의가 필요해요. 다른 문의도 이어서 하실 수 있어요.', {
            id: '$phoneConsentDeclined',
            kind: 'result', actions: [['다른 문의', '$menu']]
          });
          break;
        case '$auditSmsInput':
          this.context.smsApplicantType = 'personal';
          this.form('확인에 사용할 이름과 휴대폰 번호를 알려 주세요.', ['name', 'phone'], '$auditSendOtp', '인증번호 받기');
          break;
        case '$auditSmsBusinessInput':
          this.context.smsApplicantType = 'business';
          this.form('확인에 사용할 이름, 휴대폰 번호, 사업자등록번호를 알려 주세요.',
            ['name', 'phone', businessRegistration], '$auditSendOtp', '인증번호 받기');
          break;
        case '$auditSendOtp':
          this.#pendingIdentity = {
            name: values.이름,
            phone: values['휴대폰 번호'],
            businessMatches: !businessSmsScenarios.has(no) || this.context.smsApplicantType !== 'business'
              || normalize(values['사업자등록번호']) === normalize(businessRegistration.sample)
          };
          this.context.otpTries = 0;
          this.issueOtp();
          this.synthetic('인증 문자에 있는 6자리 번호를 3분 안에 입력해 주세요.', {
            id: '$auditSmsCode', kind: 'input', fields: ['otp'],
            actions: [['확인', '$auditVerifyOtp'], ['인증번호 재전송', '$resendOtp']]
          });
          break;
        case '$sendOtp':
          this.#pendingIdentity = { name: values.이름, phone: values['휴대폰 번호'] };
          this.context.otpTries = 0;
          this.issueOtp();
          if (this.scenario.screens.some((item) => item.id === 'phoneConfirm')) {
            this.execute('phoneConfirm');
          } else {
            this.synthetic('인증 문자에 있는 6자리 번호를 3분 안에 입력해 주세요.', {
              id: '$phoneConfirm', kind: 'input', condition: '휴대폰 인증번호 확인',
              fields: [{ ...fieldTemplates.phone, readonly: true }, 'otp'],
              actions: [['확인', '$verifyOtp'], ['인증번호 재전송', '$resendOtp']]
            });
          }
          break;
        case '$resendOtp':
          if (this.#pendingIdentity?.code !== this.context.otpCode || !this.#pendingIdentity) {
            this.openScenario(no, '휴대폰 다시 확인', false);
            break;
          }
          this.issueOtp();
          this.fields = this.fields.map((field) => field.label === '인증번호'
            ? { ...field, sample: this.context.otpCode, error: undefined } : field);
          this.sayBot('인증번호를 다시 요청했어요. 새로 받은 번호를 3분 안에 입력해 주세요.', { status: '인증 안내' });
          break;
        case '$auditVerifyOtp':
        case '$verifyOtp':
          const shared = target === '$auditVerifyOtp';
          if (this.#pendingIdentity?.code !== this.context.otpCode || !this.#pendingIdentity) {
            const next = shared ? this.context.auditAuth?.success : this.screen.auth?.success ?? phoneSuccess[no];
            if (this.#sessionIdentity && next) {
              this.applyVerifiedIdentity();
              this.execute(next);
            } else {
              this.openScenario(no, '휴대폰 다시 확인', false);
            }
            break;
          }
          if (this.context.otpExpiresAt && Date.now() >= this.context.otpExpiresAt) {
            this.fields = this.fields.map((field) => field.label === '인증번호'
              ? { ...field, error: '인증번호의 유효 시간이 지났어요. 인증번호를 다시 받아 주세요.' } : field);
            break;
          }
          if (this.context.otpCode && values['인증번호'] === this.context.otpCode) {
            const { name, phone, businessMatches } = this.#pendingIdentity;
            this.#pendingIdentity = null;
            this.context.otpCode = undefined;
            this.context.otpExpiresAt = undefined;
            if (shared && businessMatches === false) {
              this.execute(this.context.auditAuth?.failure ?? '$handoff');
              break;
            }
            this.#sessionIdentity = { name, phone };
            this.applyVerifiedIdentity();
            this.execute(shared ? this.context.auditAuth?.success ?? '$finish' : this.screen.auth?.success ?? phoneSuccess[no]);
          } else {
            this.context.otpTries = (this.context.otpTries ?? 0) + 1;
            const attempts = smsAttemptLimit(no);
            if (this.context.otpTries >= attempts) {
              this.#pendingIdentity = null;
              this.context.otpCode = undefined;
              this.context.otpExpiresAt = undefined;
              if ([16, 17].includes(no)) {
                this.execute(this.screen.auth?.failure ?? phoneFailures[no]);
              } else if (this.scenario.phase === '1차') {
                this.synthetic('인증번호 입력 횟수를 모두 사용해 휴대폰 확인을 완료하지 못했어요.', {
                  id: '$phoneConfirmationFailed', kind: 'exception',
                  actions: [['처음으로', '$menu'], ['상담사 연결', '$handoff']]
                });
              } else if (shared) {
                this.synthetic('인증번호 입력 횟수를 모두 사용해 휴대폰을 확인하지 못했어요. 추가 문의가 있으세요?', {
                  id: '$phoneConfirmationFailed', kind: 'exception',
                  actions: [['추가 문의', '$menu'], ['상담 종료', '$finish']]
                });
              } else {
                this.execute(shared ? this.context.auditAuth?.failure ?? '$handoff' : this.screen.auth?.failure ?? phoneFailures[no]);
              }
            } else {
              const remaining = attempts - this.context.otpTries;
              this.fields = this.fields.map((field) => field.label === '인증번호'
                ? { ...field, error: no >= 18 ? `인증번호를 다시 확인해 주세요. (남은 횟수 ${remaining}회)`
                  : `인증번호가 일치하지 않아요. ${remaining}번 더 입력할 수 있어요.` } : field);
            }
          }
          break;
        case '$issuerPicker':
          if ([4, 5].includes(no) && this.context.paymentAmount >= 50000) {
            this.execute('eligibleInstallments');
            break;
          }
          this.synthetic('결제에 사용할 카드의 카드사를 선택해 주세요.', { id: target });
          break;
        case '$installmentIssuerPicker':
          this.synthetic('결제에 사용할 카드의 카드사를 선택해 주세요.', { id: target });
          break;
        case '$paymentOptions':
          this.execute(this.context.paymentOptions ?? (no === 5 ? 'S04' : 'S02'));
          break;
        case '$savedPicker':
          this.synthetic('선택하신 계약에 등록된 본인 명의의 결제수단을 확인해 주세요.', { id: '$savedPicker' });
          break;
        case '$unavailableSavedCard':
          this.synthetic('다른 분 명의로 등록된 카드로는 납부할 수 없어요. 가상계좌 또는 상담사 연결을 선택해 주세요.', {
            kind: 'choice', actions: [['가상계좌', 'S06'], ['상담사 연결', '$handoff']]
          });
          break;
        case '$confirmPayment': {
          const { title, masked, kind } = this.context.registeredPayment ?? savedCard;
          const account = kind === 'transfer';
        this.context.payment = account ? { account: true, bank: title, masked, registered: true } : { title, masked, registered: true };
          this.synthetic('등록된 본인 명의의 결제수단으로 납부하시겠어요?', {
            id: '$registeredPaymentApproval',
            actions: [[account ? 'PASS 전자서명' : 'PASS 본인인증', 'S07'], ['나가기', '$paymentOptions']],
            items: [
              { title: '납부 방법', detail: `${title} · ${masked}` },
              { title: '납부 금액', detail: this.fill('[납부 금액]') }
            ]
          });
          break;
        }
        case '$date': {
          this.continueFromSchedule(this.saveScheduleDate(label));
          break;
        }
        case '$moreDates':
          this.context.dateScreen = { id: screen, stage: this.screen.bookingStage };
          const shownDates = this.scheduleDates().slice(0, no === 17 ? 5 : 4);
          this.synthetic('추가로 예약할 수 있는 날짜예요.', {
            actions: this.scheduleDates(true).filter((date) => !shownDates.includes(date))
              .map((date) => [`${dateLabel(date)} 선택`, '$pickExtraDate'])
          });
          break;
        case '$pickExtraDate': {
          const { id, stage } = this.context.dateScreen;
          const date = this.saveScheduleDate(label, stage);
          this.execute(id);
          this.continueFromSchedule(date);
          break;
        }
        case '$address':
          this.context.checkedAddress = screen;
          this.sayBot('주소를 확인했어요. 입력하신 주소가 맞으면 계속 진행해 주세요.');
          break;
        case '$otherProduct':
          this.form('다른 제품의 모델명이나 제품명을 입력해 주세요.', ['product'], 'S04', '확인', { advanceOnSubmit: true });
          break;
        case '$cardBenefits':
          this.synthetic('이용 실적을 충족하면 구독료 청구 할인이 적용될 수 있어요. 카드별 혜택과 이용 조건을 확인해 주세요.', {
            kind: 'result', actions: [['계속하기', 'S04']]
          });
          break;
        case '$contractPurpose':
          if (/위약금|해약비/.test(this.context.request)) this.execute('S04');
          else this.synthetic('어떤 계약 정보를 확인할까요?', {
            actions: [['계약기간 조회', 'S03'], ['위약금 조회', 'S04']]
          });
          break;
        case '$transferPurpose':
          this.synthetic('명의변경 방법을 확인하거나 신청을 시작할 수 있어요.', {
            actions: [['신청 방법 문의', 'S02'], ['명의변경 신청', 'S03']]
          });
          break;
        case '$transferPerson':
        case '$transferBusiness':
          this.form('새 계약자의 정보를 입력한 뒤 제출해 주세요.', ['name', 'phone'], target === '$transferPerson' ? 'S08' : 'S07', '명의변경 신청');
          break;
        case '$identifyServiceProduct': {
          const name = values['제품명 또는 모델명'];
          const provider = serviceProviderFor(name);
          if (provider) {
            this.showServiceProvider(provider, 'S01');
            break;
          }
          const family = /비데|bidet/i.test(name) ? 'bidet' : /정수기|wpu/i.test(name) ? 'water' : 'other';
          const model = name.match(/\b(?=[A-Z\d-]{4,}\b)(?=[A-Z\d-]*\d)[A-Z][A-Z\d]*(?:-[A-Z\d]+)*\b/i)?.[0];
          this.context.serviceProduct = { title: name, family, model };
          this.context.symptomPath = [];
          this.context.serviceSymptom = undefined;
          this.showSymptomStep(0);
          break;
        }
        case '$selectSymptom': {
          const step = this.symptomStep();
          const choice = this.symptomOptions(step).find((item) => item.title === label);
          if (!choice) break;
          if (step === 2) {
            this.finishSymptom(label, choice.outcome);
          } else {
            const path = this.context.symptomPath ?? [];
            this.context.symptomPath = [...path.slice(0, step), label];
            this.showSymptomStep(step + 1);
          }
          break;
        }
        case '$symptomBack': {
          const step = this.symptomStep();
          if (step === 0) {
            this.context.serviceProduct = undefined;
            this.context.symptomPath = [];
            this.context.serviceSymptom = undefined;
            this.execute(no === 14 ? 'S02' : 'S01');
          } else {
            this.context.symptomPath = this.context.symptomPath.slice(0, step - 1);
            this.showSymptomStep(step - 1);
          }
          break;
        }
        case '$symptom': {
          const issue = values['접수 증상'];
          if (!issue) {
            this.context.symptomPath = [];
            this.showSymptomStep(0);
            break;
          }
          const query = normalize(issue).replace(/(?:누수|물샘|연기|타는냄새|탄냄새)(?:는|가|은|이)?(?:없|안나)/g, '');
          const needsSafety = /누수|물샘|물이새|물이샌|연기|타는냄새|탄냄새|과열/.test(query);
          const noWater = this.context.serviceProduct?.family === 'water'
            && /(?:물|온수|냉수|출수).{0,10}(?:안나|못나|나오지않|안됩|안돼|안되)/.test(query);
          this.finishSymptom(issue, needsSafety ? 'urgent' : noWater ? 'noWater' : 'general');
          break;
        }
        case '$selfHelp':
          this.synthetic('출수가 되지 않으면 단수 여부와 제품 표시창의 오류 메시지를 확인해 주세요. 증상이 계속되면 AS 방문을 접수할 수 있어요.', {
            kind: 'result', actions: [['문제가 계속돼요', no === 12 ? '$continueServiceRegistration' : 'S06'], ['해결했어요', '$finish']]
          });
          break;
        case '$checkMoveServiceProduct': {
          const paired = screen === 'pairSplitAddress';
          const next = paired ? 'pairSplitCheck' : 'customMoveStatus';
          const provider = serviceProviderFor(values['제품명 또는 모델명']);
          if (provider) this.showServiceProvider(provider, screen);
          else this.execute(next);
          break;
        }
        case '$viewTransferApplication': {
          const record = this.#transferApplications.get(this.context.transferReceipt);
          this.execute(record ? record.cancelled ? 'transferAlreadyCancelled' : 'transferPending' : 'transferStatusUnavailable');
          break;
        }
        case '$viewTransferAir':
          this.execute(this.transferAirScreen());
          break;
        case '$reviewTransferCancellation': {
          const record = this.#transferApplications.get(this.context.transferReceipt);
          this.execute(record ? record.cancelled ? 'transferAlreadyCancelled' : 'transferCancelConfirm' : 'transferNoRequest');
          break;
        }
        case '$openTransferCancellation': {
          const pending = [...this.#transferApplications.values()].filter(({ cancelled }) => !cancelled).length;
          this.execute(pending === 1 ? 'transferCancelList' : pending === 0 ? 'transferCancelEmpty' : 'transferCancelMultiple');
          break;
        }
        case '$cancelTransferApplication': {
          const record = this.#transferApplications.get(this.context.transferReceipt);
          if (!record || !this.isKnownSessionOwner()) {
            this.execute('transferNoRequest');
            break;
          }
          this.#transferApplications.set(record.number, { ...record, cancelled: true });
          this.execute('transferCancelled');
          break;
        }
        case '$retryVisitApplicant':
          this.#sessionIdentity = null;
          this.#pendingIdentity = null;
          this.context = {};
          this.execute(no === 14 ? 'phoneInput' : 'S01');
          break;
        case '$visitResults':
          this.showVisitResults();
          break;
        case '$singleMoveDuplicate':
        case '$pairedMoveDuplicate':
          this.context.duplicateVisit = target === '$pairedMoveDuplicate' || no === 8 ? 'split' : 'bidet';
          this.execute(target === '$pairedMoveDuplicate' ? 'pairDuplicate' : 'customMoveDuplicate');
          break;
        case '$checkDuplicateAs': {
          const product = this.context.serviceProduct;
          const symptom = normalize(this.context.serviceSymptom);
          const dupe = normalize(product?.detail || product?.model) === 'wpu1000'
            && ['정수 출수 안 됨', '물이 나오지 않아요', '정수기에서 물이 나오지 않아요'].some((text) => normalize(text) === symptom);
          if (dupe) this.context.duplicateVisit = 'water';
          this.execute(dupe ? 'S03' : 'S04');
          break;
        }
        case '$visitSingleCustomer':
          this.context.visitProfile = 'single';
          this.showVisitResults();
          break;
        case '$visitDetails':
          this.execute(this.visitDetailScreen());
          break;
        case '$visitChange':
        case '$visitCancel':
          this.execute(this.visitRequestEntry());
          break;
        case '$visitAddressSchedule':
          if (this.context.visitAddressNeedsDate) {
            this.execute(serviceVisits[this.context.serviceVisit]?.service ? 'moveDateForChange' : 'S04');
          } else this.execute('visitAddressConfirm');
          break;
        case '$commitVisitChange': {
          const key = this.context.serviceVisit;
          if (key) {
            const before = this.visitItems(key);
            const changed = { ...this.context.visitEdits?.[key] };
            if (this.context.modifiedAddress) changed.address = this.context.modifiedAddress;
            if (this.context.dateIso) changed.date = this.context.dateIso;
            if (this.context.serviceSymptom && screen === 'editSymptomConfirm') changed.symptom = this.context.serviceSymptom;
            if (values.연락요청번호) changed.phone = maskNumber(values.연락요청번호);
            this.context.visitEdits = { ...this.context.visitEdits, [key]: changed };
            this.rememberServiceUpdate('visitEdits');
            const after = this.visitItems(key);
            this.context.visitEditBefore = before.filter(({ detail }, index) => detail !== after[index].detail);
          }
          this.execute('S10');
          break;
        }
        case '$selectCancellationReason':
          this.context.cancellationReason = label;
          break;
        case '$commitVisitCancellation':
          if (!this.context.cancellationReason || !this.context.serviceVisit) break;
          this.context.cancelledVisits = [...(this.context.cancelledVisits ?? []), this.context.serviceVisit];
          this.rememberServiceUpdate('cancelledVisits');
          this.execute('S05');
          break;
        case '$changeVisitAddress':
          this.execute(this.context.subscriptionVisit || serviceVisits[this.context.serviceVisit]?.subscription ? 'S07' : 'S03');
          break;
        case '$deliveryOrder':
          this.resetDeliveryDraft();
          this.execute(this.deliveryOrderEntry());
          break;
        case '$deliveryEditAddress':
        case '$deliveryEditDate': {
          this.resetDeliveryDraft();
          const address = target === '$deliveryEditAddress';
          const packageOrder = this.deliveryOrderType() === 'package';
          this.execute(address ? (packageOrder ? 'packageAddressChange' : 'S04')
            : (packageOrder ? 'packageDateChange' : 'requestedDeliveryDate'));
          break;
        }
        case '$checkDeliveryAddress':
          this.recordDeliveryEvent('IF_AICC_R040');
          this.context.modifiedAddress = this.context.modifiedAddress.normalize('NFKC').replace(/\s+/g, ' ');
          this.recordDeliveryEvent('IF_AICC_R037');
          this.execute('deliveryAddressCheck');
          break;
        case '$deliveryAddressSchedule':
          if (['reschedule', 'unavailable'].includes(this.deliveryOrderType())) {
            this.sayBot('새 배송지에는 기존 날짜로 배송하기 어려워요.');
            this.execute('requestedDeliveryDate');
          } else {
            this.execute('deliveryAddressConfirm');
          }
          break;
        case '$deliveryDateLookup':
          this.recordDeliveryEvent('IF_AICC_R040');
          this.execute(this.deliveryOrderType() === 'unavailable' ? 'noDeliveryDates' : 'S05');
          break;
        case '$commitDeliveryChange': {
          const key = this.context.deliveryOrderKey;
          const address = this.context.modifiedAddress;
          const date = this.context.dateIso;
          if (!key || (!address && !date)) break;
          const before = this.deliveryItems().filter(({ title }) => title === '배송지' && address || title === '배송일자' && date);
          const previous = this.context.deliveryOrderEdits?.[key];
          this.context.deliveryOrderEdits = { ...this.context.deliveryOrderEdits,
            [key]: { address: address || previous?.address, date: date || previous?.date } };
          this.rememberServiceUpdate('deliveryOrderEdits');
          this.recordDeliveryEvent('IF_AICC_P004');
          this.context.deliveryChange = { key, address, date, before, ...this.context.deliveryDateRequest };
          this.recordDeliveryEvent('IF_AICC_P021');
          this.execute('S07');
          this.recordDeliveryEvent('S07');
          if (this.deliveryOrderType() === 'created') this.recordDeliveryEvent('IF_AICC_P014');
          break;
        }
        case '$commitDeliveryMemo':
          this.recordDeliveryEvent('IF_AICC_P005');
          this.recordDeliveryEvent('IF_AICC_P021');
          this.execute('S08');
          this.recordDeliveryEvent('S08');
          break;
        case '$editSymptom':
          this.context.symptomPath = [];
          this.context.serviceSymptom = undefined;
          this.showSymptomStep(0);
          break;
        case '$editPhone':
          this.execute('S05');
          break;
        case '$continueServiceRegistration':
          this.execute(this.serviceRegistrationEntry());
          break;
        case '$contactIdentity':
          this.form('연락을 받으신 분의 정보를 입력해 주세요.', ['name', 'phone'], 's5', '확인', { advanceOnSubmit: true });
          break;
        case '$alternateContact':
          this.synthetic('별도로 등록할 연락처가 있으신가요?', {
            actions: [['없어요', 's7'], ['다른 연락처가 있어요', '$handoff']]
          });
          break;
        case '$relatedContact':
          this.execute(this.context.contactTopic === '배송·설치 연락' ? '@16' : this.context.contactTopic === '계약·위약금 연락' ? '@7' : '@13');
          break;
        case '$billingPeriod':
          this.form('신청할 문서와 조회 기간을 입력해 주세요.', [
            fromLabel('문서 종류', '예: 청구서, 수납내역서', 'text', '청구서'),
            fromLabel('조회 기간', '예: 2026년 11월', 'text', '2026년 11월')
          ], 's4', '확인', { lookupOnSubmit: true });
          break;
        case '$recurring':
          this.synthetic('청구서와 수납내역서는 정기 발송을 신청할 수 있어요. 받으실 방법을 선택해 주세요.', {
            actions: [['발송 방법 선택', 's4'], ['여기서 마치기', '$finish']]
          });
          break;
        case '$lookupTerminationDocuments': {
          const inquiry = no === 20;
          const field = inquiry ? '조회할 계약' : '계약 또는 제품명';
          const contracts = [...new Set(mergeContractList(values[field]).map((name) => terminationDocumentFixtures.get(giroContractKey(name))))];
          this.context.terminationDocumentContracts = undefined;
          this.context.terminationDocumentRequest = undefined;
          this.context.documentFormat = undefined;
          if (!this.context.phoneVerified || !this.isKnownSessionOwner() || !contracts.length || contracts.includes(undefined)) {
            this.execute(inquiry ? 'terminationContractUnknown' : 'returnContractUnknown');
            break;
          }
          this.context.terminationDocumentContracts = contracts;
          const stages = new Set(contracts.map(({ stage }) => inquiry && stage !== 'inquiry' ? 'calculated' : stage));
          if (stages.size > 1) {
            this.execute(inquiry ? 'terminationMixedStatus' : 'returnMixedStatus');
            break;
          }
          const [stage] = stages;
          const multiple = contracts.length > 1;
          const next = {
            inquiry: inquiry ? 's3' : 'returnBeforeApplication', calculated: multiple ? 'terminationCombinedChannel' : 's4',
            finalized: multiple ? 'returnCombinedChannel' : 's2', returned: 's3', awaitingReturn: 's4'
          }[stage];
          this.execute(next);
          break;
        }
        case '$terminationInquiryOutput':
          this.execute(this.context.terminationDocumentContracts?.length > 1 ? 'terminationInquiryCombinedChannel' : 'terminationInquiryChannel');
          break;
        case '$lookupServiceDocument': {
          const record = serviceDocumentFixtures[this.context.serviceKind];
          const product = giroContractKey(this.context.serviceDocumentContract ?? this.context.serviceDocumentProduct);
          if (!record || product !== giroContractKey(record.product) || record.date < values.시작일 || record.date > values.종료일) {
            this.context.serviceDocumentRecord = undefined;
            this.execute('serviceNoPeriodRecord');
            break;
          }
          this.context.serviceDocumentRecord = record;
          this.context.documentPeriod = `${values.시작일} ~ ${values.종료일}`;
          this.execute('s4');
          break;
        }
        case '$lookupCardReceipt':
          this.execute(this.isKnownSessionOwner() && sampleTransaction.issuedOn >= values.시작일 && sampleTransaction.issuedOn <= values.종료일
            ? '$receiptPicker' : 's5');
          break;
        case '$lookupFilterContract': {
          const storedUseAddress = this.#filterAddresses.get(this.context.filterContractKey)?.use;
          const authorized = this.context.phoneVerified && (this.isKnownSessionOwner()
            || auditFlows[29].productUserContracts.includes(this.context.filterContractKey));
          if (!authorized) {
            this.execute('filterContractNotFound');
          } else if (!storedUseAddress) {
            this.execute('filterLookupStatus');
          } else {
            const entered = normalize(values.주소);
            const locality = neighborhood(storedUseAddress);
            const matches = entered === normalize(storedUseAddress)
              || /[읍면동리]$/.test(locality) && entered === normalize(locality);
            this.execute(matches ? 'filterIssue' : 'filterContractNotFound');
          }
          this.context.filterVerified = this.screen.id === 'filterIssue';
          break;
        }
        case '$receiptPicker':
          if (no === 23 && this.context.phoneVerified) {
            this.synthetic('발급할 서류의 카드 결제 내역을 선택해 주세요.', { id: '$receiptPicker' });
          } else {
            this.execute('s6');
          }
          break;
        case '$selectCashReceipt':
          this.context.approvedCashReceipt = this.screen.items;
          this.context.receiptRecipient = undefined;
          this.execute('approvedReceiptDelivery');
          break;
        case '$slipDestination': {
          const field = label === '이메일' ? 'email' : label === '팩스' ? 'fax' : 'phone';
          this.context.channel = label;
          this.form('상담사에게 전달할 ' + fieldTemplates[field].label + '를 입력해 주세요.', [field],
            '$slipHandoff', '수신처 확인', { advanceOnSubmit: true, items: this.documentDeliveryItems(no, this.screen) });
          break;
        }
        case '$slipHandoff':
          this.context.cardSlipHandoff = [
            ...(this.context.cardReceiptTransaction ?? []),
            { title: '요청 문서', detail: '카드매출전표 · 이지페이 확인' },
            { title: '조회 기간', detail: this.context.cardReceiptPeriod },
            { title: '수신 방법', detail: this.context.channel },
            { title: '수신처', detail: this.context.receiptRecipient }
          ];
          this.execute('$handoff');
          break;
        case '$companyDocumentIssueWindow': {
          const cutoff = auditFlows[37].issueCutoffs[this.context.document];
          const today = Number(estimateDateRange().today.slice(-2));
          if (!cutoff) this.execute('documentBusinessSingleReview');
          else if (today === cutoff) this.execute('documentSameDayReview');
          else if (today < cutoff) this.execute(cutoff === 15 ? 'insuranceAvailability' : 'taxAvailability');
          else {
            this.context.documentPeriod = '당월분';
            this.execute('s7');
          }
          break;
        }
        case '$delivery':
          this.delivery(label);
          break;
        case '$deliverNow':
          this.execute(this.context.deliveryTarget);
          break;
        case '$terminationState':
          this.synthetic('해약 신청 여부에 따라 발송할 문서가 달라요. 현재 상태를 선택해 주세요.', {
            actions: [['해약 신청 전', 's3'], ['해약 신청 후', 's4']]
          });
          break;
        case '$existingAccount':
          this.context.channel = '알림톡';
          this.synthetic('가상계좌 발급 이력을 확인했어요. 등록된 번호로 확인서를 받으시겠어요?', {
            actions: [['등록된 번호로 받기', 's6'], ['발급 이력 없음 체험', 's7']]
          });
          break;
        case '$lookupPaymentGroup': {
          const records = (this.context.mergePaymentCandidates ?? []).map(({ key }) => paymentGroupFixtures.get(key));
          this.context.mergePaymentRecords = records;
          if (!this.isKnownSessionOwner() || !records.length || records.includes(undefined)) this.execute('mergeUnknownContracts');
          else if (records.some(({ giro }) => giro)) this.execute('E7');
          else if (records.some(({ attemptedToday }) => attemptedToday)) this.execute('s3');
          else this.execute('$reviewMergePayment');
          break;
        }
        case '$reviewMergePayment': {
          const records = this.context.mergePaymentRecords;
          if (!records?.length || records.some(({ instrument, paymentDetails }) => !instrument || this.#editedPaymentMethods[paymentDetails])) {
            this.execute('mergePaymentUnknown');
          } else if (screen !== 'mergeExistingScope' && records.some(({ existingGroup }) => existingGroup)) {
            this.execute('mergeExistingBundle');
          } else {
            this.execute(records.every(({ instrument }) => instrument === records[0].instrument) ? 's5' : 's4');
          }
          break;
        }
        case '$retryPaymentGroup':
          this.execute(this.context.mergeSelectionScreen ?? 's2');
          break;
        case '$representative':
          this.form('통합할 계약과 대표 계약을 입력해 주세요.', [
            fromLabel('통합할 계약', '예: 정수기, 공기청정기', 'text', '직수 정수기, 공기청정기'),
            fromLabel('대표 계약', '예: 직수 정수기', 'text', '직수 정수기')
          ], 's5', '확인', { advanceOnSubmit: true });
          break;
        case '$splitAll':
          this.synthetic('대표 계약에 묶인 계약을 모두 나누시겠어요?', {
            actions: [['전체 계약 분리', 's5'], ['나가기', 's2']]
          });
          break;
        case '$splitSome':
          this.form('묶음에서 분리할 계약을 입력해 주세요.', ['contract'], 's6', '분리 요청');
          break;
        case '$userDetails':
          this.form('주소나 사용자 정보를 입력해 주세요.', ['address', 'name'], 's7', '변경 요청');
          break;
        case '$resendUnavailable':
          this.synthetic('이미 발행된 세금계산서 재발송 가능 여부를 담당자가 확인해 드려요.', {
            kind: 'handoff', actions: [['상담사 연결', '$handoff']]
          });
          break;
        case '$carrier':
          this.synthetic('수령 여부는 배송 내역에 표시된 택배사와 운송장 번호로 확인할 수 있어요.', { kind: 'result' });
          break;
        case '$filterAddress':
          this.form('필터를 받으실 주소를 입력해 주세요.', ['address'], 's5', '재발송 요청');
          break;
        case '$contactChanged':
          this.synthetic('안심OK 방문 안내를 받을 연락처를 변경했어요.', {
            kind: 'result', items: [{ title: '변경된 연락처', detail: this.context.maskedPhone }]
          });
          break;
        case '$costResult':
          this.execute(this.context.serviceKind === '필터 교체' ? 's4' : this.context.serviceKind === 'AS 점검' ? 's5' : 's3');
          break;
        case '$serviceCommercialCost':
        case '$serviceValveOnlyCost':
          this.execute(this.context.serviceKind === '필터 교체' ? 's4' : target.slice(1));
          break;
        case '$relatedService':
          this.execute(this.context.serviceKind === '이전설치' ? '@8' : this.context.serviceKind === '필터 교체' ? '@30' : '@12');
          break;
        case '$cancelOrder':
          this.synthetic('선택하신 주문을 취소할까요?', {
            actions: [['주문 취소 확인', this.context.oneTimeOrder ? 's5' : 's4'], ['다시 확인', 's3']]
          });
          break;
        case '$paymentLookup':
          this.execute({
            '사용 기간': 's7', '이중 결제·가상계좌 입금': 's8',
          }[this.context.paymentKind] || 's4');
          break;
        case '$serviceProvider': {
          const product = values['제품명 또는 모델명'] || '';
          this.execute(/필립스|커피|에스프레소/i.test(product) ? 's5' : /삼성/.test(product) ? 's6' : /온수|보일러|경동|가스레인지/.test(product) ? 's2' : 's7');
          break;
        }
        case '$providerTextReview':
          if (!this.#sessionIdentity) {
            this.execute('providerTextUnavailable');
          } else {
            this.applyVerifiedIdentity();
            this.context.receiptRecipient = this.context.maskedPhone;
            this.synthetic('이 대화에서 확인한 휴대폰으로 경동나비엔 고객센터 연락처를 받을까요?', {
              id: '$providerTextConfirm',
              items: [{ title: '받는 번호', detail: this.context.maskedPhone }],
              actions: [['문자 발송 요청', 's4'], ['문자 필요 없음', '$finish']]
            });
          }
          break;
        case '$registerMembershipOptOut':
          if (this.#membershipOptOut || membershipOptOutDeadlinePassed()) {
            this.execute(this.#membershipOptOut ? 'optOutStatus' : 'optOutDeadline');
          } else {
            this.#membershipOptOut = true;
            this.execute('s5');
          }
          break;
        case '$installationResult':
          this.execute(this.context.installationKind === '타공 크기·호스' ? 's3' : 's4');
          break;
        case '$installationDateIntake':
          this.execute(this.context.installationAfterMove && !this.context.installationMoveDate ? 'installationMoveDate' : 's6');
          break;
        case '$completeInstallationRequest':
          if (this.context.installationVisitDraft?.date && this.context.installationVisitDraft?.phone
            && this.context.installationVisitDraft?.address) {
            this.context.installationAppointment = this.context.installationVisitDraft;
            this.execute(this.context.installationValve ? 'valveBooked' : 's7');
          }
          break;
        case '$usePriorReinstallLookup':
          this.execute(this.context.priorReinstallProduct && this.context.phoneVerified ? 'priorReinstallProduct' : 'customMoveProduct');
          break;
        case '$selectPriorReinstallProduct': {
          const product = this.context.priorReinstallProduct;
          if (!product || !this.context.phoneVerified) break;
          this.context.product = product;
          const { title, detail } = registeredServiceProduct;
          const matchesRegisteredProduct = [title, detail, title + detail].some((known) => normalize(known) === normalize(product));
          this.execute(screen === 'S02' && matchesRegisteredProduct ? 'moveStatus' : 'customMoveStatus');
          break;
        }
        case '$checkCustomReinstallEquipment':
          this.execute(/정수기|WPU/i.test(this.context.product ?? '') ? 'valveOption' : 'S05');
          break;
        case '$checkRefundDeposit': {
          const number = values['입금한 가상계좌번호'].replace(/\D/g, '');
          const amount = Number(values['입금 금액'].replace(/[^\d]/g, ''));
          const matching = number === '000000001234' && values['입금자 이름'] === '김매직'
            && values['입금일'] === '2026-11-25' && amount === 29900;
          this.context.refundDeposit = matching ? { account: '••••-••••-' + number.slice(-4),
            date: '2026년 ' + dateLabel(values['입금일']), amount: amount.toLocaleString('ko-KR') + '원' } : undefined;
          this.execute(matching ? 's8' : 'depositNotFound');
          break;
        }
        case '$refundResult':
          this.execute(this.context.refundKind === '설치 주문 취소' ? 's3' : 's4');
          break;
        case '$refundRegistered':
          this.synthetic('환불에 필요한 내용을 확인했어요. 담당자가 검토한 후 처리 결과를 안내해 드려요.', {
            kind: 'handoff', actions: [['상담사 연결', '$handoff']]
          });
          break;
        case '$receiptEnabled':
          this.synthetic('현금영수증 발행 설정을 적용했어요. 일반 신청은 신청월분부터 적용돼요.', {
            kind: 'result', actions: [['전월분 소급발행 확인', 's8'], ['여기서 마치기', '$finish']]
          });
          break;
        case '$receiptRetroactive':
          this.execute(Number(estimateDateRange().today.slice(-2)) <= 10 ? 's8' : 'receiptNextMonth');
          break;
      }
    }

    form(message, fields, target, label = '확인', submitOptions = {}) {
      this.synthetic(message, { kind: 'input', fields, actions: [[label, target]], ...submitOptions });
    }

    registeredDocumentPhone() {
      return this.isKnownSessionOwner() ? this.#customerProfile['계약자 휴대폰 번호'] : this.context.maskedPhone ?? maskNumber(demoPhone);
    }

    delivery(label) {
      const no = this.scenario.no;
      if (no === 48 && this.screen.id === 'receiptTransactionFound') {
        this.context.approvedCashReceipt = this.screen.items;
        this.context.receiptRecipient = undefined;
      }
      const delivery = this.screen.delivery;
      const target = delivery?.target
        ?? { 19: 's7', 20: 's6', 21: 's6', 22: 's6', 23: 's7', 24: 's5', 37: 's8', 41: 's4', 48: 's6' }[no];
      const email = /이메일/.test(label);
      const fax = /팩스|FAX/i.test(label);
      this.context.channel = no === 37 ? label
        : email && fax ? '이메일과 팩스' : email ? '이메일' : fax ? '팩스' : no === 41 ? '문자' : '알림톡';
      if (delivery?.format) this.context.documentFormat = delivery.format;
      if (!email && !fax && no !== 41 && delivery?.useRegisteredNumber !== false) {
        if (no === 19) this.context.receiptRecipient = this.registeredDocumentPhone();
        if (no === 23) this.context.receiptRecipient = this.context.maskedPhone ?? maskNumber(demoPhone);
        this.execute(target);
        return;
      }
      this.context.deliveryTarget = target;
      const faxField = no === 37 ? { ...fieldTemplates.fax, label: 'FAX 번호' } : 'fax';
      const fields = no === 41 || !email && !fax ? ['phone'] : [email && 'email', fax && faxField].filter(Boolean);
      const items = this.documentDeliveryItems(no, this.screen);
      if (items.length) items.push({ title: '발송 방법', detail: this.context.channel });
      const firstField = typeof fields[0] === 'string' ? fieldTemplates[fields[0]] : fields[0];
      const prompt = items.length && fields.length === 1
        ? '문서를 받으실 ' + firstField.label + '를 입력해 주세요.'
        : '문서를 받으실 수신처를 입력해 주세요.';
      this.form(prompt, fields, '$deliverNow', '발송 요청', { items });
    }
  }

  window.SKIXChat = SKIXChat;
})();
