#!/bin/bash
# stage_isaac_image.sh — 在登录节点把 Isaac Sim 镜像的各层下载成一个本地 OCI 目录。只下载，不解包、不打包。
#
# 计算节点的代理不放行 nvcr.io（2026-11-29 实测返回 Forbidden），而把镜像打成 SIF 很吃 CPU，不能在登录节点做，
# 所以拆成两步：
#   登录节点： bash scripts/stage_isaac_image.sh
#   计算节点： sbatch jobs/isaac_build.sh        （从本地 OCI 目录打包，不联网）
set -euo pipefail
cd /scratch/$USER/research/GameWorldModel
source scripts/setup_isaac_env.sh
REPO=nvidia/isaac-sim
OCI=$ISAAC_DIR/oci
ACCEPT='Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json'
mkdir -p $OCI/blobs/sha256

# 令牌几分钟就过期，每个请求现取一个
fetch() {   # fetch <registry path> <输出文件>
  local token
  token=$(curl -sS --fail "https://nvcr.io/proxy_auth?scope=repository:$REPO:pull" | jq -r .token)
  curl -sSL --fail -H "Authorization: Bearer $token" -H "$ACCEPT" -o "$2.part" "https://nvcr.io/v2/$REPO/$1"
  mv "$2.part" "$2"
}
export -f fetch; export REPO OCI ACCEPT

fetch manifests/$ISAAC_VERSION $OCI/remote_index.json
DIGEST=$(jq -r '.manifests[] | select(.platform.architecture == "amd64") | .digest' $OCI/remote_index.json)
MANIFEST=$OCI/blobs/sha256/${DIGEST#sha256:}
fetch manifests/$DIGEST $MANIFEST
jq -r '"layers \(.layers | length)  total \(([.layers[].size] | add) / 1e9 | . * 10 | round / 10) GB  manifest type \(.mediaType)  layer type \(.layers[0].mediaType)"' $MANIFEST

# 已经下完的层跳过，断了可以重跑
jq -r '.config.digest, .layers[].digest' $MANIFEST | while read -r d; do [ -f $OCI/blobs/sha256/${d#sha256:} ] || echo $d; done \
  | xargs -r -P 4 -I{} bash -c 'd={}; fetch blobs/$d $OCI/blobs/sha256/${d#sha256:}; echo "done $d"'

# 仓库给的是 Docker 格式的清单，apptainer 从本地 OCI 目录打包时只认 OCI 格式。各层和配置的内容两种格式通用，
# 只需要把清单里的类型名换掉；换完清单的摘要变了，所以另存一份，索引指向新的这份。
jq -c '.mediaType = "application/vnd.oci.image.manifest.v1+json"
       | .config.mediaType = "application/vnd.oci.image.config.v1+json"
       | .layers |= map(.mediaType = "application/vnd.oci.image.layer.v1.tar+gzip")' $MANIFEST > $OCI/manifest.oci.json
CONVERTED=$(sha256sum $OCI/manifest.oci.json | cut -d' ' -f1)
mv $OCI/manifest.oci.json $OCI/blobs/sha256/$CONVERTED

echo '{"imageLayoutVersion":"1.0.0"}' > $OCI/oci-layout
jq -n --arg d sha256:$CONVERTED --argjson s $(stat -c %s $OCI/blobs/sha256/$CONVERTED) --arg t $ISAAC_VERSION \
  '{schemaVersion: 2, manifests: [{mediaType: "application/vnd.oci.image.manifest.v1+json", digest: $d, size: $s, annotations: {"org.opencontainers.image.ref.name": $t}}]}' > $OCI/index.json
du -sh $OCI
