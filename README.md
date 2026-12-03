# SK매직 상담 챗봇

SK매직의 50개 상담 시나리오 계획을 바탕으로 개인·개인사업자 고객 업무를 체험하는 로컬 챗봇입니다. 왼쪽 상담 메뉴에서 업무를 선택하거나 하단 메시지 입력창에 문의를 입력할 수 있습니다.

업무는 입력한 계약·주문 정보에 맞춰 진행됩니다. 값 채우기 버튼으로 테스트 데이터를 입력할 수 있습니다. 휴대폰 확인 단계에서는 채팅의 인증 문자에서 해당 요청의 인증번호를 확인할 수 있습니다.

[전체 50개 시나리오 열기](https://giry02.github.io/skmagic/) · [Draw.io 설계 기반 2~4차 열기](https://giry02.github.io/skmagic/drawio.html)

| 차수 | 공개판 | 실행용 HTML | 업무 수 |
| --- | --- | --- | ---: |
| 1차 | [브라우저에서 열기](https://giry02.github.io/skmagic/phase-1.html) | [phase-1.html](phase-1.html) | 17 |
| 2차 | [브라우저에서 열기](https://giry02.github.io/skmagic/phase-2.html) | [phase-2.html](phase-2.html) | 11 |
| 3차 | [브라우저에서 열기](https://giry02.github.io/skmagic/phase-3.html) | [phase-3.html](phase-3.html) | 18 |
| 4차 | [브라우저에서 열기](https://giry02.github.io/skmagic/phase-4.html) | [phase-4.html](phase-4.html) | 4 |

상담 메뉴는 1차부터 4차까지 구분하며, 업무명·번호·상담코드로 검색할 수 있습니다. 첫 화면과 초기화 직후에는 1차 목록이 펼쳐집니다. 차수 버튼은 업무 목록 위에 고정되며, 버튼을 누르면 해당 차수의 첫 업무로 이동합니다. 좁은 화면에서는 업무를 고르면 메뉴가 닫히고 대화창이 나타납니다. 같은 대화에서는 확인한 고객의 본인확인을 재사용하고 거래 승인과 전자서명은 해당 단계에서 요청합니다. 상단의 원형 화살표를 누르면 메인 화면으로 돌아가고 본인확인이 초기화됩니다.

제품, 계약, 주문, 예약일, 문서와 발송 방법은 대화 안에서 선택합니다. 고장 상담에서는 제품을 고른 뒤 증상을 대·중·소분류로 선택하거나 메시지 입력창에 직접 입력할 수 있습니다.

## 실행

Node.js 22 이상에서 `node server.cjs`를 실행한 뒤 [로컬 챗봇](http://127.0.0.1:4328/)을 엽니다. AI 답변은 로컬 Ollama에서 실행합니다.

```sh
ollama pull qwen3:4b-instruct-2507-q4_K_M
node server.cjs
```

Ollama는 기본 주소 `http://127.0.0.1:11434/`에서 실행해야 합니다. 다른 로컬 주소나 설치된 모델을 사용할 때는 `SKMAGIC_OLLAMA_URL`과 `SKMAGIC_OLLAMA_MODEL`로 지정합니다. `index.html`을 파일로 열면 예시 상담을 오프라인으로 실행할 수 있습니다.

차수별 HTML은 파일을 직접 열거나 로컬 서버의 `/phase-1.html`부터 `/phase-4.html` 주소로 접속할 수 있어요. 메뉴와 검색은 해당 차수의 업무를 표시하고, 진행 중인 대화에서 연결된 업무와 공통 절차를 계속 이용할 수 있어요. 4차의 50번 구독 체결 심사는 운영 검토 화면으로 열려요. 기존 서버와 나란히 실행할 때는 `SKMAGIC_PORT`로 포트를 지정합니다.

인증, 납부, 발송 및 상담사 연결은 예시 데이터를 사용하는 시연입니다. 실제 안내 조건은 제휴카드 상세 링크의 카드사 페이지에서 확인할 수 있습니다.

## 화면과 상담 흐름 수정

화면과 상담 로직은 `src/`에서 수정합니다. `node build.cjs`는 전체판 `index.html`을 갱신합니다. 차수별 파일은 `node build.cjs --phase 1`부터 `node build.cjs --phase 4`로 각각 갱신합니다. 기존 `--phase-one`은 1차를 지정하는 별칭으로 사용할 수 있어요. `node build.cjs --standalone <파일경로>`는 브라우저에서 서버 없이 실행하는 전체 공개용 HTML을 만듭니다.

Draw.io의 2~4차 설계를 실행하려면 `node build.cjs --drawio`로 `drawio.html`을 생성합니다. 이 파일을 브라우저에서 열거나 로컬 서버의 `/drawio.html`을 엽니다. 출력 파일을 정하려면 `node build.cjs --drawio <파일경로>`를 사용합니다.

고객 범위, 인증 및 업무 조회의 회귀 검사는 `node --test tests/workflows.cjs`로 실행합니다.

업무별 검증 범위와 반영 사항은 [교차검증 결과](docs/verification.md)에 정리했습니다.
