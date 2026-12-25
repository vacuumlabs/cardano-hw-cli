#!/bin/bash
# This script can be run from linux and executable should be runnable on windows

cd ${0%/*}
cd ..

CARDANO_HW_CLI_PACKAGE_VERSION=$(cat package.json | grep version | head -1 | awk -F: '{ print $2 }' | sed 's/[", ]//g')

# Remove old build
rm -R build/windows 2> /dev/null

# Prepare directories
mkdir ./build/windows
mkdir ./build/windows/cardano-hw-cli

# Build executable
#
# V8 bytecode generated on Linux or macOS is rejected by the win-x64 node
# binary at startup ("V8 rejected the bytecode cache ... mismatched
# host/target V8"), so a cross-built executable crashes on every invocation.
# The v1.20.0 windows-x64 release artifact, built in CI on Linux, is affected.
# Same bug class as the linux-arm64 cross-build (see issue #194). Fall back to
# --no-bytecode unless building on Windows; native Windows builds keep
# bytecode packaging.
./scripts/prepare-pkg-native-deps.sh
HOST_OS="$(uname -s)"
PKG_EXTRA_OPTS=()
case "${HOST_OS}" in
  MINGW* | MSYS* | CYGWIN*) ;;
  *)
    echo "Cross-building windows-x64 on ${HOST_OS}: disabling bytecode to keep the snapshot loadable"
    PKG_EXTRA_OPTS=(--no-bytecode --public-packages '*' --public)
    ;;
esac
yarn pkg ./dist/index.js -o ./build/windows/cardano-hw-cli/cardano-hw-cli -c package.json -t node22-win-x64 --options "no-warnings=ExperimentalWarning" "${PKG_EXTRA_OPTS[@]}"

# Copy dependencies
cp -R ./build/dependencies/windows/* ./build/windows/cardano-hw-cli/

# Archive
cd ./build/windows
zip -r ./cardano-hw-cli-${CARDANO_HW_CLI_PACKAGE_VERSION}_windows-x64.zip ./
cd ../..
