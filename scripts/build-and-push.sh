#!/usr/bin/env bash
#
# Build an Arrmada image for your Proxmox host's architecture and push it to a registry, so the
# deploy/portainer-stack.yml can pull it. Proxmox on typical x86 hardware is linux/amd64.
#
# Requires docker buildx (cross-arch build). On Colima/macOS install it once with:
#   brew install docker-buildx
#   mkdir -p ~/.docker/cli-plugins
#   ln -sfn "$(brew --prefix)/opt/docker-buildx/bin/docker-buildx" ~/.docker/cli-plugins/docker-buildx
#
# Log in to your registry first (once):
#   GitHub:    echo "$GHCR_TOKEN" | docker login ghcr.io -u OWNER --password-stdin
#   Docker Hub: docker login
#
# Then run from the repo root:
#   IMAGE=ghcr.io/OWNER/arrmada:latest ./scripts/build-and-push.sh
#
set -euo pipefail

IMAGE="${IMAGE:?Set IMAGE, e.g. IMAGE=ghcr.io/OWNER/arrmada:latest}"
PLATFORMS="${PLATFORMS:-linux/amd64}"   # set to "linux/amd64,linux/arm64" for a multi-arch image

cd "$(dirname "$0")/.."

if ! docker buildx version >/dev/null 2>&1; then
  echo "docker buildx not found — see the install note at the top of this script." >&2
  exit 1
fi

docker buildx inspect arrmada-builder >/dev/null 2>&1 || docker buildx create --name arrmada-builder >/dev/null
docker buildx use arrmada-builder

echo "Building $IMAGE for $PLATFORMS and pushing…"
docker buildx build --platform "$PLATFORMS" -t "$IMAGE" --push .
echo "Done. Set ARRMADA_IMAGE=$IMAGE in your Portainer stack."
