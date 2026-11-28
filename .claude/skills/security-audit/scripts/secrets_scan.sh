#!/usr/bin/env bash
# Поиск секретов в отслеживаемых файлах и в истории git. Значения маскируются.
# Если установлен gitleaks — используется он (точнее); иначе — набор регулярных выражений.
# Запуск из корня репозитория: bash .claude/skills/security-audit/scripts/secrets_scan.sh
set -u
cd "$(git rev-parse --show-toplevel)" || exit 1

# Маскирует длинные токенообразные строки (≥20 символов без '/' и '.'), пути файлов и имена переменных не трогает.
mask() { sed -E 's/([A-Za-z0-9_+=-]{4})[A-Za-z0-9_+=-]{16,}/\1…/g'; }

if command -v gitleaks >/dev/null 2>&1; then
  echo "=== gitleaks (дерево + история) ==="
  gitleaks detect --redact --no-banner -v 2>&1 | tail -n 80
  exit 0
fi

PAT='(bot[0-9]{8,10}:[A-Za-z0-9_-]{35}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9]{32,}|xox[baprs]-[A-Za-z0-9-]{10,}|postgres(ql)?://[^:@/ ]+:[^@/ ]{6,}@|redis://:[^@ ]{6,}@|(SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY|ACCESS_KEY)[A-Z_]*[ ]*[=:][ ]*["'"'"']?[A-Za-z0-9_/+=\-]{16,})'
EXCL=':(exclude)*.lock :(exclude)package-lock.json :(exclude)node_modules :(exclude)*.example :(exclude)*.md'

echo "=== Отслеживаемые файлы, похожие на env/ключи ==="
git ls-files | grep -Ei '(^|/)\.env($|\.)|\.pem$|\.key$|id_rsa|credentials|\.p12$' | grep -v '\.example$' || echo "  нет"

echo
echo "=== Совпадения в рабочем дереве (значения замаскированы) ==="
git grep -nIE "$PAT" -- . $EXCL 2>/dev/null | mask | head -n 60 || true

echo
echo "=== История git: коммиты, где добавлялись похожие строки ==="
git log --all -p -G "$PAT" --pretty='format:--- %h %ad %s' --date=short -- . $EXCL 2>/dev/null \
  | grep -E '^--- |^\+' | grep -E "^--- |$PAT" | mask | head -n 80

echo
echo "=== .env в .gitignore и .dockerignore ==="
for f in .gitignore .dockerignore backend/.dockerignore web/.dockerignore; do
  [ -f "$f" ] && echo "  $f: $(grep -cE '^\.?env|\.env' "$f") правил(а) про .env" || echo "  $f: нет файла"
done

echo
echo "Совпадение ≠ утечка: проверить, не тестовое/примерное ли значение. Живой секрет — отозвать и перевыпустить."
