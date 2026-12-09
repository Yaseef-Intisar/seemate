import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;

public class AiHelper {
    private static final String MODEL = "gemini-3.5-flash-lite";
    private static final String URL = "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent";

    private String apiKey;
    private Path mediaFolder;
    private HttpClient client;

    public AiHelper(Path mediaFolder) {
        this.mediaFolder = mediaFolder;
        this.apiKey = System.getenv("GEMINI_API_KEY");
        this.client = HttpClient.newHttpClient();
    }

    public boolean isReady() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String describePhotos(String question, String[] files) {
        if (!isReady()) {
            return "";
        }

        try {
            String parts = "";
            for (int i = 0; i < files.length; i++) {
                byte[] bytes = Files.readAllBytes(mediaFolder.resolve(files[i]));
                String photo = Base64.getEncoder().encodeToString(bytes);
                parts += "{\"inline_data\":{\"mime_type\":\"" + imageType(files[i]) + "\",\"data\":\"" + photo + "\"}},";
            }
            parts += "{\"text\":" + JsonObject.quote(makeInstructions(question)) + "}";
            String body = "{\"contents\":[{\"parts\":[" + parts + "]}]}";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(URL))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .timeout(Duration.ofSeconds(30))
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                System.out.println("AI error " + response.statusCode() + ": " + JsonObject.findString(response.body(), "message"));
                return "";
            }
            return JsonObject.findString(response.body(), "text").trim();
        } catch (IOException | InterruptedException e) {
            System.out.println("Could not reach the AI: " + e.getMessage());
            return "";
        }
    }

    private String makeInstructions(String question) {
        return "You are SeeMate, an assistant for blind and visually impaired people. "
                + "The person took these photos and asked: \"" + question + "\". "
                + "Answer their question first, then mention anything else important in the photo. "
                + "Use short, simple sentences in plain text, with no markdown, bullet points or lists. "
                + "Keep it under 80 words. "
                + "If the photo is blurry or you are not sure, say so honestly. "
                + "For medicine, money or anything about safety, describe what you see but tell them to confirm with a volunteer.";
    }

    private String imageType(String fileName) {
        if (fileName.endsWith(".png")) {
            return "image/png";
        }
        if (fileName.endsWith(".webp")) {
            return "image/webp";
        }
        return "image/jpeg";
    }
}
