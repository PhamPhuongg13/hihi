#!/bin/sh
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export PATH="$DIR/.node/bin:$PATH"
exec node "$DIR/tra-cuu-diem-server.js"
