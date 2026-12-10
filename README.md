# SeeMate

SeeMate is a volunteer help app for blind and visually impaired people, built by Group 404Founded for Track 7 (Community & Social Impact) of the WIX1002 Fundamentals of Programming hackathon at Universiti Malaya.

A visually impaired user takes a photo or a short video and asks a question. Volunteers see the request and reply in writing. For photo requests, an AI (Google Gemini) gives a first description straight away, which a volunteer can then check.

- **Backend:** Java (no extra libraries)
- **Frontend:** HTML, CSS and JavaScript
- **Data:** saved in text files in the `data` folder

## Requirements

- Java 11 or newer (JDK, so that `javac` is available)
- A web browser (Chrome or Edge recommended)

## Quick start

- **Windows:** double-click `run.bat`.
- **macOS / Linux:** open a terminal in this folder and run `sh run.sh`.

The script compiles the code, starts the server and opens the app in your browser. Close the window (or press Ctrl + C) to stop the server.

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

You should see:

```
SeeMate backend starting...
Loaded 2 users and 1 requests
SeeMate server running at http://localhost:8080
```

**3. Open the app**

Go to **http://localhost:8080** in your browser. The app is designed for phones, so it looks best with the browser's mobile view (press F12, then Ctrl + Shift + M).

To open it on a real phone, connect the phone to the same Wi-Fi and visit `http://<your computer's IP address>:8080`. The camera needs HTTPS on most phones, so uploading a photo from the gallery is the easiest way to test on a phone.

To stop the server, press **Ctrl + C** in the terminal.

## Test accounts

| Role | User ID | Password |
|---|---|---|
| Visually impaired user | `siti22` | `seemate1` |
| Volunteer | `mei07` | `seemate1` |

Siti already has one photo request, and Mei has already answered it. You can also register new accounts from the app.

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
