# lamplit.kr

램플릿 사이트 뼈대 (사업기획서 v2 기준: 찾기 · 내 약 · 나누기 + 의료진 영역).

- 페이지는 `tools/build.py`가 만듭니다. 공통 머리·꼬리, 메뉴, 문구를 고칠 때는 이 파일을 고치고 `python3 tools/build.py`를 실행하세요.
- 설명 카드 목록: `tools/cards.json` (짧은 이름·제목·요지·분야. 카드 번호는 쓰지 않음 — 주소는 slug).
- 카드 본문: 감수가 끝난 카드는 `cards/<slug>/body.html`에 본문 HTML을 넣고 다시 빌드하면 '감수 중' 자리가 본문으로 바뀝니다. (`cards.json`에 `"reviewed": "2027-01-05"`처럼 날짜를 넣으면 출처 상자에 표시)
- 문단 나누기: 짧은 소개 글(`.lead`)·안내 상자·카드 본문은 빌드할 때 문장마다 줄을 나눕니다(PC만, `split_lines`). 그 밖의 긴 글은 한 문단 1~3문장으로 직접 나눠 쓰세요.
- 관련 유튜브 쇼츠: `tools/shorts.json`에 영상 번호·제목·한 줄 소개·표지 파일(`assets/shorts/`, 9:16)·카드 slug를 넣고 다시 빌드하면 그 카드 아래에 링크 상자가 붙습니다.
- 감수자 실명은 `tools/build.py`의 `REVIEWER`에 넣습니다.
- 기존 도구(약 사전, 내약노트, 급여체크 등)는 `jeremiah-84.github.io/drug-adr/` 주소 그대로 링크만 합니다.
- AI 배우기(`/ai/`, `/ai/pro/`) 글은 `tools/ai.py`에 있습니다. 앱 메뉴 이름이 바뀌면 글과 `CHECKED` 날짜를 함께 고치세요.
- 공개 페이지를 새로 만들었거나 다시 빌드했다면 `python3 scripts/seo.py`도 실행하세요(사이트맵·검색 메타).
