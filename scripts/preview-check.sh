#!/bin/zsh
# main 에 합치기 전에: Vercel 미리보기 배포를 만들고, 그 "배포된 런타임"에서 API·화면 시험을 돌린다.
#
#   scripts/preview-check.sh            → 지금 브랜치를 미리보기로 올리고 시험
#   scripts/preview-check.sh <주소>     → 이미 있는 미리보기 주소로 시험만
#
# 왜: 로컬 next start·e2e 는 통과했는데 Vercel 런타임에서만 죽는 일이 있었다(2026-12-08 firebase-admin 14,
# ERR_REQUIRE_ESM → 운영 API 500). 의존성·서버 코드를 바꿨으면 push 전에 이걸 돌린다. 운영은 건드리지 않는다.
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"   # firebase-admin 14 는 Node 22 이상
cd "$(dirname "$0")/.."
SCOPE=chatgptkrguide

url="${1:-}"
if [[ -z "$url" ]]; then
  vercel pull --yes --environment=preview --scope $SCOPE >/dev/null
  vercel build --scope $SCOPE >/dev/null
  # 미리보기 환경에는 Firebase 키가 없다 — 이 배포 하나에만 로컬 키를 실어 보낸다(값은 출력하지 않음).
  url=$(node --env-file=.env.local -e '
    const { execFileSync } = require("child_process")
    const out = execFileSync("vercel", ["deploy", "--prebuilt", "--scope", process.argv[1],
      "-e", "FIREBASE_SERVICE_ACCOUNT_KEY=" + process.env.FIREBASE_SERVICE_ACCOUNT_KEY],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    console.log(out.trim().split("\n").pop())' $SCOPE)
fi
echo "미리보기: $url"

project=$(node -p 'require("./.vercel/project.json").projectId')
export VERCEL_AUTOMATION_BYPASS_SECRET=$(vercel api "/v9/projects/$project" --scope $SCOPE 2>/dev/null |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s).protectionBypass||{};const k=Object.keys(b).find(k=>b[k].scope==="automation-bypass");process.stdout.write(k||"")})')
[[ -n "$VERCEL_AUTOMATION_BYPASS_SECRET" ]] || { echo "자동화 우회 값이 없다 — Vercel 프로젝트 설정 > Deployment Protection 에서 만든다"; exit 1; }

PLAYWRIGHT_BASE_URL="$url" npx playwright test
