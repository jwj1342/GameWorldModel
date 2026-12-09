#!/bin/bash
# Isaac Sim 在 Vulcan 上的环境：走 Apptainer 容器，集群上没有 Isaac 的模块。
#   source scripts/setup_isaac_env.sh
# 镜像和它的缓存都在主仓库的 work/isaac/ 下。容器里的 /root、Kit 的缓存目录都绑到这里，不往 $HOME 写。
# 容器启动要接受 NVIDIA Omniverse 的许可协议（ACCEPT_EULA=Y），2026-11-29 已由项目负责人确认接受。
# 没有设 PRIVACY_CONSENT，也就是不参加数据收集。
module --force purge
module load StdEnv/2023 apptainer/1.3.5
export ISAAC_VERSION=6.2.0
export ISAAC_DIR=/scratch/$USER/research/GameWorldModel/work/isaac
export ISAAC_SIF=$ISAAC_DIR/isaac-sim_$ISAAC_VERSION.sif
export APPTAINER_CACHEDIR=$ISAAC_DIR/apptainer_cache
mkdir -p $ISAAC_DIR/home $ISAAC_DIR/cache/hub $ISAAC_DIR/cache/kit $ISAAC_DIR/cache/kit-data $APPTAINER_CACHEDIR

# isaac_python 脚本 [参数...]：在容器里用 Isaac 自带的 Python 无头跑一个脚本。
# 带超时（默认 15 分钟，ISAAC_TIMEOUT 改）：探针里出现过进程停住不往下走的情况，不能让它把整个作业的时间耗光。
isaac_python() {
  timeout ${ISAAC_TIMEOUT:-900} apptainer exec --nv --env "ACCEPT_EULA=Y" \
    --home "$ISAAC_DIR/home:/root" \
    --bind "$ISAAC_DIR/cache/hub:/var/cache/hub" \
    --bind "$ISAAC_DIR/cache/kit:/isaac-sim/kit/cache" \
    --bind "$ISAAC_DIR/cache/kit-data:/isaac-sim/kit/data" \
    --bind "/scratch/$USER/research/GameWorldModel" \
    "$ISAAC_SIF" /isaac-sim/python.sh -u "$@"
}
