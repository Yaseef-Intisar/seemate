import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;


public class Server {
    private UserManager userManager;
    private RequestManager requestManager;
    private Path frontendFolder;
    private Path mediaFolder;          // where uploaded photos and videos are saved
    private int mediaCounter = 0;      // helps give every uploaded file a different name

    public Server(UserManager userManager, RequestManager requestManager) {
        this.userManager = userManager;
        this.requestManager = requestManager;
        this.frontendFolder = findFrontendFolder();
        this.mediaFolder = frontendFolder.getParent().resolve("data").resolve("media");
    }

    public void start(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);

        // Phase 1: accounts
        server.createContext("/api/register", exchange -> handle(exchange, "register"));
        server.createContext("/api/login", exchange -> handle(exchange, "login"));
        server.createContext("/api/volunteer/agree", exchange -> handle(exchange, "agree"));

        // Phase 2: requests and answers
        server.createContext("/api/upload", exchange -> handle(exchange, "upload"));
        server.createContext("/api/requests/create", exchange -> handle(exchange, "create"));
        server.createContext("/api/requests/list", exchange -> handle(exchange, "list"));
        server.createContext("/api/requests/answer", exchange -> handle(exchange, "answer"));
        server.createContext("/api/requests/close", exchange -> handle(exchange, "close"));

        // Uploaded photos/videos, and the frontend's own files
        server.createContext("/media/", this::serveMedia);
        server.createContext("/", this::serveFile);

        server.start();
        System.out.println("SeeMate server running at http://localhost:" + port);
        System.out.println("Serving the app from: " + frontendFolder.toAbsolutePath());
    }

    private void handle(HttpExchange exchange, String action) throws IOException {
        addCorsHeaders(exchange);
        String method = exchange.getRequestMethod();

        if (method.equals("OPTIONS")) {          // the browser asking "may I send this?"
            sendJson(exchange, 204, "");
            return;
        }
        if (!method.equals("POST")) {
            sendError(exchange, 405, "Please use POST for this address.");
            return;
        }

        byte[] body = exchange.getRequestBody().readAllBytes();

        try {
            if (action.equals("upload")) {
                handleUpload(exchange, body);    // a photo/video file, not JSON
                return;
            }

            JsonObject json = new JsonObject(new String(body, StandardCharsets.UTF_8));
            if (action.equals("register")) {
                handleRegister(exchange, json);
            } else if (action.equals("login")) {
                handleLogin(exchange, json);
            } else if (action.equals("agree")) {
                handleAgree(exchange, json);
            } else if (action.equals("create")) {
                handleCreate(exchange, json);
            } else if (action.equals("list")) {
                handleList(exchange);
            } else if (action.equals("answer")) {
                handleAnswer(exchange, json);
            } else if (action.equals("close")) {
                handleClose(exchange, json);
            }
        } catch (InvalidRegistrationException | UserAlreadyExistsException | InvalidRequestException
                 | InvalidMediaException | RequestClosedException | DuplicateAnswerException e) {
            sendError(exchange, 400, e.getMessage());   // what was sent breaks a rule
        } catch (InvalidLoginException e) {
            sendError(exchange, 401, e.getMessage());   // wrong username or password
        } catch (NotAllowedException e) {
            sendError(exchange, 403, e.getMessage());   // this user may not do that
        } catch (RequestNotFoundException e) {
            sendError(exchange, 404, e.getMessage());   // no request with that id
        } catch (RuntimeException e) {
            e.printStackTrace();
            sendError(exchange, 500, "Something went wrong on the server.");
        }
    }

    // ---------- Phase 1: accounts ----------

    // POST /api/register
    // phone sends:   {"role":"volunteer","userId":"aiman01","fullName":"Aiman Hakim",
    //                 "email":"aiman@example.com","password":"pass123","confirmPassword":"pass123"}
    // server replies: {"success":true,"user":{...}}  or  {"success":false,"error":"..."}
    private void handleRegister(HttpExchange exchange, JsonObject json)
            throws IOException, InvalidRegistrationException, UserAlreadyExistsException {

        User u = userManager.register(
                toJavaRole(json.get("role")),
                json.get("userId").trim(),
                json.get("fullName").trim(),
                json.get("email").trim(),
                json.get("password"),
                json.get("confirmPassword"));

        sendJson(exchange, 200, "{\"success\":true,\"user\":" + userToJson(u) + "}");
    }

    // POST /api/login
    // phone sends:   {"idOrEmail":"siti22","password":"abc456"}
    private void handleLogin(HttpExchange exchange, JsonObject json) throws IOException, InvalidLoginException {
        User u = userManager.login(json.get("idOrEmail").trim(), json.get("password"));
        sendJson(exchange, 200, "{\"success\":true,\"user\":" + userToJson(u) + "}");
    }

    // POST /api/volunteer/agree
    // phone sends:   {"userId":"aiman01"}
    private void handleAgree(HttpExchange exchange, JsonObject json) throws IOException, NotAllowedException {
        Volunteer v = userManager.agreeToGuidelines(json.get("userId"));
        sendJson(exchange, 200, "{\"success\":true,\"user\":" + userToJson(v) + "}");
    }

    // ---------- Phase 2: requests and answers ----------

    // POST /api/upload?kind=photo   (or kind=video)
    // phone sends:   the photo/video file itself
    // server replies: {"success":true,"file":"media-1733700000000-1.jpg"}
    private void handleUpload(HttpExchange exchange, byte[] fileBytes) throws IOException, InvalidMediaException {
        String query = exchange.getRequestURI().getQuery();
        String kind = "PHOTO";
        if (query != null && query.contains("kind=video")) {
            kind = "VIDEO";
        }
        String fileType = exchange.getRequestHeaders().getFirst("Content-Type");
        if (fileType == null) {
            fileType = "";
        }

        requestManager.checkMedia(kind, fileType, fileBytes.length);

        mediaCounter++;
        String fileName = "media-" + System.currentTimeMillis() + "-" + mediaCounter + "." + fileExtension(fileType);
        Files.createDirectories(mediaFolder);
        Files.write(mediaFolder.resolve(fileName), fileBytes);

        sendJson(exchange, 200, "{\"success\":true,\"file\":" + JsonObject.quote(fileName) + "}");
    }

    // POST /api/requests/create
    // phone sends:   {"userId":"siti22","type":"photo","description":"What is this?",
    //                 "media":"media-1.jpg,media-2.jpg"}
    // server replies: {"success":true,"request":{...}}
    private void handleCreate(HttpExchange exchange, JsonObject json)
            throws IOException, NotAllowedException, InvalidRequestException, InvalidMediaException {

        HelpRequest r = requestManager.createRequest(
                json.get("userId"),
                json.get("type").toUpperCase(),
                json.get("description").trim(),
                json.get("media").trim());

        sendJson(exchange, 200, "{\"success\":true,\"request\":" + requestToJson(r) + "}");
    }

    // POST /api/requests/list
    // phone sends:   {}
    // server replies: {"success":true,"requests":[{...},{...}]}   (newest first)
    private void handleList(HttpExchange exchange) throws IOException {
        String list = "";
        for (int i = requestManager.getRequestCount() - 1; i >= 0; i--) {
            if (!list.isEmpty()) {
                list += ",";
            }
            list += requestToJson(requestManager.getRequest(i));
        }
        sendJson(exchange, 200, "{\"success\":true,\"requests\":[" + list + "]}");
    }

    // POST /api/requests/answer
    // phone sends:   {"requestId":"REQ1","volunteerId":"aiman01","text":"It is a red mug."}
    // server replies: {"success":true,"request":{...}}
    private void handleAnswer(HttpExchange exchange, JsonObject json)
            throws IOException, NotAllowedException, RequestNotFoundException, RequestClosedException,
                   InvalidRequestException, DuplicateAnswerException {

        HelpRequest r = requestManager.addAnswer(
                json.get("requestId"),
                json.get("volunteerId"),
                json.get("text").trim());

        sendJson(exchange, 200, "{\"success\":true,\"request\":" + requestToJson(r) + "}");
    }

    // POST /api/requests/close
    // phone sends:   {"requestId":"REQ1","userId":"siti22"}
    // server replies: {"success":true,"request":{...}}
    private void handleClose(HttpExchange exchange, JsonObject json)
            throws IOException, RequestNotFoundException, NotAllowedException, RequestClosedException {

        HelpRequest r = requestManager.closeRequest(json.get("requestId"), json.get("userId"));
        sendJson(exchange, 200, "{\"success\":true,\"request\":" + requestToJson(r) + "}");
    }

    // ---------- Turning objects into JSON ----------

    private String userToJson(User u) {
        String json = "{"
                + "\"userId\":" + JsonObject.quote(u.getId()) + ","
                + "\"fullName\":" + JsonObject.quote(u.getFullName()) + ","
                + "\"firstName\":" + JsonObject.quote(u.getFirstName()) + ","
                + "\"email\":" + JsonObject.quote(u.getEmail()) + ","
                + "\"role\":" + JsonObject.quote(toFrontendRole(u.getRole()));

        if (u instanceof Volunteer) {
            Volunteer v = (Volunteer) u;
            json += ",\"agreedToGuidelines\":" + v.hasAgreedToGuidelines()
                    + ",\"peopleHelped\":" + v.getPeopleHelped();
        }
        return json + "}";
    }

    // {"id":"REQ1","type":"photo","description":"...","userId":"siti22","userName":"Siti Aminah",
    //  "createdAt":1733700000000,"status":"OPEN","media":["media-1.jpg"],"answers":[{...}]}
    private String requestToJson(HelpRequest r) {
        String media = "";
        String[] files = r.getMediaFiles();
        for (int i = 0; i < files.length; i++) {
            if (i > 0) {
                media += ",";
            }
            media += JsonObject.quote(files[i]);
        }

        String answers = "";
        for (int i = 0; i < r.getAnswerCount(); i++) {
            Answer a = r.getAnswer(i);
            if (i > 0) {
                answers += ",";
            }
            answers += "{"
                    + "\"volunteerId\":" + JsonObject.quote(a.getVolunteerId()) + ","
                    + "\"volunteerName\":" + JsonObject.quote(a.getVolunteerName()) + ","
                    + "\"text\":" + JsonObject.quote(a.getText()) + ","
                    + "\"createdAt\":" + a.getCreatedAt()
                    + "}";
        }

        return "{"
                + "\"id\":" + JsonObject.quote(r.getId()) + ","
                + "\"type\":" + JsonObject.quote(r.getType().toLowerCase()) + ","
                + "\"description\":" + JsonObject.quote(r.getDescription()) + ","
                + "\"userId\":" + JsonObject.quote(r.getRequesterId()) + ","
                + "\"userName\":" + JsonObject.quote(r.getRequesterName()) + ","
                + "\"createdAt\":" + r.getCreatedAt() + ","
                + "\"status\":" + JsonObject.quote(r.getStatus()) + ","
                + "\"media\":[" + media + "],"
                + "\"answers\":[" + answers + "]"
                + "}";
    }

    // ---------- Small helpers ----------

    // The frontend says "volunteer" / "vi"; the Java side says "VOLUNTEER" / "VISUALLY_IMPAIRED"
    private String toJavaRole(String frontendRole) {
        if (frontendRole.equals("volunteer")) {
            return "VOLUNTEER";
        }
        return "VISUALLY_IMPAIRED";
    }

    private String toFrontendRole(String javaRole) {
        if (javaRole.equals("VOLUNTEER")) {
            return "volunteer";
        }
        return "vi";
    }

    // "image/jpeg" -> "jpg", "video/mp4" -> "mp4", ...
    private String fileExtension(String fileType) {
        if (fileType.startsWith("image/png")) return "png";
        if (fileType.startsWith("image/webp")) return "webp";
        if (fileType.startsWith("image/")) return "jpg";
        if (fileType.startsWith("video/quicktime")) return "mov";
        if (fileType.startsWith("video/webm")) return "webm";
        return "mp4";
    }

    private void sendError(HttpExchange exchange, int status, String message) throws IOException {
        sendJson(exchange, status, "{\"success\":false,\"error\":" + JsonObject.quote(message) + "}");
    }

    private void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        if (bytes.length == 0) {
            exchange.sendResponseHeaders(status, -1);
        } else {
            exchange.sendResponseHeaders(status, bytes.length);
            OutputStream out = exchange.getResponseBody();
            out.write(bytes);
            out.close();
        }
        exchange.close();
    }

    // Lets the frontend call the API even when it's opened from a different address
    // (for example VS Code's Live Server on port 5500)
    private void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    // ---------- Sending files ----------

    // GET /index.html, /app.js, /styles.css ...
    private void serveFile(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) {
            path = "/index.html";
        }
        sendFileFrom(exchange, frontendFolder, path.substring(1));
    }

    // GET /media/media-1733700000000-1.jpg  (an uploaded photo or video)
    private void serveMedia(HttpExchange exchange) throws IOException {
        addCorsHeaders(exchange);
        String name = exchange.getRequestURI().getPath().substring("/media/".length());
        sendFileFrom(exchange, mediaFolder, name);
    }

    private void sendFileFrom(HttpExchange exchange, Path folder, String name) throws IOException {
        Path file = folder.resolve(name).normalize();

        // Safety: never send files from outside the folder
        if (!file.startsWith(folder) || !Files.isRegularFile(file)) {
            byte[] notFound = "Not found".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(404, notFound.length);
            exchange.getResponseBody().write(notFound);
            exchange.close();
            return;
        }

        byte[] bytes = Files.readAllBytes(file);
        exchange.getResponseHeaders().set("Content-Type", contentType(file.toString()));
        exchange.getResponseHeaders().set("Accept-Ranges", "bytes");

        // Phones (especially iPhones) ask for videos in pieces: "Range: bytes=0-1000"
        String range = exchange.getRequestHeaders().getFirst("Range");
        if (range != null && range.startsWith("bytes=") && bytes.length > 0) {
            sendPartOfFile(exchange, bytes, range.substring("bytes=".length()));
            return;
        }

        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    // Sends only the piece of the file that was asked for, e.g. "0-1000" or "500-"
    private void sendPartOfFile(HttpExchange exchange, byte[] bytes, String range) throws IOException {
        int last = bytes.length - 1;
        int start;
        int end;
        try {
            int dash = range.indexOf('-');
            String from = range.substring(0, dash).trim();
            String to = range.substring(dash + 1).trim();
            if (from.isEmpty()) {                       // "-500" means the last 500 bytes
                start = Math.max(0, bytes.length - Integer.parseInt(to));
                end = last;
            } else {
                start = Integer.parseInt(from);
                end = to.isEmpty() ? last : Math.min(Integer.parseInt(to), last);
            }
        } catch (RuntimeException e) {
            start = 0;
            end = last;
        }
        if (start > end) {
            exchange.getResponseHeaders().set("Content-Range", "bytes */" + bytes.length);
            exchange.sendResponseHeaders(416, -1);
            exchange.close();
            return;
        }

        int length = end - start + 1;
        exchange.getResponseHeaders().set("Content-Range", "bytes " + start + "-" + end + "/" + bytes.length);
        exchange.sendResponseHeaders(206, length);
        exchange.getResponseBody().write(bytes, start, length);
        exchange.close();
    }

    private String contentType(String name) {
        if (name.endsWith(".html")) return "text/html; charset=utf-8";
        if (name.endsWith(".css")) return "text/css; charset=utf-8";
        if (name.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (name.endsWith(".json")) return "application/json; charset=utf-8";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".ico")) return "image/x-icon";
        if (name.endsWith(".mp4")) return "video/mp4";
        if (name.endsWith(".mov")) return "video/quicktime";
        if (name.endsWith(".webm")) return "video/webm";
        return "application/octet-stream";
    }

    // Works whether the program is started from the Backend folder or from src
    private Path findFrontendFolder() {
        Path here = Paths.get("Frontend");
        if (Files.isDirectory(here)) {
            return here.toAbsolutePath().normalize();
        }
        return Paths.get("..", "Frontend").toAbsolutePath().normalize();
    }
}
