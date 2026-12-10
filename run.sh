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

IP=$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')
echo ""
echo "On this computer: http://localhost:8080"
if [ -n "$IP" ]; then
    echo "On a phone connected to the same Wi-Fi, open: http://$IP:8080"
fi
echo ""

(sleep 2; open http://localhost:8080 2>/dev/null || xdg-open http://localhost:8080 2>/dev/null) &
java -cp out Main
