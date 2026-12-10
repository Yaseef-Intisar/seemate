#!/bin/sh
cd "$(dirname "$0")"

if ! command -v javac >/dev/null 2>&1; then
    echo "Java JDK 11 or newer is needed to run SeeMate."
    echo "Download it from https://adoptium.net and try again."
    exit 1
fi

echo "Compiling SeeMate..."
mkdir -p out
javac -encoding UTF-8 -d out src/*.java || { echo "Compiling failed."; exit 1; }

(sleep 2; open http://localhost:8080 2>/dev/null || xdg-open http://localhost:8080 2>/dev/null) &
java -cp out Main
