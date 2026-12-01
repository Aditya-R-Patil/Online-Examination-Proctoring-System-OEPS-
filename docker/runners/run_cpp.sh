#!/bin/sh
# C++ execution runner
# Stage: compile or run
# $1: mode ("compile" or "run")
# $2: source filename (e.g. Solution.cpp) or binary name (e.g. Solution.out)
# $3: input filename (optional)
# $4: output limit in bytes

MODE="$1"
TARGET="$2"
INPUT_FILE="$3"
MAX_BYTES="${4:-16384}"

if [ "$MODE" = "compile" ]; then
    if [ ! -f "$TARGET" ]; then
        echo "Error: Source file $TARGET not found" >&2
        exit 1
    fi
    BINARY="${TARGET%.*}.out"
    g++ -O2 -std=c++17 "$TARGET" -o "$BINARY" 2>&1 | head -c "$MAX_BYTES"
    exit $?
elif [ "$MODE" = "run" ]; then
    BINARY="$TARGET"
    if [ ! -x "$BINARY" ]; then
        echo "Error: Executable $BINARY not found or not executable" >&2
        exit 1
    fi
    if [ -f "$INPUT_FILE" ]; then
        ./"$BINARY" < "$INPUT_FILE" 2>&1 | head -c "$MAX_BYTES"
    else
        ./"$BINARY" 2>&1 | head -c "$MAX_BYTES"
    fi
    exit $?
else
    echo "Unknown mode: $MODE" >&2
    exit 1
fi
