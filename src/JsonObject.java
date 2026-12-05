// Reads simple JSON sent by the phone, like {"userId":"siti22","password":"abc456"}
// and lets you ask for each value by its name: json.get("userId") -> "siti22".
// Uses two plain arrays (keys and values) instead of a Map, because Collections aren't allowed.
public class JsonObject {
    private String[] keys = new String[30];
    private String[] values = new String[30];
    private int count = 0;

    public JsonObject(String text) {
        int i = 0;
        while (i < text.length() && count < keys.length) {
            // find the next key, which always starts with a quote
            int keyStart = text.indexOf('"', i);
            if (keyStart == -1) {
                break;
            }
            int keyEnd = findClosingQuote(text, keyStart + 1);
            String key = unescape(text.substring(keyStart + 1, keyEnd));

            // skip past the colon to the start of the value
            int pos = text.indexOf(':', keyEnd) + 1;
            while (pos < text.length() && text.charAt(pos) == ' ') {
                pos++;
            }

            String value;
            if (text.charAt(pos) == '"') {
                // a text value: "siti22"
                int valueEnd = findClosingQuote(text, pos + 1);
                value = unescape(text.substring(pos + 1, valueEnd));
                i = valueEnd + 1;
            } else {
                // a number, true, false or null: read up to the next comma or }
                int valueEnd = pos;
                while (valueEnd < text.length() && text.charAt(valueEnd) != ',' && text.charAt(valueEnd) != '}') {
                    valueEnd++;
                }
                value = text.substring(pos, valueEnd).trim();
                i = valueEnd;
            }

            keys[count] = key;
            values[count] = value;
            count++;
        }
    }

    // Returns the value for this name, or "" if the phone didn't send it
    public String get(String key) {
        for (int i = 0; i < count; i++) {
            if (keys[i].equals(key)) {
                return values[i];
            }
        }
        return "";
    }

    // Finds the quote that ends a piece of text, skipping escaped quotes like \"
    private static int findClosingQuote(String text, int from) {
        int i = from;
        while (i < text.length()) {
            char c = text.charAt(i);
            if (c == '\\') {
                i += 2;
            } else if (c == '"') {
                return i;
            } else {
                i++;
            }
        }
        return text.length();
    }

    // Turns escape codes back into real characters: \" -> "   \n -> new line
    private static String unescape(String s) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char next = s.charAt(i + 1);
                if (next == 'n') {
                    out.append('\n');
                } else if (next == 't') {
                    out.append('\t');
                } else if (next == 'u' && i + 5 < s.length()) {
                    out.append((char) Integer.parseInt(s.substring(i + 2, i + 6), 16));
                    i += 4;
                } else {
                    out.append(next);
                }
                i++;
            } else {
                out.append(c);
            }
        }
        return out.toString();
    }

    // Wraps text in quotes for a JSON reply, escaping anything that would break it
    public static String quote(String s) {
        if (s == null) {
            return "null";
        }
        StringBuilder out = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                out.append('\\').append(c);
            } else if (c == '\n') {
                out.append("\\n");
            } else if (c == '\r') {
                out.append("\\r");
            } else if (c == '\t') {
                out.append("\\t");
            } else if (c < 32) {
                out.append(String.format("\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        return out.append('"').toString();
    }
}
