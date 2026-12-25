#!/usr/bin/env bash
# Compare to the previous completed Pages run. GitHub can coalesce queued pushes.
set -euo pipefail
mode=server
if [[ "$GITHUB_EVENT_NAME" == push ]]; then
  last="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/static.yml/runs?branch=main&status=completed&per_page=1" --jq '.workflow_runs[0] | [.conclusion,.head_sha] | @tsv')"
  read -r result base <<<"$last" || true
  if [[ "$result" == success && "$base" =~ ^[a-f0-9]{40}$ ]]; then
    if git cat-file -e "$base^{commit}" 2>/dev/null || git fetch --no-tags --depth=1 origin "$base"; then
      files="$(git diff --no-renames --name-only "$base" HEAD -- odd/ packages/odd-chainmail-rules/ graycloak-adnd/firebase.json graycloak-adnd/.firebaserc .github/odd/ .github/workflows/static.yml .github/workflows/odd-expedition.yml)"
      mode=skip
      if [[ -n "$files" ]]; then
        mode=client
        if grep -Eq '^(odd/functions/|packages/odd-chainmail-rules/|graycloak-adnd/|\.github/)' <<<"$files"; then
          mode=server
        fi
      fi
    fi
  fi
fi
echo "ODD deployment mode = $mode"
echo "mode=$mode" >> "$GITHUB_OUTPUT"
