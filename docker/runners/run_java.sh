#!/bin/sh
# Java execution runner
# Stage: compile or run
# $1: mode ("compile" or "run")
# $2: source filename (e.g. Solution.java) or class name (e.g. Solution)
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
    javac "$TARGET" 2>&1 | head -c "$MAX_BYTES"
    exit $?
elif [ "$MODE" = "run" ]; then
    CLASS_NAME="$TARGET"
    if [ -f "$INPUT_FILE" ]; then
        java -Xmx128m "$CLASS_NAME" < "$INPUT_FILE" 2>&1 | head -c "$MAX_BYTES"
    else
        java -Xmx128m "$CLASS_NAME" 2>&1 | head -c "$MAX_BYTES"
    fi
    exit $?
else
    echo "Unknown mode: $MODE" >&2
    exit 1
fi
