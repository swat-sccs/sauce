#!/usr/bin/env bash

set -e

echo "Deploying Stack"
docker compose -f docker-compose.yml -f docker-compose.override.yml build
docker stack deploy -c docker-compose.yml -c docker-compose.override.yml sauce
# images are rebuilt under the same local tags, so force the services to pick up the new builds
docker service update --force sauce_sauce
docker service update --force sauce_sauce_bot
