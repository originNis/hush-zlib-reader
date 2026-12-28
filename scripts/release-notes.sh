#!/usr/bin/env bash
set -euo pipefail

tag=$1
repo="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
base="$repo/releases/download/$tag"
win="HushZlibReader-${tag#v}-windows-x64.exe"
mac="HushZlibReader-${tag#v}-macos-universal.dmg"
(
  cd installers
  test -s "$win" && test -s "$mac" || exit 1
  sha256sum "$win" "$mac" > SHA256SUMS.txt
)

cat <<EOF_NOTES
## 下载与安装 · Downloads

| 系统 | 处理器 | 安装包 |
| --- | --- | --- |
| Windows | Intel / AMD 64 位 | [下载 EXE]($base/$win) |
| macOS | Apple 芯片及 Intel | [下载通用 DMG]($base/$mac) |

Windows 双击安装程序。macOS 打开磁盘映像，将应用拖入「应用程序」。

本次构建未使用开发者证书签名，macOS 版未经 Apple 公证。系统可能提示无法验证开发者。请核对下载来源和 [SHA-256 校验值]($base/SHA256SUMS.txt)。

[使用说明]($repo/blob/$tag/README.md) · [English guide]($repo/blob/$tag/README.en.md)

## 本次更新 · Changes

EOF_NOTES

previous=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude "$tag" "$GITHUB_SHA" 2>/dev/null || true)
range=$GITHUB_SHA
if [[ -n "$previous" ]]; then
  range="$previous..$GITHUB_SHA"
fi
if [[ -n "$previous" && "$(git rev-parse "$previous^{commit}")" == "$GITHUB_SHA" ]]; then
  echo "重新打包，与 $previous 使用相同的源代码。"
else
  git log --first-parent -20 --format="- %s ([%h]($repo/commit/%H))" "$range"
fi
if [[ -n "$previous" ]]; then
  printf '\n[完整变更 · %s → %s](%s/compare/%s...%s)\n' "$previous" "$tag" "$repo" "$previous" "$tag"
else
  printf '\n[完整提交记录](%s/commits/%s)\n' "$repo" "$tag"
fi
