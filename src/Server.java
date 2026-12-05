import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

// The "waiter": receives requests from the phone, passes them to the managers,
// and sends the answer back as JSON. It checks no rules itself.
public class Server {
    private UserManager userManager;
    private Path frontendFolder;

    public Server(UserManager userManager) {
        this.userManager = userManager;
        this.frontendFolder = findFrontendFolder();
    }

    public void start(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);

        // Each address (endpoint) is connected to the method that handles it
        server.createContext("/api/register", exchange -> handle(exchange, "register"));
        server.createContext("/api/login", exchange -> handle(exchange, "login"));

        // Anything else: send the frontend's files (index.html, app.js, styles.css...)
        server.createContext("/", this::serveFile);

        server.start();
        System.out.println("SeeMate server running at http://localhost:" + port);
        System.out.println("Serving the app from: " + frontendFolder.toAbsolutePath());
    }

    // ---------- API endpoints ----------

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

        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        JsonObject json = new JsonObject(body);

        try {
            if (action.equals("register")) {
                handleRegister(exchange, json);
            } else if (action.equals("login")) {
                handleLogin(exchange, json);
            }
        } catch (InvalidRegistrationException | UserAlreadyExistsException e) {
            sendError(exchange, 400, e.getMessage());   // the form was wrong
        } catch (InvalidLoginException e) {
            sendError(exchange, 401, e.getMessage());   // wrong username or password
        } catch (RuntimeException e) {
            e.printStackTrace();
            sendError(exchange, 500, "Something went wrong on the server.");
        }
    }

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
    // server replies: {"success":true,"user":{...}}  or  {"success":false,"error":"..."}
    private void handleLogin(HttpExchange exchange, JsonObject json) throws IOException, InvalidLoginException {
        User u = userManager.login(json.get("idOrEmail").trim(), json.get("password"));
        sendJson(exchange, 200, "{\"success\":true,\"user\":" + userToJson(u) + "}");
    }

    // ---------- Helpers ----------

    // Builds the user details the phone needs. The password is never sent.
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

    // ---------- Serving the frontend files ----------

    private void serveFile(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) {
            path = "/index.html";
        }

        Path file = frontendFolder.resolve(path.substring(1)).normalize();

        // Safety: never send files from outside the Frontend folder
        if (!file.startsWith(frontendFolder) || !Files.isRegularFile(file)) {
            byte[] notFound = "Not found".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(404, notFound.length);
            exchange.getResponseBody().write(notFound);
            exchange.close();
            return;
        }

        byte[] bytes = Files.readAllBytes(file);
        exchange.getResponseHeaders().set("Content-Type", contentType(file.toString()));
        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private String contentType(String name) {
        if (name.endsWith(".html")) return "text/html; charset=utf-8";
        if (name.endsWith(".css")) return "text/css; charset=utf-8";
        if (name.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (name.endsWith(".json")) return "application/json; charset=utf-8";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".ico")) return "image/x-icon";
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
