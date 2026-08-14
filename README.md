# 방콕 쇼핑리스트

사용자 이름별로 개별 저장되는 쇼핑 체크리스트. 어느 기기에서 접속해도 같은 이름이면 같은 목록이 보입니다.

## 구조

- `client/` — 정적 프론트엔드 (Vercel 배포). `index.html`(이름 입력) → `list.html?user=이름`
- `server/` — Express API (Render 배포). Supabase Postgres에 항목 저장.

## 로컬 실행

```bash
cd server
cp .env.example .env   # SUPABASE_URL, SUPABASE_SERVICE_KEY 채우기
npm install
npm start
```

프론트는 정적 파일이라 `client/index.html`을 브라우저로 열거나 아무 정적 서버로 서빙하면 됩니다.
로컬 백엔드를 쓰려면 `client/config.js`의 `API_BASE`를 `http://localhost:3001`로 바꾸세요.

## Supabase 테이블

`server/schema.sql`을 Supabase SQL Editor에서 실행하세요.

## 배포

- **Render**: 이 repo를 연결하고 `render.yaml` 블루프린트 사용 (또는 수동으로 `server/`를 루트 디렉터리로 지정). 환경변수 `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` 설정 필요.
- **Vercel**: 이 repo를 연결하고 루트 디렉터리를 `client/`로 지정 (빌드 명령 없음, 정적 배포).
