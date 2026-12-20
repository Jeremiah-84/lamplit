# Copy notes: 램플릿 (Lamplit)

## Fact sheet
What it is: 신경과 전문의가 쓰고 감수하는 약·의료 정보 사이트.
Category: 약·의료 정보 (노인·보호자·의사)
For whom: 진료실에서 설명을 들은 노인 환자와 보호자, 외래 의사  Not for: 개별 진료 상담을 원하는 사람
Instead today: 자녀에게 전화, 약국 재방문, 광고성 블로그 검색
True difference: 실명 신경과 전문의(김경우)가 감수, 식약처·심평원 원문 근거, 큰 글씨
Numbers: 설명 카드 25개 (cards.json), 약의 역사 38개 약 (history.json)
People: 신경과 전문의 김경우
Odd true details: 이름은 시편 119:105 "내 발에 등"에서 옴; 종이 카드·QR 없이 말로 안내
Offer: 무료, 로그인 없음. 한 가지 행동: 설명 카드 찾기
Products: 설명 카드, 약 사전, 약의 역사, 내약노트, 의료진 도구
Assumed: none

Asks:
- 설명 카드 찾기 -> #hero : go
- 약의 역사 보기 -> #story : show
- 부모님 휴대폰에 넣기 -> #family : show
- 의료진 도구 보기 -> #pro : go

## Six questions, answered from the brief
1. Who switched to them from what, and why? 진료실 설명을 집에서 다시 보고 싶은 환자 (기획서)
2. The one number they would bet the business on? 주간 재방문률
3. The objection buyers raise most? 인터넷 의료 정보는 믿기 어렵다
4. What are they bad at, or not for? 개별 상담, 진단
5. A strange true detail of how they work? 의사가 카드 이름을 말로 알려 준다
6. Three real customer messages? not in the brief

## Story
Shape: question-first — 첫 질문 "진료실에서 카드 이름을 들으셨나요?"가 방문 이유 그 자체
Thread: 진료실에서 들은 카드 이름
Turn: #story | picture | 약 하나가 점 하나로 쌓인 시간 | axis: 오늘의 약 → 200년의 약
Bookend: 닫는 칸은 감수자와 근거를 다시 보여 주고, 만든 사람으로 이어진다
Spine:
- H1: 약과 의료 정보의 바로 다음 한 걸음을 비추다 | beat: offer | section: #hero
- 무엇을 하시겠어요? | beat: paths | section: #paths | joins the previous by: so
- 진료실에서 들은 설명을 다시 | beat: cards | section: #cards | joins the previous by: then
- 오늘의 약 이야기 | beat: story | section: #story | joins the previous by: then
- 부모님 휴대폰에 램플릿 넣어 드리기 | beat: family | section: #family | joins the previous by: so
- 신경과 전문의의 건강노트 | beat: more | section: #more | joins the previous by: then
- 의료진이신가요? | beat: pro | section: #pro | joins the previous by: but
- Close: 누가 확인했는지 보이는 정보 | beat: proof | section: #close

## Voice card
Register: 2 plain — 노인이 소리 내어 읽어도 쉬운 말
Hero form: 1 statement — 사용자가 정한 슬로건 그대로 (앞 구절 "바쁜 진료실과 집 사이,"는 h1 바로 위 한 줄)
Admission: 개별 진료 상담은 하지 않습니다
Enemy: 출처 없는 광고성 건강 정보
Customer words: "이 약 먹고 어지러운데 부작용인가요?"
Pairs: 쉬운, 가볍지 않은; 확실한, 겁주지 않는
Person: "you" for what the buyer gets, "we" for the work
Humour: never
House words: 설명 카드, 찾기, 내 약, 나누기, 의료진
Never: 겁주는 말, 지어낸 숫자, 과장
Five seconds: 의사가 감수한 약·의료 정보를 큰 글씨로 보는 곳

## Draft
H1: 약과 의료 정보의 바로 다음 한 걸음을 비추다
Lead: 신경과 전문의가 직접 쓰고 감수합니다. 로그인 없이 바로 쓰세요.
Button: 설명 카드 찾기
H2: 무엇을 하시겠어요?
H2: 진료실에서 들은 설명을 다시
H2: 오늘의 약 이야기
H2: 부모님 휴대폰에 램플릿 넣어 드리기
H2: 신경과 전문의의 건강노트
H2: 의료진이신가요?
H2: 누가 확인했는지 보이는 정보
Button: 설명 카드 찾기
Error: 맞는 카드가 없어요
Sent: 없음
Footer: 운영 노트랩(NoteLab) · 감수 신경과 전문의 김경우

Signature: #story | 약 하나가 점 하나로 쌓인 200년 타임라인이 스크롤에 맞춰 천천히 떠오른다 | 실제 타임라인 화면, 96px 패럴랙스, 움직임 줄이기 설정에서는 정지

## Client must supply
- [NEED: 오류 알리기 창구 이메일]
