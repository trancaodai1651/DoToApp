#!/usr/bin/env bash
# In SOURCE.txt (nguồn tương ứng AGPL-3.0) cho bản build DoTo Slicer. Dùng biến môi trường của workflow
# build-slicer.yml: BAMBU_REPO, BAMBU_TAG, BAMBU_COMMIT, DOTO_SLICER_TAG, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_SERVER_URL.
set -euo pipefail
server="${GITHUB_SERVER_URL:-https://github.com}"
cat <<EOT
DoTo Slicer ${DOTO_SLICER_TAG:-dev} — bản sửa đổi của Bambu Studio (Bambu Lab), phân phối theo GNU AGPL-3.0.

Thành phần:
  - Bambu Studio ${BAMBU_TAG} (${BAMBU_REPO}@${BAMBU_COMMIT}) — AGPL-3.0, xem LICENSE-BambuStudio.txt
  - Profile Flashforge Creator 5 / 5 Pro: OrcaSlicer PR #13259 @ ab0540662ccfa497413e9e65eb13ea770b318cc4 — AGPL-3.0
  - Profile Snapmaker U1: OrcaSlicer main @ e20db290c41acd72df61a58591706f24c2b05640 — AGPL-3.0
    (cả hai: xem LICENSE-OrcaSlicer-profiles.txt)
  - Sửa đổi của DoToApp: ${GITHUB_REPOSITORY:-trancaodai1651/DoToApp}@${GITHUB_SHA:-?}, thư mục engines/slicing/
    (patch mã nguồn, icon, script cài profile, workflow build).

Mã nguồn tương ứng:
  - Tệp DoTo-Slicer-${DOTO_SLICER_TAG:-dev}-source.tar.gz trong cùng GitHub Release.
  - ${server}/${BAMBU_REPO}/tree/${BAMBU_COMMIT}
  - ${server}/${GITHUB_REPOSITORY:-trancaodai1651/DoToApp}/tree/${GITHUB_SHA:-main}/engines/slicing

Không kèm và không tải plugin mạng độc quyền của Bambu Lab (bambu_networking / BambuSource).
EOT
