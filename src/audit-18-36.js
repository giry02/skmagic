(() => {
  'use strict';

  const choice = (message, actions) => ({ kind: 'choice', message, actions });
  const field = (label, placeholder, sample, type = 'text') => ({ label, placeholder, sample, type });
  const form = (message, fields, target, label = '확인') => ({ kind: 'input', message, fields, actions: [[label, target]] });
  const customerForm = (message, fields, target, label, back = 's1') => ({
    ...form(message, fields, target, label), actions: [[label, target], ['뒤로', back]]
  });
  const lookup = (message, fields, target, label) => ({ ...form(message, fields, target, label), lookupOnSubmit: true });
  const auth = (message, success, failure) => ({
    ...choice(message, [['휴대폰 확인', '$auditSms']]),
    auth: { success, failure }
  });
  const handoff = (message, actions = [['상담사 연결', '$handoff']]) => ({ kind: 'handoff', message, actions });
  const result = (message, actions = [], items = []) => ({ kind: 'result', message, actions, items, demo: true });
  const exception = (message, actions) => ({ kind: 'exception', message, actions });
  const senderChannels = [['알림톡', '$delivery'], ['이메일', '$delivery'], ['팩스', '$delivery']];
  const billingDocumentChannels = [['알림톡', '$delivery'], ['이메일', '$delivery'], ['FAX', '$delivery']];
  const dateFrom = field('시작일', 'YYYY-MM-DD', '2026-11-01', 'date');
  const dateTo = field('종료일', 'YYYY-MM-DD', '2026-11-25', 'date');
  const periodForm = (message, target, fields = [dateFrom, dateTo]) => ({
    ...lookup(message, fields, target), validate: { dateOrder: [[dateFrom.label, dateTo.label, true]] }
  });
  const contractField = field('계약 또는 제품명', '예: 직수 정수기 계약', '직수 정수기');
  const lookupScope = '개인과 개인사업자 계약은 계약자 본인이 조회할 수 있어요.';
  const lookupContract = (message, target) => lookup(message, [contractField], target, '계약 확인');
  const resolved = (fallback, rules = []) => ({ resolve: { default: fallback, rules } });
  const contractCase = (target, code, fields = [contractField.label]) => ({ target, fields, match: '^SK-' + code + '$' });
  const waterDocumentContract = '(?:직수\\s*정수기(?:\\s*계약)?|정수기|WPU-1000|CT-250601-001)';
  const cardReceiptContract = '^(?:직수\\s*정수기(?:\\s*계약)?|WPU-1000|CT-250601-001)$';
  const airDocumentContract = '(?:공기청정기(?:\\s*계약)?|ACL-1000|CT-250901-001)';
  const inquiryDocumentContracts = `(?:${waterDocumentContract}|${airDocumentContract})`;
  const documentOutput = (message, target, format) => ({
    ...choice(message, senderChannels),
    items: [{ title: '출력 구분', detail: format }],
    delivery: { target, useRegisteredNumber: false, format }
  });
  const phoneCase = (target, suffix) => ({ target, fields: ['휴대폰 번호'], match: '^010-?0000-?' + suffix + '$' });
  const paymentGroupContract = '^(?:직수\\s*정수기(?:\\s*계약)?|정수기|WPU-1000|공기청정기(?:\\s*계약)?|ACL-1000|비데(?:\\s*계약)?|BID-1000|SK-261125-02[5-9])$';
  const groupContractCase = (target, label) => ({ target, fields: [label], match: paymentGroupContract });
  const knownGroupContracts = (target) => ({ target, fields: ['첫 번째 계약', '두 번째 계약'], match: paymentGroupContract, all: true });
  const pickupFollowupActions = [['회수일 변경', 'returnDateCheck'], ['방문 담당자에게 전달', 'returnNote'], ['일정만 확인', '$finish']];
  const deferred = [['다른 문의', '$menu']];
  const userMatch = '^김매직$';
  const ownerPhoneMatch = '^010-?0000-?1234$';
  const addressMatch = '^(?:서울(?:특별시)?\\s*)?영등포구\\s*문래동(?:\\s*.*)?$';
  const matchIdentity = (target, patterns) => ({ target, fields: Object.keys(patterns), all: true, patterns, match: '' });
  const documentOwnerRule = (target) => matchIdentity(target, { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch });
  const documentContractRule = (target, contracts = inquiryDocumentContracts) =>
    ({ target, fields: [contractField.label], match: '^' + contracts + '$' });
  const documentRequestMessage = '문서 발송 요청 내용을 확인했어요. 실제 발송은 운영 환경에서 진행돼요.';
  const serviceDocumentContract = `(?:${inquiryDocumentContracts}|비데|BID-1000)`;
  const giroPostalContract = `(?:${waterDocumentContract}|SK-261125-024)`;
  const giroEmailContract = 'SK-261125-124';
  const knownCustomer = (target) => matchIdentity(target, { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch });
  const registeredProductUser = { 이름: '^박가람$', '휴대폰 번호': '^010-?0000-?1802$' };
  const registeredFamilyPayer = { 이름: '^이하나$', '휴대폰 번호': '^010-?0000-?1804$' };
  const customerBusinessMatch = (target) => matchIdentity(target, {
    이름: userMatch, '휴대폰 번호': ownerPhoneMatch, 사업자등록번호: '^000-?00-?00000$'
  });
  const filterContracts = '^(?:직수\\s*정수기(?:\\s*계약)?|정수기|WPU-1000|CT-250601-001|SK-261125-029|SK-261125-129)$';
  const careRequest = (message) => ({ ...form(message, ['description'], 'careRequested', '요청 내용 확인'), advanceOnSubmit: true });
  const customerFollowup = (message) => result(message, [
    ['재설치 접수', 's6'], ['재설치가 필요하지 않아요', 'customerCareFollowup'], ['다른 항목 변경', 's1']
  ]);
  const giroSplitGroup = { representative: '직수 정수기', members: ['공기청정기'] };
  const paymentSplitMembers = ['공기청정기', '비데'];
  const close = [['추가 문의', '$menu'], ['상담 종료', '$finish']];
  const installedContactTopics = (term, service, customer) => choice('제품 설치 후 어떤 내용을 확인하실까요?', [
    ['계약기간·위약금 문의', term], ['AS상담접수', service], ['고객정보·결제정보 확인 / 변경', customer]
  ]);
  const billingDocumentOptions = [
    ['청구/청구상세', 'billDocuments'], ['완납', 'fullPaymentDocument'], ['구독계획표', 'planDocument'],
    ['수납', 'receiptDocument'], ['미납', 'arrearsDocument'], ['부채증명서', 'debtDocument'],
    ['고객계약정보확인서', 'confirmationDocument'], ['계약서', 'subscriptionDocument'], ['가상계좌확인서', 'virtualDocument']
  ];
  const subscriptionDelivery = {
    items: [{ title: '등록 휴대폰 번호', detail: '[등록 휴대폰 번호]' }],
    actions: [['등록된 번호로 알림톡 받기', '$delivery'], ['이메일로 받기', '$delivery']],
    delivery: { target: 's7', useRegisteredNumber: true }
  };
  const virtualBank = { ...field('은행', '은행 선택', '신한은행'),
    options: ['KB국민은행', '신한은행', '우리은행', '하나은행', 'NH농협은행', 'IBK기업은행'] };

  Object.assign(window.SKIX_FLOW_OVERLAYS ??= {}, {
    18: {
      entry: 's2',
      screens: {
        s2: choice('제품 설치 상태나 문의 유형을 선택해 주세요.', [
          ['제품 설치 전', '@16'], ['제품 설치 후', 'installedRelationship'], ['오컨택·오전달', 's3']
        ]),
        installedRelationship: choice('문의하시는 분은 계약자와 어떤 관계이신가요?', [
          ['계약자 본인', 'installedOwnerTopics'], ['제품 사용자', 'installedUserTopics'],
          ['납부자 본인', 'installedPayerTopics'], ['그 외의 관계', 'installedOtherTopics']
        ]),
        installedOwnerTopics: installedContactTopics('contactTermsAuth', 'contactServiceAuth', 'contactCustomerAuth'),
        installedUserTopics: installedContactTopics('contactRelationshipDenied', 'contactUserServiceAuth', 'contactRelationshipDenied'),
        installedPayerTopics: installedContactTopics('contactRelationshipDenied', 'contactRelationshipDenied', 'payerContact'),
        installedOtherTopics: installedContactTopics('contactRelationshipDenied', 'contactRelationshipDenied', 'contactRelationshipDenied'),
        contactTermsAuth: auth('계약기간과 위약금은 계약자 본인 확인 후 안내해 드려요.', 'contactTermsVerified', 'contactRelationshipDenied'),
        contactTermsVerified: resolved('contactRelationshipDenied', [documentOwnerRule('@7')]),
        contactServiceAuth: auth('AS를 신청하실 계약자 또는 제품 사용자 정보를 확인해 주세요.', 'contactServiceVerified', 'contactRelationshipDenied'),
        contactServiceVerified: resolved('contactRelationshipDenied', [documentOwnerRule('@12')]),
        contactUserServiceAuth: auth('등록된 제품 사용자 정보를 확인해 주세요.', 'contactUserServiceVerified', 'contactRelationshipDenied'),
        contactUserServiceVerified: resolved('contactRelationshipDenied', [
          matchIdentity('@12', registeredProductUser), documentOwnerRule('@12')
        ]),
        contactCustomerAuth: auth('변경할 계약의 권한과 고객 정보를 확인해 주세요.', 'contactCustomerVerified', 'contactRelationshipDenied'),
        contactCustomerVerified: resolved('contactRelationshipDenied', [documentOwnerRule('@28')]),
        contactRelationshipDenied: exception('문의하신 계약 정보가 일치하지 않거나 확인 권한을 확인할 수 없어 안내해 드리기 어려워요.', close),
        payerContact: choice('납부정보 변경은 계약자의 배우자 또는 성년 직계가족인 등록 납부자가 직접 신청할 수 있어요.', [
          ['배우자·성년 직계가족인 납부자 본인', 'payerContactAuth'], ['그 외의 관계', 'contactRelationshipDenied']
        ]),
        payerContactAuth: auth('계약에 등록된 납부자 권한을 확인해 주세요.', 'payerContactVerified', 'payerContactReview'),
        payerContactVerified: resolved('payerContactReview', [matchIdentity('payerPaymentChange', registeredFamilyPayer)]),
        payerPaymentChange: choice('등록된 가족 납부자로 확인했어요. 납부정보만 변경할 수 있고, 변경 단계에서 결제수단 권한을 확인해요.', [
          ['납부정보 변경 확인', '@3'], ['여기서 마치기', '$finish']
        ]),
        payerContactReview: handoff('문의하신 계약의 등록 납부자와 관계를 확인하기 어려워요. 상담사에게 확인해 주세요.'),
        s3: lookup('잘못 전달된 연락을 확인할게요. 받으신 안내의 인증번호는 적지 말아 주세요.', ['phone', 'description'], 'contactLookup'),
        contactLookup: resolved('s6', [matchIdentity('s4', {
          '휴대폰 번호': '^0100000(?:1234|0002)$', '요청 내용': '(?:배송|설치|방문|점검|접수|일정|납부|지로|구독|계약|해약|필터|알림|문자)'
        })]),
        s4: { actions: [['관계가 있어요', 'contactRelationDone'], ['관계가 없어요', 'alternateNumber']] },
        contactRelationDone: result('관련 고객이 받으실 안내였어요. 계약의 상세 내용은 계약자 본인 확인 후 안내할 수 있어요.', close),
        alternateNumber: resolved('contactNumberReview', [phoneCase('replaceNumber', '0002')]),
        contactNumberReview: choice('대체할 연락처를 확인하지 못했어요. 잘못 전달된 안내의 수신 번호를 사용하지 않도록 요청할까요?', [
          ['수신 번호 미사용 요청', 's7'], ...close
        ]),
        s7: { message: '수신 번호 미사용 요청 내용을 확인했어요. 실제 번호 처리는 운영 환경에서 진행돼요.', items: [], actions: close },
        replaceNumber: handoff('대체 연락처 변경은 관련 고객에게 연락해 확인한 뒤 처리해요. 다음 절차를 담당 상담사가 안내할 수 있어요.')
      }
    },
    19: {
      entry: 'documentIdentity',
      screens: {
        documentIdentity: auth(lookupScope + ' 문서 발송에 앞서 고객 정보를 확인해 주세요.', 'documentOwner', 's5'),
        documentOwner: resolved('s5', [documentOwnerRule('documentContractLookup')]),
        documentContractLookup: lookupContract('문서를 받을 계약번호나 제품명을 입력해 주세요.', 'documentContractStatus'),
        documentContractStatus: resolved('s5', [
          documentContractRule('s1', `(?:${inquiryDocumentContracts}|SK-261125-019|SK-261125-058)`)
        ]),
        s1: choice('어떤 문서 양식이 필요하신가요?', billingDocumentOptions),
        s5: { actions: close },
        unavailableDocument: exception('선택하신 계약에서 요청하신 문서를 확인하기 어려워요.', [
          ['다른 계약 확인', 'documentContractLookup'], ['다른 문서 선택', 's1'], ...close
        ]),
        s2: { message: '한 번 받으시겠어요, 정기적으로 받으시겠어요?', actions: [['일회성', 'billPeriod'], ['정기성', 'billMonthly']] },
        s3: { ...subscriptionDelivery, message: '[발송 문서]는 등록된 계약자 번호로 알림톡을 보내거나 이메일로 받으실 수 있어요.' },
        s4: { actions: billingDocumentChannels, delivery: { target: 's7', useRegisteredNumber: false } },
        s7: { message: documentRequestMessage, demo: true, items: [{ title: '발송 문서', detail: '[발송 문서]' }, { title: '발송 방법', detail: '[발송 방법]' }, { title: '수신처', detail: '[마스킹된 수신처]' }],
          actions: [['요금 납부로 이동', 'documentPaymentDecision'], ...close] },
        documentPaymentDecision: choice('결제정보를 변경한 뒤 납부하시겠어요?', [
          ['결제정보 변경', '@3'], ['현재 결제정보로 납부', '@4'], ...close
        ]),
        billDocuments: resolved('unavailableDocument', [documentContractRule('invoiceFormats')]),
        invoiceFormats: choice('청구서와 상세 청구서 중에서 받을 문서를 선택해 주세요.', [
          ['청구서', 's2'], ['상세 청구서', 's2']
        ]),
        fullPaymentDocument: resolved('unavailableDocument', [documentContractRule('billPeriod')]),
        planDocument: resolved('unavailableDocument', [documentContractRule('billPeriod')]),
        receiptDocument: resolved('unavailableDocument', [documentContractRule('receiptFrequency')]),
        arrearsDocument: resolved('unavailableDocument', [documentContractRule('billProvisionalPeriod')]),
        debtDocument: resolved('unavailableDocument', [documentContractRule('billProvisional')]),
        receiptFrequency: choice('수납내역서를 한 번 받으시겠어요, 정기적으로 받으시겠어요?', [
          ['일회성', 'billAdvancePeriod'], ['정기성', 'billAdvanceMonthly']
        ]),
        billAdvancePeriod: periodForm('수납내역서의 조회 시작일과 종료일을 입력해 주세요.', 'billAdvance'),
        billAdvance: choice('수납내역서에 미리 낸 요금도 포함할까요?', [['포함', 'billTax'], ['제외', 'billTax']]),
        billAdvanceMonthly: choice('정기 발송일을 선택해 주세요.', [3, 10, 20, 25].map((day) => ['매월 ' + day + '일', 'billMonthlyAdvance'])),
        billMonthlyAdvance: choice('정기 수납내역서에 미리 낸 요금도 포함할까요?', [['포함', 'billMonthlyTax'], ['제외', 'billMonthlyTax']]),
        billProvisionalPeriod: periodForm('문서의 조회 시작일과 종료일을 입력해 주세요.', 'billProvisional'),
        billProvisional: choice('해약을 신청했지만 아직 확정되지 않은 계약도 문서에 포함할까요?', [['포함', 'billTax'], ['제외', 'billTax']]),
        billMonthly: choice('정기 발송일을 선택해 주세요.', [3, 10, 20, 25].map((day) => ['매월 ' + day + '일', 'billMonthlyTax'])),
        billMonthlyTax: choice('정기 발송 문서의 부가세 기준을 선택해 주세요.', [['건별', 'billMonthlyChannel'], ['총액', 'billMonthlyChannel']]),
        billMonthlyChannel: {
          ...choice('정기 발송 문서를 어떤 방법으로 받으실까요?', billingDocumentChannels),
          delivery: { target: 'billMonthlySaved', useRegisteredNumber: false }
        },
        billMonthlySaved: result('정기 발송 요청 내용을 확인했어요. 실제 발송은 운영 환경에서 진행돼요.', close, [
          { title: '발송 문서', detail: '[발송 문서]' }, { title: '정기 발송일', detail: '[정기 발송일]' },
          { title: '발송 방법', detail: '[발송 방법]' }, { title: '수신처', detail: '[마스킹된 수신처]' }
        ]),
        billPeriod: periodForm('문서의 조회 시작일과 종료일을 입력해 주세요.', 'billTax'),
        billTax: choice('부가세 기준을 선택해 주세요.', [['건별', 's4'], ['총액', 's4']]),
        subscriptionDocument: resolved('unavailableDocument', [contractCase('reissuedSubscription', '261125-019'), documentContractRule('s3')]),
        reissuedSubscription: {
          ...subscriptionDelivery,
          message: '명의변경이 반영된 계약서를 어떤 방법으로 받으실까요? 실제 계약서는 운영 환경에서 생성돼요.'
        },
        confirmationDocument: resolved('unavailableDocument', [documentContractRule('s4')]),
        virtualDocument: resolved('unavailableDocument', [contractCase('s6', '261125-058'), documentContractRule('s4')]),
        s6: { message: '발급된 가상계좌가 확인되지 않아요. 필요한 경우 결제정보 변경 방법을 안내해 드려요.',
          actions: [['결제정보 변경', '@3'], ['다른 계약 확인', 'documentContractLookup'], ['여기서 마치기', '$finish']] }
      }
    },
    20: {
      screens: {
        s1: { actions: [['휴대폰 확인', '$auditSms']], auth: { success: 'terminationOwner', failure: 's5' } },
        s5: { actions: close },
        terminationOwner: resolved('s5', [matchIdentity('s2', { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch })]),
        s2: { actions: [['계약 선택하기', 'terminationContracts']] },
        s3: { advanceOnSubmit: true, message: '해약 신청 전에는 문의내역서를 받을 수 있어요. 해약 유형과 사유를 고르고 희망 회수일을 입력해 주세요.',
          actions: [['해약 사유와 회수일 확인', '$terminationInquiryOutput'], ['다른 사유 확인', '$handoff']], fields: [
          { ...field('해약 유형', '해약 유형 선택', '구독 해약'), options: ['구독 해약'] },
          { ...field('해약 사유', '해약 사유 선택', '제품 이용 종료'), options: [{ label: '제품 이용 종료', value: '이용 종료' }] },
          field('희망 회수일', 'YYYY-MM-DD', undefined, 'date')
        ] },
        s4: documentOutput('해약 위약금 산정내역서를 어떤 방법으로 받으실까요?', 's6', '개별 출력'),
        s6: { message: documentRequestMessage, demo: true, actions: close, items: [
          { title: '발송 문서', detail: '해약 위약금 산정내역서' }, { title: '출력 구분', detail: '[출력 구분]' }, { title: '수신처', detail: '[마스킹된 수신처]' }
        ] },
        terminationContracts: lookup('조회할 계약 또는 제품을 입력해 주세요. 여러 계약은 쉼표로 나눠 적을 수 있어요.', [
          field('조회할 계약', '예: 직수 정수기, 공기청정기', '직수 정수기')
        ], '$lookupTerminationDocuments'),
        terminationContractUnknown: exception('입력하신 계약 가운데 본인 명의로 확인되지 않는 계약이 있어요. 계약번호나 제품명을 확인해 다시 입력해 주세요.', [
          ['계약 다시 입력', 'terminationContracts'], ...close
        ]),
        terminationMixedStatus: exception('선택하신 계약은 해약 신청 상태가 달라 같은 내역서로 받을 수 없어요. 같은 상태의 계약을 다시 입력하거나 상담으로 확인해 주세요.', [
          ['계약 다시 선택', 'terminationContracts'], ['상담사 연결', '$handoff']
        ]),
        terminationCombinedChannel: documentOutput('선택하신 계약의 해약 위약금 산정내역서를 한 문서로 받을 수 있어요.', 's6', '통합 출력'),
        terminationInquiryChannel: documentOutput('해약 위약금 문의내역서를 어떤 방법으로 받으실까요?', 'terminationInquirySent', '개별 출력'),
        terminationInquiryCombinedChannel: documentOutput('선택하신 계약의 해약 위약금 문의내역서를 한 문서로 받을 수 있어요.', 'terminationInquirySent', '통합 출력'),
        terminationInquirySent: result(documentRequestMessage, close, [
          { title: '발송 문서', detail: '해약 위약금 문의내역서' }, { title: '출력 구분', detail: '[출력 구분]' }, { title: '수신처', detail: '[마스킹된 수신처]' }
        ])
      }
    },
    21: {
      screens: {
        s1: { actions: [['휴대폰 확인', '$auditSms']], auth: { success: 'terminationConfirmationOwner', failure: 's5' } },
        terminationConfirmationOwner: resolved('s5', [matchIdentity('returnContractLookup', { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch })]),
        s2: documentOutput('해약이 확정되어 확인서를 받을 수 있어요. 어떤 방법으로 보내드릴까요?', 's6', '개별 출력'),
        s3: { message: '제품 회수는 완료됐어요. 아직 해약 확정이 반영되지 않았어요. 상담사가 다음 날 확정 여부와 확인서 발급을 확인할 수 있도록 연결해 드릴게요.', actions: [['확정 상태 재확인 상담', '$handoff']] },
        s4: { actions: close },
        s5: { actions: close },
        s6: { message: documentRequestMessage, demo: true, items: [{ title: '발송 문서', detail: '해약확인서' }, { title: '출력 구분', detail: '[출력 구분]' }, { title: '수신처', detail: '[마스킹된 수신처]' }], actions: close },
        returnBeforeApplication: exception('아직 해약을 신청하지 않으셨어요. 제품을 회수하고 해약이 확정된 뒤 해약확인서를 받을 수 있어요.', close),
        returnContractLookup: lookup('해약확인서를 받을 계약번호나 제품명을 입력해 주세요. 여러 계약은 쉼표로 나눠 적어 주세요.', [
          { ...contractField, sample: 'SK-261125-020' }
        ], '$lookupTerminationDocuments', '계약 확인'),
        returnContractUnknown: exception('입력하신 계약 가운데 본인 명의로 확인되지 않는 계약이 있어요. 계약번호나 제품명을 확인해 다시 입력해 주세요.', [
          ['계약 다시 입력', 'returnContractLookup'], ...close
        ]),
        returnMixedStatus: exception('선택하신 계약의 제품 회수와 해약 상태가 달라요. 해약이 확정된 계약만 다시 선택하면 확인서를 받을 수 있어요.', [
          ['계약 다시 선택', 'returnContractLookup'], ['상담사 연결', '$handoff'], ['다른 문의', '$menu']
        ]),
        returnCombinedChannel: documentOutput('선택하신 계약의 해약확인서를 한 문서로 받을 수 있어요.', 's6', '통합 출력')
      }
    },
    22: {
      screens: {
        s1: { actions: [['계약 제품', 'serviceIdentity'], ['일반 서비스', 's2']] },
        s2: lookup('서비스를 신청하실 때 사용한 휴대폰 번호, 성함, 주소를 입력해 주세요.', ['phone', 'name', 'address'], 'serviceRecordLookup'),
        s3: { message: '조회하실 서비스 종류를 선택해 주세요.', actions: [['일반 AS', 'servicePeriod'], ['재설치', 'servicePeriod'], ['분리', 'servicePeriod'], ['필터 서비스', 'servicePeriod']] },
        s4: { delivery: { target: 's6', useRegisteredNumber: false } },
        s5: { actions: close },
        s6: { message: documentRequestMessage, demo: true, items: [{ title: '발송 문서', detail: '서비스처리내역확인서' }, { title: '서비스 종류', detail: '[서비스 종류]' },
          { title: '처리기간', detail: '[조회 기간]' }, { title: '발송 방법', detail: '[발송 방법]' }, { title: '수신처', detail: '[마스킹된 수신처]' }], actions: close },
        serviceIdentity: auth(lookupScope + ' 계약을 확인해 주세요.', 'serviceContractOwner', 's5'),
        serviceContractOwner: resolved('s5', [documentOwnerRule('serviceContractLookup')]),
        serviceContractLookup: lookupContract('서비스를 받은 계약번호나 제품명을 입력해 주세요.', 'serviceContractStatus'),
        serviceContractStatus: resolved('s5', [documentContractRule('s3', serviceDocumentContract)]),
        serviceRecordLookup: resolved('s5', [matchIdentity('serviceProductGroup', { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch, 주소: addressMatch })]),
        serviceProductGroup: choice('서비스를 받으신 제품군을 선택해 주세요.', [
          ['직수 정수기', 's3'], ['비데', 's3'], ['공기청정기', 's3']
        ]),
        servicePeriod: periodForm('서비스를 받은 처리기간을 입력해 주세요.', '$lookupServiceDocument'),
        serviceNoPeriodRecord: exception('해당 제품과 기간에 처리된 서비스 내역을 찾지 못했어요.', [['조회 조건 변경', 'servicePeriod'], ...close])
      }
    },
    23: {
      screens: {
        s1: { actions: [['카드 결제 이력 확인', 'receiptContractLookup']] },
        s2: { demo: true },
        s3: { delivery: { target: 's7', useRegisteredNumber: false } },
        s4: { message: '카드매출전표는 담당 상담사가 이지페이에서 확인해요. 상담 요청에 사용할 수신 방법을 선택해 주세요.' },
        s5: { message: '선택하신 계약과 기간에 카드 결제 내역이 조회되지 않아요. 발행 기간이나 대상 계약을 확인해 주세요.',
          actions: [['조회 조건 변경', 'receiptPeriod'], ['계약 다시 선택', 'receiptContractLookup'], ...close] },
        s6: { actions: [['계약 다시 선택', 'receiptContractLookup'], ['상담 요청', '$handoff'], ...close] },
        s7: { demo: true, message: '카드영수증 발송 요청 내용을 확인했어요. 실제 발송은 운영 환경에서 진행돼요.', items: [],
          actions: [['서류 종류 다시 선택', 's2'], ['다른 계약 확인', 'receiptContractLookup'], ...close] },
        receiptContractLookup: lookupContract('영수증을 받을 계약번호나 제품명을 입력해 주세요.', 'receiptAuth'),
        receiptContractGate: resolved('receiptContractUnavailable', [
          { target: 'receiptPeriod', fields: [contractField.label], match: cardReceiptContract }
        ]),
        receiptContractUnavailable: exception('입력하신 계약의 카드 결제 내역을 확인하기 어려워요. 결제한 계약번호나 제품명을 다시 확인해 주세요.', [
          ['계약 다시 선택', 'receiptContractLookup'], ['상담 요청', '$handoff'], ...close
        ]),
        receiptAuth: auth('카드 결제 이력 조회를 위해 휴대폰으로 본인을 확인해 주세요.', 'receiptOwner', 's6'),
        receiptOwner: resolved('s6', [matchIdentity('receiptContractGate', { 이름: userMatch, '휴대폰 번호': ownerPhoneMatch })]),
        receiptPeriod: periodForm('카드영수증을 찾을 발행 기간의 시작일과 종료일을 입력해 주세요.', '$lookupCardReceipt')
      }
    },
    24: {
      entry: 's1',
      screens: {
        s1: choice('지로 고지서와 가상계좌 중 어떤 문의를 확인하실까요?', [
          ['지로 재발송', 'giroScopeExcluded'], ['가상계좌 재발송', 'giroIdentity'],
          ['지로 발송 확인', 'giroScopeExcluded'], ['지로 발송 누락 확인', 'giroScopeExcluded']
        ]),
        giroScopeExcluded: exception('개인·개인사업자 계약은 이 지로 고지서 업무의 대상이 아니에요.', close),
        giroIdentity: auth('가상계좌는 계약자 본인 확인 후 안내해 드릴 수 있어요.', 'giroOwner', 'virtualAccountUnavailable'),
        giroOwner: resolved('virtualAccountUnavailable', [documentOwnerRule('fixedAccountState')]),
        virtualAccountUnavailable: exception('계약자 또는 입력하신 계약 정보를 확인하지 못해 가상계좌를 안내하기 어려워요.', close),
        s3: { items: [{ title: '발급 수량', detail: '최근 1건' }, { title: '고지서 수령 방법', detail: '우편' },
          { title: '수령 주소', detail: '서울 영등포구 문래동' }], actions: [['고지서 이미지 다시 받기', 'giroRecipient'], ['다른 문의', '$menu']] },
        s4: { delivery: { target: 's5', useRegisteredNumber: false } },
        s5: { demo: true, message: '지로 고지서 이미지의 발송 요청 내용을 확인했어요. 이미지의 전자납부번호 또는 가상계좌로 납부할 수 있어요. 이미지 출력물은 종이 고지서처럼 은행 창구나 무인수납기에서 사용할 수 없어요.' },
        s6: { demo: true, message: '고정형 가상계좌확인서 발송 요청 내용을 확인했어요. 납부할 때는 확인서에 적힌 고정형 가상계좌 번호를 사용해 주세요.' },
        s7: { message: '이 계약에는 발급된 고정형 가상계좌가 없어요. 미납요금 확인 방법을 안내해 드릴게요.',
          actions: [['미납요금 확인', 'fixedAccountArrearsUnavailable'], ['여기서 마치기', '$finish']] },
        fixedAccountArrearsUnavailable: handoff('이 계약의 미납요금을 바로 확인할 수 없어요. 상담사에게 미납요금과 발급 가능 여부를 문의해 주세요.', [
          ['상담사 연결', '$handoff'], ['다른 계약 확인', 'fixedAccountState'], ['다른 문의', '$menu']
        ]),
        giroHistory: lookupContract('지로 발송 내역을 확인할 계약번호나 제품명을 입력해 주세요.', 'giroHistoryStatus'),
        giroHistoryStatus: resolved('s8', [contractCase('giroNotEligible', '261125-025'), contractCase('giroNoHistory', '261125-125'),
          contractCase('giroEmailHistory', '261125-124'), documentContractRule('s3', giroPostalContract)]),
        giroEmailHistory: { ...result('등록된 이메일로 지로 고지서를 받은 내역을 확인했어요.', [['고지서 이미지 다시 받기', 'giroEmailRecipient'], ...deferred]),
          items: [{ title: '발급 수량', detail: '최근 2건' }, { title: '고지서 수령 방법', detail: '이메일' }, { title: '수령 이메일', detail: 'm••@example.com' }] },
        giroNoHistory: exception('이 계약에서 발급된 지로 고지서를 찾지 못했어요.', [['다른 계약 확인', 'giroHistory'], ...deferred]),
        giroEligible: lookupContract('고지서를 받을 계약번호나 제품명을 입력해 주세요.', 'giroEligibleStatus'),
        giroEligibleStatus: resolved('s8', [contractCase('giroNotEligible', '261125-025'), contractCase('giroNoHistory', '261125-125'),
          documentContractRule('giroEmailRecipient', giroEmailContract), documentContractRule('giroRecipient', giroPostalContract)]),
        giroNotEligible: exception('현재 등록된 납부 방법이 지로가 아니에요. 이 계약은 지로 고지서 발급이나 지로 납부로 변경이 어려워요.', [
          ['다른 계약 확인', 'giroEligible'], ['다른 문의', '$menu']
        ]),
        giroRecipient: { ...choice('정기 우편 고지서는 서울 영등포구 문래동으로 보내고 있어요. 이미지만 다시 받으시겠어요?', [
          ['고지서 이미지 다시 받기', 's4'], ['정기 수령지 변경 상담', '$handoff'], ['다른 문의', '$menu']
        ]), items: [{ title: '등록 수령 방식', detail: '우편' }, { title: '등록 수령 주소', detail: '서울 영등포구 문래동' }] },
        giroEmailRecipient: { ...choice('등록된 수령 이메일을 확인했어요. 이미지만 다시 받으시겠어요?', [
          ['고지서 이미지 다시 받기', 's4'], ['정기 수령지 변경 상담', '$handoff'], ...deferred
        ]), items: [{ title: '등록 수령 방식', detail: '이메일' }, { title: '등록 수령 이메일', detail: 'm••@example.com' }] },
        fixedAccountState: lookupContract('가상계좌를 확인할 계약번호나 제품명을 입력해 주세요.', 'fixedAccountStatus'),
        fixedAccountStatus: resolved('virtualAccountUnavailable', [documentContractRule('virtualAccountPaymentOptions', `(?:${inquiryDocumentContracts}|SK-261125-058)`)]),
        virtualAccountPaymentOptions: choice('선택하신 계약에서 어떤 방법으로 진행하실까요?', [
          ['결제정보 변경', '@3'], ['가상계좌 발급', 'virtualAccountIssue'], ...close
        ]),
        virtualAccountIssue: form('납부할 매출 회차와 납부 마감일, 은행을 입력해 주세요.', [
          field('매출 회차', '납부할 매출 회차', '1회차'), field('납부 마감일', 'YYYY-MM-DD', undefined, 'date'), virtualBank
        ], 'virtualAccountIssueReview', '가상계좌 발급 요청'),
        virtualAccountIssueReview: result('가상계좌 발급 요청 내용을 확인했어요. 실제 계좌 발급과 전송은 운영 환경에서 진행돼요.', close),
        fixedAccountChannel: {
          ...choice('기존 고정형 가상계좌확인서를 어떤 방법으로 받으실까요?', senderChannels),
          delivery: { target: 's6', useRegisteredNumber: false }
        }
      }
    },
    25: {
      existingGiroGroup: giroSplitGroup,
      screens: {
        s1: choice('어떤 지로 고지서 업무를 요청하시겠어요?', [
          ['지로 통합발행', 'giroScopeExcluded'], ['지로 분리발행', 'giroScopeExcluded']
        ]),
        giroScopeExcluded: exception('개인·개인사업자 계약은 지로 고지서 통합·분리 발행 대상이 아니에요.', close),
        giroGroupOwner: resolved('giroGroupDenied', [matchIdentity('giroGroupContract', { '이름': userMatch, '휴대폰 번호': '^01000001234$' })]),
        giroGroupContract: lookupContract('지로 고지서 설정을 확인할 계약번호나 제품명을 입력해 주세요.', 'giroGroupEligibility'),
        giroGroupEligibility: resolved('giroGroupUnconfirmed', [contractCase('s3', '261125-025'), groupContractCase('s2', contractField.label)]),
        giroGroupDenied: exception('계약자 본인이나 계약 정보를 확인하지 못했어요. 등록하신 정보로 다시 확인해 주세요.', [
          ['다시 확인하기', 's1'], ['다른 문의', '$menu']
        ]),
        giroGroupUnconfirmed: handoff('입력하신 계약의 지로 고지서 변경 권한은 상담사가 확인해야 해요.', [
          ['계약 다시 확인', 'giroGroupContract'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        s2: { actions: [['한 장으로 받기', 'giroGroup'], ['계약별로 나눠 받기', 'giroSplit']] },
        s5: { actions: [['우편', 's6'], ['이메일', 's6']] },
        s6: { message: '고지서 변경 요청과 수령 방법을 확인했어요. 다음 달 적용 여부는 담당자가 확인해야 해요.',
          items: [{ title: '요청한 고지서 수령 방법', detail: '[고지서 수령 방법]' }],
          actions: [['상담 문의하기', '$handoff'], ['증빙 발행 정보도 확인', 'giroEvidence'], ['다른 문의', '$menu']]
        },
        giroGroup: resolved('giroMergeContracts'),
        giroMergeStatus: resolved('giroGroupUnconfirmed', [knownGroupContracts('giroVerifiedMergeStatus')]),
        giroVerifiedMergeStatus: resolved('s5', [contractCase('giroMergeIneligible', '261125-025', ['첫 번째 계약', '두 번째 계약', '추가할 계약']),
          contractCase('s4', '261125-027', ['첫 번째 계약', '두 번째 계약', '추가할 계약']),
          contractCase('giroExistingBundle', '261125-026', ['첫 번째 계약', '두 번째 계약', '추가할 계약'])]),
        giroMergeIneligible: { ...exception('입력하신 계약 중 지로 납부 계약이 아닌 건이 있어요. 지로로 납부 중인 계약만 선택해 주세요.', [
          ['계약 다시 선택', 'giroMergeContracts'], ['다른 문의', '$menu']
        ]), items: [{ title: '지로 대상이 아닌 계약', detail: 'SK-••••-5025' }] },
        giroExistingBundle: choice('이미 묶여 있는 계약은 기존 묶음을 먼저 풀고 새 대표 계약으로 묶어야 해요. 이 조건으로 상담을 이어가시겠어요?', [
          ['이 조건으로 계속', 's5'], ['계약 다시 선택', 'giroMergeContracts'], ['여기서 마치기', '$finish']
        ]),
        giroEvidence: choice('증빙 발행도 함께 변경하면 대표 계약의 발행 정보를 기준으로 확인해요. 상담에서 어떻게 요청할까요?', [
          ['증빙 발행도 함께 확인', 'giroEvidenceReview'], ['고지서 변경만 확인', 'giroEvidenceReview'], ['뒤로', 's6']
        ]),
        giroEvidenceReview: result('고지서 변경과 함께 확인할 증빙 발행 요청 범위를 확인했어요.', [['상담 문의하기', '$handoff'], ['다시 선택', 'giroEvidence']]),
        giroMergeContracts: {
          ...lookup('한 장으로 받을 계약과 대표 계약을 입력해 주세요. 계약은 두 건부터 선택할 수 있어요.', [
            field('첫 번째 계약', '예: 직수 정수기', '직수 정수기'),
            field('두 번째 계약', '예: 공기청정기', '공기청정기'),
            { ...field('추가할 계약', '세 번째 계약이 있으면 선택해 주세요.', ''), required: false, options: ['직수 정수기', '공기청정기', '비데'] },
            field('대표 계약', '위 계약 중 하나', '직수 정수기')
          ], 'giroMergeStatus'),
          validate: { oneOf: { field: '대표 계약', sources: ['첫 번째 계약', '두 번째 계약', '추가할 계약'] } }
        },
        giroSplit: resolved('giroNoCurrentGroup', [documentContractRule('giroSplitChoice')]),
        giroNoCurrentGroup: exception('이 계약에 연결된 통합 지로 고지서를 찾지 못했어요.', [['계약 다시 확인', 'giroGroupContract'], ...deferred]),
        giroSplitChoice: choice('직수 정수기를 대표로 공기청정기와 함께 발행하는 지로 고지서가 있어요. 어떻게 나누어 받으시겠어요?', [
          ['대표 계약의 묶음 전체 풀기', 'giroSplitAll'], ['일부 계약만 분리', 'giroSplitSome']
        ]),
        giroSplitAll: lookup('묶음을 풀 대표 계약을 입력해 주세요.', [field('대표 계약', '예: 직수 정수기', '직수 정수기')], 'giroSplitAllCheck'),
        giroSplitSome: lookup('나누어 받을 계약을 입력해 주세요.', [field('분리할 계약', '예: 공기청정기', '공기청정기')], 'giroSplitSomeCheck'),
        giroSplitAllCheck: resolved('giroGroupUnconfirmed', [{ target: 's5', fields: ['대표 계약'], match: '^' + waterDocumentContract + '$' }]),
        giroSplitSomeCheck: resolved('giroGroupUnconfirmed', [{ target: 's5', fields: ['분리할 계약'], match: '^' + airDocumentContract + '$' }])
      }
    },
    26: {
      screens: {
        s1: { actions: [['휴대폰 확인', '$auditSms']], auth: { success: 'mergeIdentity', failure: 's6' } },
        s6: { actions: close },
        mergeIdentity: resolved('mergeAuthorityReview', [phoneCase('s6', '0000'), matchIdentity('s2', { '이름': userMatch, '휴대폰 번호': '^01000001234$' })]),
        mergeAuthorityReview: handoff('이 연락처만으로는 통합할 계약의 변경 권한을 확인하기 어려워요. 등록 납부자의 처리 가능 여부는 상담사가 확인해 드려요.'),
        s2: { actions: [['계약 선택하기', 'mergeContracts'], ['3건 이상 통합하기', 'mergeAdditionalContracts']] },
        s3: { actions: [['계속하기', '$reviewMergePayment'], ['여기서 마치기', '$finish']] },
        s4: { message: '선택하신 계약의 납부정보가 달라요. 대표 계약의 납부정보로 맞춰 통합할까요?',
          actions: [['동일한 납부정보로 진행', 's5'], ['기존 납부정보 유지', 'mergeReselect'], ['결제정보 변경', 'mergePaymentEditScope']] },
        mergeReselect: choice('통합할 계약을 다시 선택하시겠어요?', [
          ['계약 다시 선택', 's2'], ...close
        ]),
        mergePaymentEditScope: choice('통합하려는 계약 중에서 결제정보를 확인하거나 변경할 계약을 선택해 주세요.', [['뒤로', 's4']]),
        mergePaymentEditUnavailable: handoff('선택하신 계약의 결제정보를 바로 확인할 수 없어요. 상담사가 결제정보를 확인해 드릴 수 있어요.', [
          ['상담사 연결', '$handoff'], ['다른 계약 선택', 'mergePaymentEditScope'], ['다른 문의', '$menu']
        ]),
        s7: { items: [{ title: '대표 계약', detail: '[대표 계약]' }, { title: '증빙 발행', detail: '[증빙 발행]' }], message: '대표 계약의 납부정보를 기준으로 통합 요청을 확인했어요.', actions: close },
        mergeContracts: {
          ...lookup('합칠 계약 두 건과 그중 대표 계약을 입력해 주세요.', [
          field('첫 번째 계약', '예: 직수 정수기', '직수 정수기'),
          field('두 번째 계약', '예: 공기청정기', '공기청정기'),
          field('대표 계약', '위 두 계약 중 하나', '직수 정수기')
          ], '$lookupPaymentGroup'),
          validate: { oneOf: { field: '대표 계약', sources: ['첫 번째 계약', '두 번째 계약'] } }
        },
        mergeUnknownContracts: exception('입력하신 계약 중 통합 대상이거나 변경 권한이 있는지 확인되지 않은 계약이 있어요.', [
          ['계약 다시 선택', '$retryPaymentGroup'], ...close
        ]),
        mergePaymentUnknown: handoff('선택하신 계약들의 납부정보가 같은지 확인하기 어려워요. 상담사가 통합할 수 있는 결제수단을 확인해 드릴 수 있어요.', [
          ['계약 다시 선택', 's2'], ['상담사 연결', '$handoff'], ...close
        ]),
        mergeExistingBundle: choice('기존 결제 묶음에 속한 계약이 있어요. 새 묶음을 만들면 기존 결제 묶음을 먼저 풀어야 해요.', [
          ['기존 묶음 해제 범위 확인', 'mergeExistingScope'], ['계약 다시 선택', 's2'], ['여기서 마치기', '$finish']
        ]),
        mergeExistingScope: { ...choice('입력하신 계약만 새 묶음에 넣어요. 기존 묶음에 남는 계약의 납부 방식이 불확실하면 상담사에게 확인해 주세요.', [
          ['기존 묶음 해제에 동의', '$reviewMergePayment'], ['기존 묶음 상담', '$handoff'], ['계약 다시 선택', 's2']
        ]), items: [{ title: '새 묶음 대상', detail: '[통합 대상 계약]' }, { title: '대표 계약', detail: '[대표 계약]' }] },
        mergeAdditionalContracts: lookup('함께 납부할 계약번호나 제품명을 쉼표로 구분해서 입력한 뒤 대표 계약을 알려 주세요.', [
          field('통합할 계약', '예: 직수 정수기, 공기청정기, 비데', '직수 정수기, 공기청정기, 비데'),
          field('대표 계약', '입력하신 계약 중 한 건', '직수 정수기')
        ], '$lookupPaymentGroup', '계약 확인')
      }
    },
    27: {
      groupMembers: paymentSplitMembers,
      screens: {
        s1: auth('묶인 결제를 분리하려면 계약자 본인 또는 계약에 등록된 납부자 정보를 확인해 주세요.', 'splitIdentity', 's7'),
        s7: { actions: close },
        splitIdentity: resolved('splitAuthorityReview', [phoneCase('s7', '0000'), knownCustomer('splitLookup')]),
        splitAuthorityReview: handoff('이 연락처만으로는 계약자나 등록 납부자의 분리 권한을 확인하기 어려워요. 상담사가 계약 정보를 확인해 드려요.'),
        splitLookup: lookupContract('분리할 결제 묶음의 대표 계약번호나 제품명을 입력해 주세요.', 'splitStatus'),
        s2: { actions: [['모든 계약을 나누기', 'splitAllConfirm'], ['일부 계약만 나누기', 'splitSelection']] },
        splitStatus: resolved('s7', [contractCase('s3', '261125-026'), contractCase('E7', '261125-028'),
          documentContractRule('splitNotRepresentative', `(?:${airDocumentContract}|비데(?:\\s*계약)?|BID-1000)`),
          documentContractRule('s2', `(?:${waterDocumentContract}|SK-261125-027)`)
        ]),
        splitNotRepresentative: exception('입력하신 계약은 묶음에 포함돼 있지만 대표 계약은 아니에요. 묶음의 대표 계약을 입력하면 나눠 납부할 계약을 선택할 수 있어요.', [
          ['대표 계약 다시 입력', 'splitLookup'], ['상담사 연결', '$handoff'], ['다른 문의', '$menu']
        ]),
        splitAllConfirm: { ...choice('확인한 대표 계약의 묶음을 모두 분리할까요?', [
          ['전체 분리 신청', 's5'], ['다시 선택', 's2']
        ]), items: [{ title: '대표 계약', detail: '[대표 계약]' }] },
        splitSelection: form('묶음에서 분리할 계약을 입력해 주세요.', [
          { ...field('분리할 계약', '묶음에 속한 계약 선택', '공기청정기'), options: paymentSplitMembers }
        ], 's6', '분리 요청'),
        s5: { items: [], message: '대표 계약에 묶여 있는 계약 전체의 분리 요청을 확인했어요.', actions: close },
        s6: { items: [{ title: '분리한 계약', detail: '[분리한 계약]' }], message: '요청하신 계약의 분리 내용을 확인했어요.', actions: close }
      }
    },
    28: {
      entry: 'customerIdentity',
      screens: {
        customerIdentity: {
          ...auth(lookupScope + ' 정보를 변경할 고객을 확인해 주세요.', 'customerLookup', 's3'),
          actions: [['휴대폰 확인', '$auditSms'], ['계약 명의변경', '@10'], ['납부정보 변경', '@3']]
        },
        customerLookup: resolved('s3', [knownCustomer('s1')]),
        s1: { message: '현재 등록된 고객정보를 확인하고 변경할 항목을 선택해 주세요.',
          actions: [['계약자 휴대번호 변경', 's2'], ['계약자 개명', 'renameEvidence'], ['대표자만 변경', 'representativeBusinessRoute'],
          ['계약자 / 사용자 주소변경', 'customerAddressUser'], ['사용자 정보 변경', 'customerUser'],
          ['계약자 전화번호 변경', 'customerLandline'], ['세금계산서 수신 이메일 변경', 's4'], ['상호변경', 'tradeNameBusinessRoute']] },
        s2: customerForm('변경할 계약자 휴대폰 번호를 입력해 주세요. 새 번호의 명의와 통신사는 PASS 인증 단계에서 확인해요.', ['phone'], 's7', 'PASS 본인인증'),
        s3: { actions: [['다시 확인하기', '$retrySmsApplicant'], ['상담사 연결', '$handoff'], ...close], retryApplicant: 'customerIdentity' },
        s4: customerForm('새 세금계산서 수신 이메일 주소를 입력해 주세요.', ['email'], 'emailSaved', '수신 이메일 변경'),
        s7: { message: '계약자 연락처 변경 내용을 확인했어요.', items: [], addActions: [['다른 항목 변경', 's1']] },
        s8: { kind: 'result', message: '기존 발행분은 등록 이메일을 바꾼 뒤에도 별도로 확인해야 해요. 대상 월과 새 수신처를 확인한 뒤 상담을 요청해 주세요.',
          actions: [['세금계산서 기존 발행 건 상담', '$handoff'], ['여기서 마치기', '$finish']] },
        customerAddressUser: choice('어떤 정보를 변경하실까요?', [
          ['계약자 주소', 'customerContractAddress'], ['제품 사용 주소', 'customerAddress'], ['뒤로', 's1']
        ]),
        customerContractAddress: customerForm('변경할 계약자 주소를 입력해 주세요.', ['address'], 'contractAddressSaved', '주소 변경', 'customerAddressUser'),
        contractAddressSaved: customerFollowup('계약자 주소 변경 내용을 확인했어요. 제품 재설치도 필요한가요?'),
        customerAddress: customerForm('바꿀 제품 사용 주소를 입력해 주세요.', ['address'], 'addressSaved', '주소 변경', 'customerAddressUser'),
        addressSaved: customerFollowup('제품 사용 주소 변경 내용을 확인했어요. 제품 재설치도 필요한가요?'),
        customerUser: choice('제품 사용자의 어떤 정보를 변경하실까요?', [
          ['이름만 변경', 'customerUserName'], ['연락처만 변경', 'customerUserPhone'], ['이름과 연락처 변경', 'customerUserBoth'], ['뒤로', 's1']
        ]),
        customerCareFollowup: choice('안심OK 케어 방문 확인도 필요하신가요?', [
          ['안심OK 방문 일정 확인', '@30'], ['여기서 마치기', '$finish'], ['다른 항목 변경', 's1']
        ]),
        customerUserName: customerForm('바꿀 사용자 이름을 입력해 주세요.', ['name'], 'userNameSaved', '사용자 이름 변경', 'customerUser'),
        customerUserPhone: customerForm('바꿀 사용자 휴대폰 번호를 입력해 주세요.', ['phone'], 'userPhoneSaved', '사용자 연락처 변경', 'customerUser'),
        customerUserBoth: customerForm('바꿀 사용자 이름과 휴대폰 번호를 입력해 주세요.', ['name', 'phone'], 'userSaved', '사용자 정보 변경', 'customerUser'),
        userNameSaved: customerFollowup('제품 사용자 이름 변경을 확인했어요. 제품을 옮겨야 한다면 재설치도 신청할 수 있어요.'),
        userPhoneSaved: customerFollowup('제품 사용자 연락처 변경을 확인했어요. 제품을 옮겨야 한다면 재설치도 신청할 수 있어요.'),
        userSaved: customerFollowup('제품 사용자 이름과 연락처 변경을 확인했어요. 제품을 옮겨야 한다면 재설치도 신청할 수 있어요.'),
        customerLandline: customerForm('바꿀 계약자 전화번호를 입력해 주세요.', [
          field('유선 전화번호', '예: 02-0000-1234', '02-0000-1234', 'tel')
        ], 'landlineSaved', '전화번호 변경'),
        landlineSaved: result('계약자 일반 전화번호 변경 내용을 확인했어요.', [['다른 항목 변경', 's1'], ['여기서 마치기', '$finish']]),
        renameEvidence: choice('계약자 개명은 신분증 사본 또는 최근 3개월 내 발급된 개명 전후가 기재된 주민등록초본과 본인 확인이 필요해요. 증빙을 제출할 방법을 선택해 주세요.', [
          ['이메일', '$reviewRenameEvidence'], ['카카오톡', '$reviewRenameEvidence'], ['팩스', '$reviewRenameEvidence'], ['뒤로', 's1']
        ]),
        representativeBusinessRoute: resolved('representativeBusinessCheck', [customerBusinessMatch('representativeEvidence')]),
        representativeBusinessCheck: lookup('대표자 변경이 가능한 개인사업자 계약인지 확인할게요. 사업자등록번호를 입력해 주세요.', [
          field('사업자등록번호', '숫자 10자리', undefined, 'password')
        ], 'representativeBusinessEligibility', '사업자 확인'),
        representativeBusinessEligibility: resolved('customerBusinessIneligible', [customerBusinessMatch('representativeEvidence')]),
        tradeNameBusinessRoute: resolved('tradeNameBusinessCheck', [customerBusinessMatch('customerBusinessName')]),
        tradeNameBusinessCheck: lookup('상호 변경이 가능한 개인사업자 계약인지 확인할게요. 사업자등록번호를 입력해 주세요.', [
          field('사업자등록번호', '숫자 10자리', undefined, 'password')
        ], 'tradeNameBusinessEligibility', '사업자 확인'),
        tradeNameBusinessEligibility: resolved('customerBusinessIneligible', [customerBusinessMatch('customerBusinessName')]),
        customerBusinessIneligible: exception('확인한 정보와 일치하는 개인사업자 계약을 찾지 못했어요. 개인 계약은 이 항목을 변경할 수 없어요.', [
          ['다른 항목 변경', 's1'], ['상담사 연결', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        representativeEvidence: handoff('개인사업자 계약을 확인했어요. 대표자 변경에 필요한 본인 확인 절차는 담당 상담사가 안내해요.'),
        customerBusinessName: customerForm('변경한 개인사업자 상호를 입력해 주세요.', [
          field('변경할 상호', '사업자등록증에 표시된 상호', '매직 서비스')
        ], 'customerBusinessNameReview', '상호 변경 요청 확인'),
        customerBusinessNameReview: handoff('개인사업자 상호 변경 요청 내용을 확인했어요. 등록 정보와 변경 방법은 상담사가 확인해요.', [
          ['상담사 연결', '$handoff'], ['다른 항목 변경', 's1'], ['여기서 마치기', '$finish']
        ]),
        emailSaved: result('세금계산서 수신 이메일 변경 내용을 확인했어요.', [
          ['이미 발행한 계산서도 받기', 'customerInvoicePeriod'], ['다른 항목 변경', 's1'], ['여기서 마치기', '$finish']
        ]),
        customerInvoicePeriod: lookup('이미 발행된 세금계산서를 다시 받으실 발행 월을 알려 주세요.', [
          field('발행 월', 'YYYY-MM', '2026-11')
        ], 's8', '재발송 대상 확인')
      }
    },
    29: {
      productUserContracts: ['water', 'sk261125029'],
      screens: {
        s1: { actions: [['제 필터 배송', 'filterIdentity'], ['다른 분의 택배를 받았어요', 's6']] },
        s2: { addActions: [['배송 정보 다시 확인', 'filterIssue']] },
        s3: { actions: [['택배사 확인', '$carrier'], ['이미 택배사에 문의했어요', 'filterUndeliveredReview']] },
        s4: { message: '파손됐거나 잘못 배송된 필터의 회수와 재발송을 확인할게요. 다시 받으실 주소를 선택해 주세요.',
          actions: [['기존 주소 사용', 'filterRecoveryReview'], ['배송지 변경', 'filterChangedAddress']] },
        s5: { message: '필터 재발송 요청 내용을 확인했어요.', items: [{ title: '받으실 주소', detail: '[필터 배송 주소]' }], actions: [['다른 문의', '$menu']] },
        s6: lookup('잘못 배송된 필터를 확인할게요. 회수 담당자가 연락할 번호도 알려 주세요.', ['address', 'phone'], 'thirdPartyFilterLookup', '배송 확인'),
        s7: { message: '필터 회수 요청 내용을 확인했어요. 실제 회수는 담당자가 확인해요.', actions: [['회수 담당자 상담', '$handoff'], ['여기서 마치기', '$finish']] },
        s8: {
          message: '입력하신 신청자 정보와 일치하는 고객을 찾지 못했어요. 성함과 휴대폰 번호를 다시 확인해 주세요.',
          actions: [['다시 확인하기', '$retrySmsApplicant'], ['상담사 연결', '$handoff'], ...deferred],
          retryApplicant: 'filterIdentity'
        },
        thirdPartyFilterLookup: resolved('filterRecoveryUnconfirmed', [
          phoneCase('filterRecoveryUnconfirmed', '0000'), { target: 'thirdPartyFilterReview', fields: ['주소'], match: addressMatch }
        ]),
        thirdPartyFilterReview: choice('이 주소로 배달된 필터를 확인했어요. 입력하신 번호를 회수 연락처로 사용해 회수를 요청할까요?', [
          ['회수 요청', 's7'], ['주소·연락처 다시 입력', 's6'], ['여기서 마치기', '$finish']
        ]),
        filterRecoveryUnconfirmed: handoff('해당 주소의 필터 발송 건을 바로 확인하기 어려워요. 상담사가 회수 가능 여부를 확인해 드려요.'),
        filterIdentity: { ...auth('필터는 계약자 또는 제품 사용자에게 안내할 수 있어요. 고객 정보를 확인해 주세요.', 'filterOwner', 's8'),
          actions: [['휴대폰 확인', '$auditSms'], ['계약자나 제품 사용자가 아니에요', 'filterAuthorityUnavailable']] },
        filterAuthorityUnavailable: exception('필터 배송 내역은 계약자 또는 제품 사용자에게 안내할 수 있어요.', [
          ['타인 택배 오배송 문의', 's6'], ['여기서 마치기', '$finish']
        ]),
        filterOwner: resolved('s8', [knownCustomer('filterLookup'), matchIdentity('filterLookup', registeredProductUser)]),
        filterLookup: lookup('필터 배송을 확인할 계약번호나 제품명과 제품 사용 주소를 입력해 주세요.', [contractField, 'address'], '$lookupFilterContract', '배송 조회'),
        filterLookupStatus: resolved('filterContractNotFound', [matchIdentity('filterIssue', { [contractField.label]: filterContracts, '주소': addressMatch })]),
        filterContractNotFound: exception('입력하신 계약이나 제품 사용 주소로 필터 배송을 확인할 수 없어요. 계약과 주소를 확인해 주세요.', [
          ['계약·주소 다시 입력', 'filterLookup'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        filterIssue: choice('필터 배송에서 무엇을 확인할까요?', [
          ['다음 배송 예정일', 'filterSchedule'], ['배송 예정인데 아직 안 왔어요', 'filterDispatchStatus'],
          ['배송 완료인데 미수령', 'filterReceivedStatus'], ['자가교체 대상 확인', 'filterSelfCare'],
          ['필터가 파손됐거나 다른 필터가 왔어요', 's4'], ['받은 필터 수량이 달라요', 'filterQuantityReview'],
          ['이사 전 주소에 배송됐어요', 'filterOldAddress'], ['등록 배송 주소 확인', 'filterRegisteredAddress'],
          ['다음 배송 주소만 변경', 'filterAddressScope']
        ]),
        filterSelfCare: result('선택하신 안심OK 계약은 직접 교체하실 필터를 택배로 받는 방식이에요.', [
          ['필터 배송 일정 확인', 'filterSchedule'], ['방문 관리가 필요한 경우', '@30'], ['다른 문의', '$menu']
        ], [{ title: '필터 관리 방식', detail: '자가교체 · 택배 발송' }]),
        filterQuantityReview: handoff('받으신 필터의 수량이 다르면 해당 계약에 발송된 필터 구성과 수량을 확인해야 해요.', [
          ['계약별 발송 수량 상담', '$handoff'], ['다른 배송 문의', 'filterIssue'], ['여기서 마치기', '$finish']
        ]),
        filterSchedule: resolved('s2', [contractCase('filterUpcoming', '261125-029'), contractCase('filterPreDispatch', '261125-129')]),
        filterDispatchStatus: resolved('s3', [contractCase('filterUpcoming', '261125-029'), contractCase('filterPreDispatch', '261125-129')]),
        filterReceivedStatus: resolved('s3', [contractCase('filterUpcoming', '261125-029'), contractCase('filterPreDispatch', '261125-129')]),
        filterUpcoming: result('이번 달에는 배송 예정이 없어요. 표시된 예정월에 필터를 순차 발송해요.', [
          ['현재 등록 배송 주소 확인', 'filterRegisteredAddress'], ['다른 문의', '$menu']
        ]),
        filterPreDispatch: result('이번 달 배송 예정인 필터는 아직 출고되지 않았어요. 도착 예정일을 확인해 주세요.', [
          ['현재 등록 배송 주소 확인', 'filterRegisteredAddress'], ...close
        ], [{ title: '배송 상태', detail: '출고 전' }]),
        filterRegisteredAddress: result('다음 필터는 등록된 주소로 배송돼요.', [
          ['다음 배송 주소만 변경', 'filterAddressScope'], ['다른 문의', '$menu']
        ], [{ title: '등록 배송 주소', detail: '[필터 배송 주소]' }]),
        filterUndeliveredReview: choice('택배사에 문의한 배송 건의 재발송을 확인할게요. 확인하신 계약으로 재발송을 요청하시겠어요?', [
          ['재발송 요청', 's5'], ['배송 확인 상담', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        filterOldAddress: choice('이전 주소로 배송된 필터는 회수와 재발송을 확인해야 해요. 등록 배송지도 변경할까요?', [
          ['배송지 변경', 'filterChangedAddress'], ['등록 배송지 유지', 'filterRecoveryReview'], ['뒤로', 'filterIssue']
        ]),
        filterChangedAddress: lookup('필터를 다시 받을 주소를 입력해 주세요.', ['address'], 'filterRecoveryReview', '새 배송지 확인'),
        filterRecoveryReview: choice('기존 필터는 회수가 필요해요. 확인하신 주소로 재발송을 요청하시겠어요?', [
          ['회수·재발송 요청', 's5'], ['담당자에게 확인', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        filterAddressScope: choice('어떤 주소를 바꾸시겠어요? 필터 배송 주소만 바꾸시면 계약자 주소는 그대로 유지돼요.', [
          ['제품 사용·필터 배송 주소만 변경', 'filterAddressOnly'], ['계약자 주소도 변경', '@28'], ['뒤로', 'filterIssue']
        ]),
        filterAddressOnly: form('앞으로 필터를 받을 주소를 입력해 주세요.', ['address'], 'filterAddressSaved', '주소 변경'),
        filterAddressSaved: result('이 대화에 제품 사용 주소와 다음 필터 배송지 변경을 반영했어요. 실제 주소 변경은 운영 환경에서 진행돼요.', close, [
          { title: '다음 배송 주소', detail: '[필터 배송 주소]' }
        ])
      }
    },
    30: {
      screens: {
        s1: { actions: [['관계 확인', 'careAuthority']] },
        careAuthority: choice('계약자 또는 제품 사용자이신가요?', [
          ['계약자 본인', 'careVerify'], ['제품 사용자', 'careVerify'], ['계약자·사용자 외 타인', 'careAuthorityUnavailable']
        ]),
        careAuthorityUnavailable: exception('안심OK 방문 정보는 계약자 또는 제품 사용자에게 안내할 수 있어요.', [
          ['계약자·사용자 다시 확인', 'careAuthority'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        careVerify: auth('안심OK 방문 정보를 보호하기 위해 휴대폰을 확인해 주세요.', 'careOwner', 's7'),
        careOwner: resolved('s7', [knownCustomer('careLookup'), matchIdentity('careUserAuthority', registeredProductUser)]),
        careUserAuthority: resolved('careAuthorityUnavailable', [
          { target: 'careLookup', fields: ['$choice'], match: '^제품 사용자$' }
        ]),
        careLookup: lookup('확인할 계약번호나 제품명과 제품을 사용하시는 주소를 차례로 입력해 주세요.', [contractField, 'address'], 'careStatus', '계약 확인'),
        careVisitMonth: choice('안심OK 방문 예정월을 바꾸려고 하시나요?', [
          ['방문월 변경 요청', 'careVisitMonthChange'], ['당월 방문 일정 확인', 'careCurrentStatus']
        ]),
        careVisitMonthChange: careRequest('방문을 원하시는 달과 일정 변경이 필요한 이유를 알려 주세요. 관할 지국에서 일정을 확인해 드려요.'),
        s2: { actions: [
          ['방문 날짜 변경', 'careReschedule'], ['방문일보다 먼저 점검받기', 'careEarlier'],
          ['방문 담당자 연락 요청', 's5'], ['연락처 변경', 's6'], ['주소 변경', 'careAddress'],
          ['다른 관리 요청', 'careOtherNeeds'], ['일정만 확인', '$finish']
        ] },
        s3: { actions: [['담당자 연락 요청', 's5'], ['미리 점검 요청', 'careEarlier'], ['다른 관리 요청', 'careOtherNeeds'], ['여기서 마치기', '$finish']] },
        s4: { message: '공기청정기 계약에 연체 요금이 3회 있어요. 납부가 확인되면 안심OK 방문 일정을 다시 확인할 수 있어요.', items: [
          { title: '제품', detail: '공기청정기 · ACL-1000' }, { title: '미납 요금', detail: '59,700원 · 3회' }
        ], actions: [['요금 납부 안내', 'E7'], ['나중에 확인', '$finish']] },
        s5: { message: '확인하신 계약의 관할 지국에 연락을 요청할 수 있어요. 전달할 내용과 연락받기 편한 시간을 알려 주세요.',
          actions: [['관할 지국 연락 요청', 'careCallback'], ['상담사 연결', 'E8']] },
        s6: { actions: [['연락처 변경 절차 확인', '@28']], fields: [], message: '안심OK 안내에 사용할 연락처는 고객정보 변경에서 확인할 수 있어요.' },
        s7: {
          message: '입력하신 신청자 정보와 일치하는 안심OK 고객을 찾지 못했어요. 성함과 휴대폰 번호를 다시 확인해 주세요.',
          actions: [['신청자 정보 다시 확인', '$retrySmsApplicant'], ['상담사 연결', '$handoff'], ...deferred],
          retryApplicant: 'careVerify'
        },
        careContractNotFound: exception('입력하신 계약이나 제품 사용 주소로 안심OK 방문 일정을 확인할 수 없어요.', [
          ['계약·주소 다시 입력', 'careLookup'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        careStatus: resolved('careContractNotFound', [
          matchIdentity('careVisitMonth', { '휴대폰 번호': ownerPhoneMatch,
            [contractField.label]: '^(?:직수\\s*정수기(?:\\s*계약)?|SK-261125-0(?:29|30|31))$', 주소: addressMatch }),
          matchIdentity('careVisitMonth', { '휴대폰 번호': registeredProductUser['휴대폰 번호'],
            [contractField.label]: '^(?:직수\\s*정수기(?:\\s*계약)?|SK-261125-029)$', 주소: addressMatch })
        ]),
        careCurrentStatus: resolved('s2', [contractCase('s3', '261125-030'), contractCase('s4', '261125-031')]),
        careAddress: choice('방문 주소가 바뀌면 담당 관할도 달라질 수 있어요. 고객정보 변경에서 주소를 확인해 주세요.', [
          ['주소 변경 절차 확인', '@28'], ['방문 일정으로 돌아가기', 's2']
        ]),
        careReschedule: careRequest('이사, 출장, 여행 등 날짜를 바꾸려는 이유와 희망 일정을 알려 주세요. 관할 지국에서 가능한 날짜를 안내해요.'),
        careEarlier: careRequest('예정일보다 먼저 점검받으려는 이유와 가능한 시간대를 알려 주세요. 관할 지국에서 일정을 확인해요.'),
        careCallback: careRequest('담당자와 확인할 내용이나 연락받기 편한 시간을 알려 주세요.'),
        careOtherNeeds: choice('추가로 확인할 안심OK 요청을 선택해 주세요.', [
          ['매트리스·토퍼 교체 일정', 'careTopper'], ['방문 중지·특별관리 안내', 'careStopNotice'],
          ['필터 택배·우편함 수령', 'careFilterParcel'], ['뒤로', 'careCurrentStatus']
        ]),
        careTopper: handoff('매트리스와 토퍼의 교체 방문은 해당 제품의 계약과 배정 일정을 담당 지국에서 확인해요.', [
          ['교체 일정 상담', '$handoff'], ['다른 계약 확인', 'careLookup'], ...deferred
        ]),
        careStopNotice: careRequest('서비스 중지나 특별관리 안내를 받으셨다면 어떤 안내인지 알려 주세요. 방문 재개 조건은 담당 지국이 확인해 드려요.'),
        careFilterParcel: choice('택배 교체 필터의 배송과 우편함 수령 요청은 적용되는 관리 방식과 배송지 조건을 확인해야 해요.', [
          ['등록 필터 배송 확인', '@29'], ['우편함 수령 상담 요청', '$handoff'], ['뒤로', 'careOtherNeeds']
        ]),
        overduePaid: result('공기청정기 계약의 미납 요금 납부 상태를 확인했어요. 안심OK 방문 일정을 다시 확인할 수 있어요.', [
          ['안심OK 방문 일정 다시 확인', 'carePaidSchedule'], ['담당자 연락 요청', 's5'], ['여기서 마치기', '$finish']
        ], [{ title: '제품', detail: '공기청정기 · ACL-1000' }]),
        carePaidSchedule: result('공기청정기의 이번 달 안심OK 방문 일정은 아직 배정되지 않았어요.', [['담당자 연락 요청', 's5'], ['여기서 마치기', '$finish']],
          [{ title: '제품', detail: '공기청정기 · ACL-1000' }]),
        careRequested: { ...handoff('관할 지국에 전달할 내용을 확인했어요. 실제 전달과 일정 조율은 운영 환경에서 진행돼요.',
          [['관할 지국 연락 상담', '$handoff'], ...deferred]), items: [{ title: '요청 대상', detail: '안심OK 관할 지국' }] }
      }
    },
    31: {
      screens: {
        s1: { actions: [['신규 가입', 'applicationStatus'], ['기존 제품 교체', 's3'], ['관리유형 변경', 'managementIdentity'],
          ['신청한 가입 상품 재확인', 'subscriptionReview'], ['제품 관리 방법·멤버십', 'subscriptionCare'], ['제휴카드 혜택', '@6']] },
        s2: {
          lookupOnSubmit: true,
          fields: ['product', { ...field('희망 조건', '희망 기능, 의무사용기간, 방문주기 등', '방문관리, 5년 의무 사용'), required: false }],
          actions: [['희망 제품 확인', 's5']]
        },
        s3: { lookupOnSubmit: true, fields: ['product'], actions: [['교체 제품 확인', 'replacementBranch']] },
        s4: { message: '가입 상담을 먼저 신청하신 곳을 알려 주세요.', actions: [
          ['인증점', 'subscriptionCertifiedSeller'], ['지국', 'subscriptionBranchReview'],
          ['상담사', 'subscriptionContactReview'], ['신청처를 잘 모르겠어요', 'sellerFollowup']
        ] },
        s5: { message: '계약기간과 방문주기, 관리 방식에 따라 구독료가 달라요. 제휴카드나 프로모션, 일시불 구매 조건도 가입 상담에서 비교할 수 있어요.',
          actions: [['가입 상담 요청', 'subscriptionSignupReview'], ['다시 통화할 날짜 선택', 'subscriptionCallbackDate'], ['여기서 마치기', '$finish']] },
        applicationStatus: choice('같은 제품의 가입 상담을 판매처에 신청하신 적이 있나요?', [
          ['판매처에 상담 요청을 했어요', 's4'], ['아직 상담을 신청하지 않았어요', 'subscriptionModelKnown']
        ]),
        subscriptionModelKnown: choice('관심 있는 특정 모델이 있으신가요?', [
          ['모델을 알고 있어요', 's2'], ['모델을 잘 모르겠어요', 'subscriptionFamily']
        ]),
        subscriptionFamily: choice('관심 있는 제품을 선택해 주세요.', [
          ['정수기', 'subscriptionWaterSetup'], ['공기청정기', 'subscriptionAirSetup'],
          ['비데', 'subscriptionBidetMatch'], ['매트리스', 'subscriptionMattressSetup']
        ]),
        subscriptionWaterSetup: lookup('정수기를 어떻게 사용하실지 알려 주세요.', [
          { ...field('주요 기능', '필요한 기능 선택', '냉온수'), options: ['얼음', '냉온수', '냉수', '정수'] },
          { ...field('제품 크기', '설치 형태 선택', '카운터탑형'), options: ['스탠드형', '카운터탑형'] },
          { ...field('원수 공급원', '원수 공급원 선택', '상수도'), options: ['지하수', '상수도'] },
          { ...field('사용 환경', '사용 장소 선택', '가정'), options: ['사업장', '가정'] }
        ], 'subscriptionWaterMatch', '추천 조건 확인'),
        subscriptionAirSetup: lookup('공기청정기를 사용할 공간은 몇 평인가요?', [
          field('사용 평수', '숫자로 입력해 주세요', '18', 'number')
        ], 'subscriptionAirMatch', '추천 조건 확인'),
        subscriptionMattressSetup: lookup('원하시는 매트리스 프레임을 선택해 주세요.', [
          { ...field('매트리스 프레임', '프레임 형태 선택', '수납형 프레임'), options: ['헤드보드', '파운데이션', '수납형 프레임'] }
        ], 'subscriptionMattressMatch', '추천 조건 확인'),
        subscriptionWaterMatch: result('정수기 기능과 설치 형태, 원수와 사용 장소에 맞는 제품을 확인해 보세요. 설치 가능 여부와 모델별 구독료는 가입 상담에서 확인할 수 있어요.', [
          ['가입 조건 확인', 's5'], ['다른 제품 선택', 'subscriptionFamily']
        ]),
        subscriptionAirMatch: result('공기청정기는 사용하시는 공간에 맞는 권장 면적의 모델을 비교해 보세요.', [
          ['가입 조건 확인', 's5'], ['다른 제품 선택', 'subscriptionFamily']
        ]),
        subscriptionBidetMatch: result('비데는 설치할 변기와 필요한 세정 기능에 맞는 모델을 확인해 보세요.', [
          ['가입 조건 확인', 's5'], ['다른 제품 선택', 'subscriptionFamily']
        ]),
        subscriptionMattressMatch: result('선택하신 프레임에 맞는 매트리스 구성과 구독 조건을 비교해 보세요.', [
          ['가입 조건 확인', 's5'], ['다른 제품 선택', 'subscriptionFamily']
        ]),
        subscriptionCertifiedSeller: handoff('먼저 신청하신 인증점에서 이어서 상담을 받아요. 인증점의 추가 연락 여부는 상담에서 확인할 수 있어요.', [
          ['추가 상담 문의', '$handoff'], ['이전 연락 확인', '@33'], ['여기서 마치기', '$finish']
        ]),
        subscriptionBranchReview: handoff('먼저 신청하신 지국이 가입 내용과 추가 상담을 확인해요.', [['지국 상담 안내', '$handoff'], ['여기서 마치기', '$finish']]),
        subscriptionContactReview: result('현재 상담 채널에서 신청한 가입 상담은 등록된 연락 내역으로 확인할 수 있어요.', [
          ['이전 연락 확인', '@33'], ['여기서 마치기', '$finish']
        ]),
        subscriptionSignupReview: handoff('입력하신 조건으로 가입 상담을 이어갈 수 있어요. 실제 접수와 계약 신청은 판매처나 상담사가 확인해요.', [
          ['상담사 연결', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        subscriptionCallbackDate: lookup('희망 재통화일을 입력해 주세요.', [field('희망 재통화일', '날짜 선택', '2026-12-08', 'date')],
          'subscriptionCallbackReview', '재통화 요청 확인'),
        subscriptionCallbackReview: handoff('이 날짜에 재통화를 요청할까요? 실제 연락 날짜는 상담사가 확인해요.', [
          ['재통화 상담 요청', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        subscriptionReview: { ...choice('이미 신청한 가입 상품은 신청자 본인 확인이 필요해요.', [['PASS 본인인증', 'subscriptionReviewLookup']]), auth: { failure: 'E6' } },
        subscriptionReviewLookup: lookup('가입 신청번호나 신청하신 제품명을 입력해 주세요.', [
          field('가입 신청번호 또는 제품명', '예: 가입 신청번호 또는 직수 정수기', '직수 정수기')
        ], 'subscriptionReviewStatus', '가입 신청 조회'),
        subscriptionReviewStatus: resolved('subscriptionReviewNotFound', [
          { target: 'subscriptionReviewConfirmed', fields: ['가입 신청번호 또는 제품명'], match: '^(?:APP-261125-001|직수\\s*정수기|WPU-1000)$' }
        ]),
        subscriptionReviewConfirmed: result('확인하신 신청 건의 가입 상담 접수 정보예요. 구독 계약 확정 여부는 신청하신 판매처에서 확인할 수 있어요.', [
          ['신청한 판매처 안내', 'sellerFollowup'], ['이전 연락 확인', '@33'], ['여기서 마치기', '$finish']
        ], [
          { title: '가입 신청번호', detail: 'APP-••••-001' }, { title: '신청 제품', detail: '직수 정수기 · WPU-1000' },
          { title: '신청 상태', detail: '가입 상담 접수' },
          { title: '관리 유형', detail: '신청한 판매처에서 확인할 수 있어요.' },
          { title: '월 구독료', detail: '신청한 판매처에서 적용 금액을 확인할 수 있어요.' }
        ]),
        subscriptionReviewNotFound: exception('인증하신 고객 정보와 입력한 신청 정보에 일치하는 가입 상담 건을 확인하지 못했어요.', [
          ['신청 정보 다시 입력', 'subscriptionReviewLookup'], ['판매처 확인 안내', 'sellerFollowup'], ...deferred
        ]),
        subscriptionCare: choice('사용 중인 제품의 관리 방법과 만기 후 멤버십을 구분해 안내해 드릴게요.', [
          ['현재 제품 관리 방법', 'replacementConsultation'], ['만기 후 멤버십 상담', '@32']
        ]),
        managementIdentity: auth('관리유형을 바꿀 제품을 확인할게요.', 'managementOwner', 'managementUnverified'),
        managementOwner: resolved('managementUnverified', [knownCustomer('managementContract')]),
        managementContract: lookup('관리유형을 바꿀 계약과 제품 사용 주소를 알려 주세요.', [contractField, 'address'], 'managementLookup', '관리 대상 확인'),
        managementLookup: resolved('managementContractNotFound', [
          matchIdentity('managementChangeHandoff', { [contractField.label]: '^' + waterDocumentContract + '$', 주소: addressMatch })
        ]),
        managementUnverified: {
          ...exception('입력하신 성함과 휴대폰 번호로 관리 계약을 조회할 수 없어요.', [
            ['휴대폰 다시 확인', '$retrySmsApplicant'], ...deferred
          ]), retryApplicant: 'managementIdentity'
        },
        managementContractNotFound: exception('입력하신 계약과 주소가 일치하는 제품을 찾지 못했어요.', [
          ['계약과 주소 다시 확인', 'managementContract'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        managementChangeHandoff: {
          ...handoff('선택한 계약의 관리유형을 바꿀 수 있는지 상담사가 확인해 드려요.', [['관리유형 변경 상담', '$handoff'], ...deferred]),
          items: [{ title: '확인한 제품', detail: '직수 정수기 · WPU-1000' }]
        },
        replacementBranch: choice('제품 교체 조건을 확인할 계약을 찾아볼게요.', [
          ['보유 제품으로 확인', 'replacementIdentity'], ['상담 요청 안내', '$handoff'], ...deferred
        ]),
        replacementIdentity: auth('보유 제품으로 확인하려면 제품을 사용하시는 분의 휴대폰을 확인해 주세요.', 'replacementOwner', 'replacementUnverified'),
        replacementOwner: resolved('replacementUnverified', [knownCustomer('replacementContract'), matchIdentity('replacementContract', registeredProductUser)]),
        replacementContract: lookup('교체할 계약이나 제품과 현재 사용 주소를 알려 주세요.', [contractField, 'address'], 'replacementLookup', '보유 제품 확인'),
        replacementLookup: resolved('replacementContractNotFound', [
          matchIdentity('replacementKnownProduct', { [contractField.label]: '^' + waterDocumentContract + '$', 주소: addressMatch }),
          matchIdentity('replacementNearExpiry', { '휴대폰 번호': ownerPhoneMatch, [contractField.label]: '^SK-261125-131$', 주소: addressMatch }),
          matchIdentity('replacementPenaltyReview', { '휴대폰 번호': ownerPhoneMatch, [contractField.label]: '^SK-261125-231$', 주소: addressMatch })
        ]),
        replacementKnownProduct: result('등록된 제품을 확인했어요. 교체 가능 모델, 남은 계약 기간과 조건은 관할 지국에서 확인할 수 있어요.', [
          ['교체 조건 상담', '$handoff'], ['기존 계약·위약금 확인', '@7'], ...deferred
        ], [{ title: '등록 제품', detail: '직수 정수기 · WPU-1000' }]),
        replacementNearExpiry: result('계약 만료가 가까워 교체 구독 조건을 관할 지국에서 확인할 수 있어요.', [
          ['교체 구독 지국 상담', '$handoff'], ...deferred
        ], [{ title: '확인한 계약', detail: 'SK-••••-5131' }, { title: '계약 만료까지', detail: '2개월' }]),
        replacementPenaltyReview: result('이 계약은 만기 전 교체 대상인지 확인이 필요해요. 해약을 신청하면 위약금이 발생할 수 있어요.', [
          ['위약금 알아보기', '@7'], ['해약 신청 상담', 'replacementTermination'], ['여기서 마치기', '$finish']
        ], [{ title: '확인한 계약', detail: 'SK-••••-5231' }]),
        replacementTermination: {
          ...handoff('선택한 계약의 해약 신청을 상담사에게 문의할 수 있어요. 상담사가 해약금과 신청 내용을 확인해 드려요.',
            [['해약 접수 상담 요청', '$handoff'], ['위약금 안내로 돌아가기', 'replacementPenaltyReview'], ...deferred]),
          items: [{ title: '해약 문의 계약', detail: 'SK-••••-5231' }]
        },
        replacementUnverified: {
          ...exception('입력하신 신청자 정보와 일치하는 고객을 찾지 못했어요. 성함과 휴대폰 번호를 다시 확인해 주세요.', [
            ['보유 제품 다시 확인', '$retrySmsApplicant'], ['제품 교체 상담', '$handoff'], ...deferred
          ]), retryApplicant: 'replacementIdentity'
        },
        replacementContractNotFound: exception('입력하신 계약이나 제품 사용 주소로 교체할 보유 제품을 확인하지 못했어요.', [
          ['보유 제품 다시 확인', 'replacementContract'], ['제품 교체 상담', '$handoff'], ...deferred
        ]),
        sellerFollowup: result('구독을 신청한 매장이나 판매처에서 제품, 조건, 접수 상태를 확인하실 수 있어요.', [['이전 연락 확인', '@33'], ...deferred]),
        replacementConsultation: handoff('기존 구독 또는 멤버십 제품 교체는 계약기간과 계약 상태를 확인한 뒤 담당처를 정해요. 상담 요청으로 이어갈 수 있어요.', [
          ['교체 상담 요청', '$handoff'], ['기존 계약·위약금 확인', '@7'], ['여기서 마치기', '$finish']
        ])
      }
    },
    32: {
      screens: {
        s2: { lookupOnSubmit: true, actions: [['제품 제조번호 확인', 'membershipEligibility'], ['제조번호 확인 위치', 'membershipSerialGuide']], fields: [
          field('제품 제조번호', '예: SKIX-2023-0123', 'SKIX-2023-0123')
        ] },
        s4: { actions: [['신규 구독 상담', '@31'], ['유상 필터교체 문의', 'membershipFilterReferral'], ['여기서 마치기', '$finish']] },
        s5: { message: '멤버십 상담 대상 제품으로 확인했어요. 월 이용료와 전체 필터 교체비는 서로 다른 비용이에요. 가입 상담에서 각각의 적용 금액을 확인할 수 있어요.', items: [
          { title: '확인한 제품', detail: '직수 정수기 · WPU-1000' },
          { title: '월 멤버십료', detail: '제품·계약에 따라 확인' }, { title: '전체 필터 교체비', detail: '제품 모델에 따라 확인' }
        ], actions: [['가입 상담 안내', 's6'], ['계약·관리 조건 확인', 'membershipTerms'], ['가입 없이 다른 방법 확인', 'membershipAlternatives']] },
        membershipEligibility: resolved('membershipNotFound', [
          { target: 's4', fields: ['제품 제조번호'], match: '^SKIX-2019-0123$' },
          { target: 'membershipIdentity', fields: ['제품 제조번호'], match: '^SKIX-202[234]-0123$' },
          { target: 'membershipContractReview', fields: ['제품 제조번호'], match: '^SKIX-2026-0123$' },
          { target: 'membershipPrintedSerial', fields: ['제품 제조번호'], match: '^(?:[A-Z0-9]{14}\\d(?:0[1-9]|1[0-2])\\d{5}|[A-Z0-9]{15}\\d{2}[A-L]\\d{5})$' }
        ]),
        membershipPrintedSerial: result('제조번호의 생산연도와 월 코드 형식을 확인했어요. 이 코드만으로 등록 제품이나 멤버십 가입 가능 여부를 확정할 수 없어요. 제품 등록과 만기 날짜는 상담에서 확인할 수 있어요.', [
          ['가입 조건 상담', 's6'], ['다른 제조번호 확인', 's2']
        ]),
        membershipNotFound: exception('제조번호로 제품을 확인하기 어려워요. 제품 라벨의 제조번호를 확인해 주세요.', [['제조번호 다시 입력', 's2'], ['제조번호 확인 위치', 'membershipSerialGuide'], ['가입 상담 안내', 's6']]),
        membershipSerialGuide: result('제품 라벨에서 ‘제조번호’ 또는 ‘S/N’으로 표시된 번호를 확인해 주세요. 모델명과 제조번호가 따로 적혀 있다면 제조번호 전체를 사용해 주세요.', [
          ['제조번호 입력', 's2'], ['라벨 확인이 어려워요', 's6']
        ]),
        membershipIdentity: auth('제조번호와 일치하는 등록 제품을 찾아볼게요.', 'membershipOwner', 'membershipUnverified'),
        membershipOwner: resolved('membershipUnverified', [knownCustomer('membershipAddress')]),
        membershipUnverified: {
          ...exception('성함과 휴대폰 번호로 조회되는 제품을 확인하지 못했어요.', [
            ['휴대폰 다시 확인', '$retrySmsApplicant'], ['가입 조건 상담', '$handoff'], ...deferred
          ]), retryApplicant: 'membershipIdentity'
        },
        membershipAddress: lookup('등록 제품을 사용하시던 주소를 알려 주세요.', ['address'], 'membershipVerifiedEligibility', '사용 주소 확인'),
        membershipVerifiedEligibility: resolved('membershipAddressNotFound', [
          matchIdentity('s3', { '제품 제조번호': '^SKIX-2022-0123$', 주소: addressMatch }),
          matchIdentity('s5', { '제품 제조번호': '^SKIX-2023-0123$', 주소: addressMatch }),
          matchIdentity('membershipNearExpiry', { '제품 제조번호': '^SKIX-2024-0123$', 주소: addressMatch })
        ]),
        membershipAddressNotFound: exception('입력하신 제품 사용 주소와 일치하는 등록 계약을 찾지 못했어요.', [
          ['주소 다시 입력', 'membershipAddress'], ['다른 제조번호 입력', 's2'], ['가입 조건 상담', '$handoff'], ...deferred
        ]),
        s3: { message: '확정된 구독 계약이에요. 만기월에 방문 담당자가 멤버십료, 가입 방법, 계약기간과 연장 방법을 안내해 드려요.', actions: [
          ['방문 담당자 상담', '$handoff'], ['여기서 마치기', '$finish']
        ] },
        membershipNearExpiry: handoff('계약이 만료된 뒤 아직 4개월이 지나지 않았어요. 방문 담당자가 지금 가입할 수 있는지 확인해 드려요.', [
          ['방문 담당자 상담', '$handoff'], ['다른 관리 방법 확인', 'membershipAlternatives'], ...deferred
        ]),
        membershipContractReview: handoff('멤버십 가입 가능 여부는 계약 만료 시점과 제조연월을 함께 확인해야 해요. 방문 관리 담당자가 해당 제품의 조건을 확인해요.', [
          ['가입 상담 안내', 's6'], ['다른 관리 방법 확인', 'membershipAlternatives'], ['여기서 마치기', '$finish']
        ]),
        membershipAlternatives: choice('멤버십 가입 외에도 필요한 관리 방법을 안내해 드릴게요.', [
          ['신규 구독 상담', '@31'], ['유상 필터교체 문의', 'membershipFilterReferral'], ['여기서 마치기', '$finish']
        ]),
        membershipFilterReferral: handoff('유상 필터 교체는 제품 모델과 적용 비용을 먼저 확인한 뒤 담당자 접수로 이어져요.', [
          ['필터 교체 비용 확인', '@35'], ['접수 상담', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        membershipTerms: result('멤버십은 1년 단위로 자동 갱신되며 설치일 또는 제조일부터 최대 7년까지 연장될 수 있어요. 정기 필터 교체 외 AS, 이동, 분리, 재설치에는 비용이 발생할 수 있어요.', [
          ['가입 상담 안내', 's6'], ['여기서 마치기', '$finish']
        ], [
          { title: '이용 중 해지', detail: '계약기간 중 해지 또는 설치 불가 지역으로 이전 시 해약 정산금 발생 가능' },
          { title: '납부한 월 이용료', detail: '이미 납부한 월 이용료는 반환되지 않아요.' },
          { title: '명의와 고객정보', detail: '명의변경은 가입 한 달 후부터 가능해요. 연락처나 주소가 바뀌면 방문 관리를 위해 변경해 주세요.' }
        ])
      }
    },
    33: {
      screens: {
        s1: { actions: [
          ['구독 가입 상담 후 연락을 기다리고 있어요', 's3'], ['주문 심사·해피콜을 못 받았어요', 's3'],
          ['이전에 통화한 담당자와 연결', 's3'], ['모바일 구독확인서를 전화상담으로 변경', 's2']
        ] },
        s3: { message: '부재중 전화를 받은 휴대폰 번호를 입력해 주세요. 구독을 신청할 때 등록한 번호도 사용할 수 있어요.',
          lookupOnSubmit: true, fields: ['phone', 'name'], actions: [['연락한 담당자 확인', 'callbackLookup']] },
        s5: { message: '입력하신 번호로 최근 상담 기록이 있어요. 이 번호로 다시 연락받기를 원하시나요?', items: [
          { title: '확인한 연락처', detail: '[마스킹된 번호]' }, { title: '확인된 연락', detail: '최근 상담 통화' },
          { title: '재연락 창구', detail: '기존 상담 담당 창구' }
        ] },
        s6: { message: '안내받을 연락처와 재연락 요청을 확인했어요. 담당자의 재연락 여부는 상담에서 확인할 수 있어요.', items: [{ title: '재연락 번호', detail: '[마스킹된 번호]' }], actions: [['상담 요청 안내', '$handoff'], ...deferred] },
        callbackLookup: resolved('s4', [
          matchIdentity('s5', { '휴대폰 번호': '^01000001234$', '이름': userMatch }),
          matchIdentity('callbackPending', { '휴대폰 번호': '^01000000003$', '이름': userMatch })
        ]),
        callbackPending: { ...choice('기존 상담 뒤 예정된 연락이 있어요. 연락을 기다리거나 같은 번호로 재연락을 요청할 수 있어요.', [
          ['재연락 요청', 's6'], ['예정된 연락 기다리기', '$finish']
        ]), items: [{ title: '확인된 연락', detail: '예정된 연락 있음' }, { title: '안내할 연락처', detail: '[마스킹된 번호]' }] }
      }
    },
    34: {
      screens: {
        s1: auth('방문 전 연락을 요청할 서비스 접수를 확인할게요. 먼저 휴대폰을 확인해 주세요.', 'visitLookup', 'visitUnverified'),
        s2: { lookupOnSubmit: true },
        s3: { lookupOnSubmit: true },
        visitLookup: resolved('visitUnverified', [
          matchIdentity('visitMultipleCustomers', { 이름: userMatch, '휴대폰 번호': '^010-?0000-?0002$' }),
          matchIdentity('visitDirectAddress', { 이름: userMatch, '휴대폰 번호': '^010-?0000-?(?:0001|0003|0007|0008|0009|0011|1234)$' })]),
        visitDirectAddress: lookup('서비스를 받으실 분의 방문 주소를 시·구·동까지 입력해 주세요.', ['address'], 'visitAddressStatus', '방문 주소 확인'),
        visitAddressStatus: resolved('visitAddressNotFound', [{ target: 'visitMatchedCustomer', fields: ['주소'], match: addressMatch }]),
        visitMatchedCustomer: resolved('$visitResults', [phoneCase('visitNotFound', '0003')]),
        visitAddressNotFound: exception('입력하신 방문 주소에 일치하는 고객 정보를 확인하지 못했어요.', [
          ['방문 주소 다시 입력', 'visitDirectAddress'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        visitList: choice('확인할 방문 접수를 선택해 주세요.', []),
        visitUnverified: {
          ...exception('서비스를 받으실 분의 정보와 일치하는 고객을 찾지 못했어요. 성함과 휴대폰 번호를 다시 확인해 주세요.', [
            ['휴대폰 다시 확인', '$retrySmsApplicant'], ['상담사 연결', '$handoff'], ...deferred
          ]), retryApplicant: 's1'
        },
        visitCustomerNotFound: exception('입력하신 성함과 제품 사용 주소로 서비스를 받으실 분을 확인하지 못했어요.', [
          ['성함과 주소 다시 입력', 'visitResolveCustomer'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        visitMultipleCustomers: choice('같은 연락처로 확인되는 고객이 여러 분이에요. 서비스를 받으실 분의 성함과 방문 주소를 추가로 확인해 주세요.', [
          ['성함과 주소로 다시 확인', 'visitResolveCustomer'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        visitResolveCustomer: lookup('서비스를 받으실 분의 성함과 제품 사용 주소를 알려 주세요.', ['name', 'address'], 'visitResolvedCustomer', '접수 확인'),
        visitResolvedCustomer: resolved('visitCustomerNotFound', [
          matchIdentity('$visitSingleCustomer', { 이름: userMatch, '휴대폰 번호': '^010-?0000-?0002$', 주소: addressMatch })
        ]),
        s4: result('담당 매니저가 방문 당일 오전 10시 전에 연락해 방문 시간을 조율해요. 방문일보다 먼저 연락받기를 원하세요?', [
          ['사전 연락 요청', 'visitCallbackNote'], ['일정 안내로 충분해요', 's7'],
          ['다른 접수 선택', '$visitResults'], ['AS 접수 내역 확인', '@13']
        ]),
        s5: { actions: [['사전 연락 요청', 'visitCallbackNote'], ['일정 안내로 충분해요', 's7']] },
        visitCallbackNote: { ...form('방문 전에 연락받기 편한 시간이나 담당 매니저가 알아야 할 사항을 입력해 주세요.', [{ ...field('요청 사항', '연락을 받기 편한 시간', '오전 9시 전에 연락 부탁드려요'), required: false }], 's6', '요청 내용 확인'), advanceOnSubmit: true },
        s6: { message: '담당 사업장에 전달할 사전 연락 요청을 확인했어요. 실제 전달과 연락 시간 확인은 운영 환경에서 진행돼요.',
          actions: [['상담 요청 안내', '$handoff'], ...deferred] },
        visitNotFound: exception('확인할 수 있는 방문 접수가 없어요. 접수 내역 또는 다시 방문 신청을 확인할 수 있어요.', [
          ['AS 접수 내역 확인', '@13'], ['새 방문 접수', '@12'], ['추가 문의', '$menu'], ['상담 종료', '$finish']
        ])
      }
    },
    35: {
      screens: {
        s1: { actions: [['이전설치', 's2'], ['필터 교체', 's2'], ['AS 점검', 'serviceAsProduct'], ['등록 제품 비용 확인', 'serviceOwnedIdentity']] },
        s2: { lookupOnSubmit: true, fields: ['product'], actions: [['제품 확인', 'serviceSaleType']] },
        s3: { message: '가정용 구독 정수기의 이전설치 비용 예시예요. 실제 금액은 계약과 설치 환경을 확인한 뒤 안내해요. 제품 운반은 별도로 준비해 주세요.', items: [
          { title: '적용 대상', detail: '가정용 구독 정수기 단독 설치' }, { title: '분리 기본비 예시', detail: '28,000원' }, { title: '재설치 기본비 예시', detail: '38,000원' }
        ], actions: [['이전설치 접수 안내', 's7'], ['조리수 밸브 비용 조건', 'serviceValvePricing'],
          ['서비스 비용 적용 기준 보기', 'servicePricing'], ['비용 안내로 마치기', '$finish']] },
        s4: { message: '필터 교체 비용은 모델별 필터와 구독·멤버십 적용 여부를 확인한 뒤 안내할 수 있어요.', items: [],
          actions: [['필터 교체 접수 안내', '@12'], ['필터 배송·자가교체 안내', '@29'], ['서비스 비용 확인 상담', '$handoff'], ['여기서 마치기', '$finish']] },
        s5: { message: 'AS 비용은 보증·계약 상태와 고장 원인에 따라 달라요. 부품이 필요한 경우 방문 점검 후 정확한 비용을 안내받을 수 있어요.', addActions: [['서비스 비용 적용 기준 보기', 'servicePricing']] },
        serviceSaleType: choice('제품의 판매 또는 이용 유형을 알려 주세요.', [
          ['구독 제품', 'serviceCostLookup'], ['멤버십·일시불 구매 제품', 'serviceCostUnconfirmed'], ['판매 유형을 모르겠어요', 'serviceCostUnconfirmed']
        ]),
        serviceAsProduct: lookup('점검 비용을 확인할 제품명이나 모델명을 입력해 주세요.', ['product'], 'serviceAsSaleType', '제품 확인'),
        serviceAsSaleType: result('등록 제품은 계약과 보증 상태를 확인한 뒤 적용 기준을 안내해요. 제품 자체 고장인지, 수리 비용이 발생하는지는 방문 점검에서 확인해요.', [
          ['등록 제품 비용 확인', 'serviceOwnedIdentity'], ['일시불 제품 보증 기준', 'serviceWarranty'],
          ['AS 접수 안내', '@12'], ['여기서 마치기', '$finish']
        ], [
          { title: '구독 이용 기간', detail: '제품 자체 고장은 무상 적용 가능' },
          { title: '일시불·단납', detail: '구매 후 1년 또는 제품별 하자보수기간 확인' },
          { title: '보증 예외', detail: '보증기간 종료, 고객 부주의나 외부 요인은 현장 확인 후 유상 가능' }
        ]),
        serviceActiveCoverage: result('구독 기간에 제품 자체의 고장이 발생하면 무상 수리가 적용될 수 있어요. 고객 부주의, 외부 요인과 일부 부품은 현장 확인 후 비용이 발생할 수 있어요.', [
          ['AS 접수 안내', '@12'], ['비용 안내로 마치기', '$finish']
        ], [{ title: '확인한 제품', detail: '직수 정수기 · WPU-1000' }, { title: '판매 유형', detail: '구독' }]),
        serviceValvePricing: result('가정용 구독 정수기와 조리수 밸브를 함께 설치할 때의 기존 기준표 참고 금액이에요. 적용 가능 여부와 실제 비용은 모델과 설치 환경을 확인한 뒤 안내할 수 있어요.', [
          ['재설치 절차 확인', '@9'], ['밸브만 설치하는 경우', 'serviceValveOnlyCost'], ['여기서 마치기', '$finish']
        ], [{ title: '가정용 구독 정수기와 조리수 밸브 재설치 예시', detail: '43,000원' }, { title: '분리 기본비 예시', detail: '28,000원' }]),
        serviceWarranty: result('일시불 구매 후 1년 이내에 제품 자체의 고장이 발생하면 무상 수리가 적용될 수 있어요. 단납 제품은 해당 제품의 하자보수기간을 따라요. 고객 부주의나 외부 요인으로 생긴 고장은 유상일 수 있어요.', [
          ['AS 접수 안내', '@12'], ['비용 안내로 마치기', '$finish']
        ]),
        serviceCostLookup: resolved('serviceCostUnconfirmed', [
          { target: '$costResult', fields: ['제품명 또는 모델명'], match: '^(직수\\s*정수기|정수기|WPU-1000)$' },
          { target: '$serviceCommercialCost', fields: ['제품명 또는 모델명'], match: '^업소용\\s*정수기$' },
          { target: '$serviceValveOnlyCost', fields: ['제품명 또는 모델명'], match: '^조리수\\s*밸브(?:\\s*단독)?$' }
        ]),
        serviceOwnedIdentity: auth('등록 제품에 적용되는 비용을 확인하려면 먼저 계약자나 제품 사용자의 휴대폰을 확인해 주세요.', 'serviceOwnedUser', 'serviceOwnedUnverified'),
        serviceOwnedUser: resolved('serviceOwnedUnverified', [knownCustomer('serviceOwnedLookup'), matchIdentity('serviceOwnedLookup', registeredProductUser),
          matchIdentity('serviceOwnedMultiple', { 이름: userMatch, '휴대폰 번호': '^010-?0000-?0002$' })]),
        serviceOwnedMultiple: { ...lookup('같은 연락처에 등록된 고객이 여러 분이에요. 제품을 사용하시는 분의 성함과 주소를 다시 알려 주세요.', [
          'name', 'address', 'product'
        ], 'serviceOwnedMultipleMatch', '등록 제품 확인') },
        serviceOwnedMultipleMatch: resolved('serviceOwnedMultipleNotFound', [
          matchIdentity('serviceOwnedKind', { 이름: userMatch, '휴대폰 번호': '^010-?0000-?0002$', '제품명 또는 모델명': '^(직수\\s*정수기|정수기|WPU-1000)$', 주소: addressMatch })
        ]),
        serviceOwnedLookup: lookup('제품명이나 모델명과 제품을 사용하는 주소를 입력해 주세요.', ['product', 'address'], 'serviceOwnedMatch', '등록 제품 확인'),
        serviceOwnedMatch: resolved('serviceOwnedNotFound', [
          matchIdentity('serviceOwnedKind', { '제품명 또는 모델명': '^(직수\\s*정수기|정수기|WPU-1000)$', 주소: addressMatch })
        ]),
        serviceOwnedKind: { ...choice('확인한 등록 제품에서 어떤 서비스 비용을 알아보실까요?', [
          ['이전설치', 's3'], ['필터 교체', 's4'], ['AS 점검', 'serviceActiveCoverage']
        ]), items: [{ title: '확인한 제품', detail: '직수 정수기 · WPU-1000' }, { title: '판매 유형', detail: '구독' }] },
        serviceOwnedUnverified: {
          ...exception('입력하신 신청자 정보와 일치하는 고객을 찾지 못했어요. 계약 정보 없이도 비용 적용 기준은 확인할 수 있어요.', [
            ['등록 제품 다시 확인', '$retrySmsApplicant'], ['서비스 비용 적용 기준 보기', 'servicePricing'], ['상담사 연결', '$handoff']
          ]), retryApplicant: 'serviceOwnedIdentity'
        },
        serviceOwnedNotFound: exception('입력하신 제품과 사용 주소에 등록된 제품을 확인하지 못했어요.', [
          ['제품·주소 다시 입력', 'serviceOwnedLookup'], ['서비스 비용 적용 기준 보기', 'servicePricing'], ['상담사 연결', '$handoff']
        ]),
        serviceOwnedMultipleNotFound: exception('입력하신 성함, 주소와 제품 정보로 등록 제품을 확인하지 못했어요.', [
          ['성함·주소·제품 다시 입력', 'serviceOwnedMultiple'], ['서비스 비용 적용 기준 보기', 'servicePricing'], ['상담사 연결', '$handoff']
        ]),
        serviceCommercialCost: result('기존 기준표에 나온 업소용 구독 정수기의 참고 금액이에요. 설치 환경이나 제품별 실제 비용은 접수할 때 확인해 주세요.', [
          ['이전설치 접수 안내', 's7'], ['상담사 연결', '$handoff'], ['여기서 마치기', '$finish']
        ], [{ title: '분리 기본비 예시', detail: '38,000원' }, { title: '재설치 기본비 예시', detail: '48,000원' }]),
        serviceValveOnlyCost: result('조리수 밸브만 설치하는 경우의 기존 기준표 참고 금액이에요. 설치 가능 여부와 실제 비용은 현장 조건을 확인한 뒤 안내할 수 있어요.', [
          ['이전설치 접수 안내', 's7'], ['상담사 연결', '$handoff'], ['여기서 마치기', '$finish']
        ], [{ title: '분리 기본비 예시', detail: '22,000원' }, { title: '재설치 기본비 예시', detail: '40,000원' }]),
        serviceCostUnconfirmed: result('비용은 모델, 판매 유형과 계약 상태에 따라 달라요. 정확한 금액은 해당 제품과 서비스 내역을 확인한 뒤 안내할 수 있어요.', [
          ['상담에서 비용 확인', '$handoff'], ['다른 제품 확인', 's2']
        ]),
        servicePricing: result('이전설치 비용은 제품과 판매유형, 계약 상태에 따라 달라요. AS는 보증 여부와 방문·수리 내용에 따라 달라요. 접수 시 적용 비용을 확인할 수 있어요.', [
          ['서비스 접수 안내', 's7'], ['비용 안내로 마치기', '$finish']
        ]),
        s7: { message: '분리와 재설치가 모두 필요한가요, 재설치만 필요한가요?', actions: [
          ['분리·재설치 함께 접수', '@8'], ['재설치만 접수', '@9'], ['접수하지 않고 마치기', '$finish']
        ] }
      }
    },
    36: {
      screens: {
        s1: { actions: [['제품 회수', 'returnIdentity'], ['제품 설치', 'installationPurpose']] },
        installationPurpose: choice('제품의 배송·설치 일정을 확인하거나 배송 정보를 변경할 수 있어요.', [
          ['배송·설치 일정 확인', '@16'], ['배송 정보 변경·설치마스터 요청', '@17'], ['뒤로', 's1']
        ]),
        returnIdentity: auth('제품 회수 일정은 계약자 본인 확인 후 안내할 수 있어요.', 'returnOwner', 'returnNotFound'),
        returnOwner: resolved('returnNotFound', [knownCustomer('s2')]),
        s2: { lookupOnSubmit: true, fields: [contractField], actions: [['회수 계약 조회', 'returnContractState']] },
        returnInquiry: choice('이 계약에서 무엇을 확인할까요?', [
          ['정산금 입금 여부', 'returnPaymentStatus'], ['회수일·기사 연락', 'returnPickupStatus']
        ]),
        s3: { actions: [['회수일도 확인', 'returnPickupStatus'], ['납부 방법 확인', '@4'], ['해약 정산 내역 확인', '@7'], ['여기서 마치기', '$finish']] },
        returnSettled: result('정산금 입금이 반영되어 해약 접수 상태로 확인돼요. 회수일도 확인하시겠어요?', [
          ['회수일도 확인', 'returnPickupStatus'], ['여기서 마치기', '$finish']
        ], [{ title: '해약 상태', detail: '해약 접수' }]),
        returnPendingPickup: result('해약 정산금이 입금 대기 중이라 회수일을 확인할 수 없어요.', [
          ['정산금 입금 상태 확인', 'returnPaymentStatus'], ['상담사 연결', '$handoff'], ['여기서 마치기', '$finish']
        ]),
        s4: { actions: pickupFollowupActions },
        s5: { actions: pickupFollowupActions },
        s6: { ...choice('예약 여유가 있는 날짜 중에서 희망 회수일을 선택해 주세요.', [
          ['회수 가능일 선택', '$date'], ['이 날짜로 요청', 's7'], ['뒤로', 's4']
        ], []), fields: [] },
        s7: { message: '희망 회수일을 확인했어요. 설치 담당자에게 추가로 전달할 내용이 있나요?',
          items: [{ title: '희망 회수일', detail: '[선택한 날짜]' }],
          actions: [['방문 담당자에게 전달', 'returnNote'], ['상담 요청 안내', '$handoff'], ['여기서 마치기', '$finish']] },
        s8: { message: '방문 담당자에게 전할 내용을 확인했어요. 실제 전달과 일정 변경 가능 여부는 운영 환경에서 확인해요.', items: [],
          actions: [['상담 요청 안내', '$handoff'], ...deferred] },
        returnContractState: resolved('returnContractNotFound', [
          { target: 'returnInquiry', fields: [contractField.label], match: '^(?:직수\\s*정수기(?:\\s*계약)?|SK-261125-03[5-8])$' }
        ]),
        returnPaymentStatus: resolved('returnSettled', [contractCase('s3', '261125-036')]),
        returnPickupStatus: resolved('s4', [contractCase('returnPendingPickup', '261125-036')]),
        returnNotFound: {
          ...exception('입력하신 신청자 정보로 회수 계약자를 확인할 수 없어요. 성함과 휴대폰 번호를 다시 알려 주세요.', [
            ['계약자 정보 다시 확인', '$retrySmsApplicant'], ['상담사 연결', '$handoff'], ...deferred
          ]), retryApplicant: 'returnIdentity'
        },
        returnContractNotFound: exception('입력하신 계약번호나 제품명으로 회수 일정을 확인할 수 없어요.', [
          ['회수 계약 다시 입력', 's2'], ['상담사 연결', '$handoff'], ...deferred
        ]),
        returnDateCheck: resolved('s6', [contractCase('returnToday', '261125-037'), contractCase('returnUnavailable', '261125-038')]),
        returnToday: handoff('회수 당일에는 여기서 날짜를 바꾸기 어려워요. 방문 담당자에게 요청을 전달할 수 있어요.', [
          ['방문 담당자에게 전달', 'returnNote'], ['현재 일정 유지', '$finish']
        ]),
        returnUnavailable: handoff('선택할 수 있는 회수 일정이 확인되지 않아요. 방문 담당자에게 요청을 전달할 수 있어요.', [
          ['방문 담당자에게 전달', 'returnNote'], ['현재 일정 유지', '$finish']
        ]),
        returnNote: { ...form('방문 담당자에게 확인할 내용을 입력해 주세요.', ['description'], 's8', '요청 내용 확인'), advanceOnSubmit: true }
      }
    }
  });
})();
