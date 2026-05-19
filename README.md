# GFU Hub Desktop

GFutures 사내 통합 런처 데스크톱 앱

## 개발 실행

```bash
npm install
npm run dev
```

## 빌드 (설치 파일 생성만, 배포 안 함)

```bash
# Windows .exe 만 빌드
npm run build:win

# Mac .dmg 만 빌드
npm run build:mac

# 둘 다 빌드
npm run build:all
```

→ `dist/` 폴더에 설치 파일 생성됨

## 업데이트 배포 (자동 업데이트 포함)

```bash
# 1. package.json의 "version" 올리기 (예: 1.0.0 → 1.1.0)
# 2. GH_TOKEN 환경변수 설정
# 3. 아래 명령 실행

$env:GH_TOKEN="ghp_xxxxxxxx"  # PowerShell
npm run release
```

→ GitHub Releases에 자동 업로드  
→ 직원들 앱이 다음 실행 시 자동 감지 후 업데이트

## 초기 설정

1. `package.json`의 `build.publish.owner` 를 본인 GitHub 유저명으로 변경
2. `main.js`의 `APP_URL` 을 실제 Vercel URL로 변경
3. `build/` 폴더에 아이콘 파일 추가
   - `icon.ico` (Windows, 256x256)
   - `icon.icns` (Mac, 512x512)

## 아이콘 변환

PNG → ICO/ICNS 변환: https://icoconvert.com (무료)

## 첫 배포 후 직원 배포 방법

1. `npm run release` 실행
2. GitHub Releases 페이지에서 `.exe` / `.dmg` 파일 직원에게 공유
3. 이후 업데이트는 자동 (직원이 앱 실행 시 백그라운드 다운로드 후 알림)
