# SeeMate

SeeMate is a volunteer help app for blind and visually impaired people, built by Group 404Founded for Track 7 (Community & Social Impact) of the WIX1002 Fundamentals of Programming hackathon at Universiti Malaya.

A visually impaired user takes a photo or a short video and asks a question. Volunteers see the request and reply in writing. For photo requests, an AI (Google Gemini) gives a first description straight away, which a volunteer can then check.

- **Backend:** Java (no extra libraries)
- **Frontend:** HTML, CSS and JavaScript
- **Data:** saved in text files in the `data` folder

## Requirements

- Java 11 or newer (JDK, so that `javac` is available)
- A web browser (Chrome or Edge recommended)

## Download

The easiest way to try SeeMate is the ready-to-run zip on the **Releases** page of this repository. It includes the test accounts and a sample request.

If you clone the repository instead, the `data` folder starts empty, so register new accounts in the app.

## Quick start

- **Windows:** double-click `run.bat`.
- **macOS / Linux:** open a terminal in this folder and run `sh run.sh`.

The script compiles the code, starts the server and opens the app in your browser. It also prints the address to open on a phone. Close the window (or press Ctrl + C) to stop the server.

## Using SeeMate on a phone

SeeMate is made for phones. The phone talks to the server running on your computer, so both must be on the same network.

1. **Connect both to the same Wi-Fi.** Some university and public Wi-Fi networks block devices from reaching each other. If the phone can't connect, turn on the phone's hotspot and connect the computer to it instead.
2. **Allow the firewall.** The first time the server starts, Windows asks whether Java can use the network. Tick **Private networks** and click **Allow**.
3. **Make the network Private (Windows).** Go to **Settings → Network & internet → Wi-Fi**, click the network you're on, and set **Network profile type** to **Private**. On a Public network, Windows blocks the phone.
4. **Open the address on the phone.** `run.bat` and `run.sh` print it, for example `http://192.168.1.23:8080`. Type it into the phone's browser (Chrome on Android or Safari on iPhone).

Taking photos and videos and reading answers aloud work normally on the phone. Voice commands (speaking instead of typing) need a secure HTTPS address, so on the phone they only work at `http://localhost`. To use them over Wi-Fi in Chrome on Android, open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add the address above, set the flag to **Enabled** and restart Chrome.

## How to run (step by step)

Open a terminal in this folder (the one that contains `src`, `Frontend` and `data`).

**1. Compile**

Windows (PowerShell):

```
javac -encoding UTF-8 -d out (Get-ChildItem src\*.java)
```

macOS / Linux:

```
javac -encoding UTF-8 -d out src/*.java
```

**2. Start the server**

```
java -cp out Main
```

You should see (the numbers depend on what is in the `data` folder):

```
SeeMate backend starting...
Loaded 2 users and 1 requests
SeeMate server running at http://localhost:8080
```

**3. Open the app**

Go to **http://localhost:8080** in your browser. The app is designed for phones, so on a computer it looks best with the browser's mobile view (press F12, then Ctrl + Shift + M). To use a real phone, see **Using SeeMate on a phone** above.

To stop the server, press **Ctrl + C** in the terminal.

## Test accounts

| Role | User ID | Password |
|---|---|---|
| Visually impaired user | `siti22` | `seemate1` |
| Volunteer | `mei07` | `seemate1` |

These come with the release zip. Siti already has one photo request, and Mei has already answered it. You can also register new accounts from the app.

## AI feature (optional)

The AI photo description uses Google Gemini. It needs a free API key from Google AI Studio, set as an environment variable before starting the server.

Windows (PowerShell):

```
$env:GEMINI_API_KEY = "your-key-here"
java -cp out Main
```

macOS / Linux:

```
export GEMINI_API_KEY="your-key-here"
java -cp out Main
```

Without a key, everything else still works: photo requests are simply sent to volunteers without an AI description.

## Data files

All data is saved in the `data` folder and loaded again when the server restarts.

| File | Contents |
|---|---|
| `users.txt` | One line per account: `ROLE|id|fullName|email|password`, plus `agreedToGuidelines|peopleHelped` for volunteers |
| `requests.txt` | One line per request: `TYPE|id|requesterId|requesterName|description|createdAt|status|mediaFiles|aiDescription` |
| `answers.txt` | One line per answer: `requestId|volunteerId|volunteerName|text|createdAt` |
| `media/` | The uploaded photos and videos |

## Project structure

```
src/        Java backend (Main, Server, managers, users, requests, exceptions)
Frontend/   index.html, app.js, styles.css
data/       Saved users, requests, answers and media
```

## Group 404Founded

| Name | Matric No. |
|---|---|
| Manfred Khoo Bin Hang | 26068384 |
| Ku Suk Qiao | 26005436 |
| Yaseef Intisar | 26059933 |
| Farhan Islam | 26057268 |
