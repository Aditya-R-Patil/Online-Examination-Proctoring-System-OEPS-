#!/bin/sh
# Python execution runner
# $1: script filename (e.g. Solution.py)
# $2: input filename (e.g. input.txt)
# $3: output limit in bytes

FILENAME="$1"
INPUT_FILE="$2"
MAX_BYTES="${3:-16384}"

if [ ! -f "$FILENAME" ]; then
    echo "Error: Source file $FILENAME not found" >&2
    exit 1
fi

if [ -f "$INPUT_FILE" ]; then
    python3 "$FILENAME" < "$INPUT_FILE" 2>&1 | head -c "$MAX_BYTES"
else
    python3 "$FILENAME" 2>&1 | head -c "$MAX_BYTES"
fi
