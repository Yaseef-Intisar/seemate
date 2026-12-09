import java.io.File;

public class FileManager {

    public static File getFile(String name) {
        File folder = new File("data");
        if (!new File("Frontend").exists()) {
            folder = new File("../data");
        }
        folder.mkdirs();
        return new File(folder, name);
    }

    public static String clean(String text) {
        return text.replace("|", "/").replace("\n", " ").replace("\r", " ");
    }
}
