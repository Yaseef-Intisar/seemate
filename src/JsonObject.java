public class JsonObject {
    private String[] keys = new String[30];
    private String[] values = new String[30];
    private int count = 0;

    public JsonObject(String text) {
        int i = 0;
        while (i < text.length() && count < keys.length) {
            int keyStart = text.indexOf('"', i);
            if (keyStart == -1) {
                break;
            }
            int keyEnd = findClosingQuote(text, keyStart + 1);
            String key = unescape(text.substring(keyStart + 1, keyEnd));

            int pos = text.indexOf(':', keyEnd) + 1;
            while (pos < text.length() && text.charAt(pos) == ' ') {
                pos++;
            }

            String value;
            if (text.charAt(pos) == '"') {
                int valueEnd = findClosingQuote(text, pos + 1);
                value = unescape(text.substring(pos + 1, valueEnd));
                i = valueEnd + 1;
            } else {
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

    public String get(String key) {
        for (int i = 0; i < count; i++) {
            if (keys[i].equals(key)) {
                return values[i];
            }
        }
        return "";
    }

    public static String findString(String text, String key) {
        int keyStart = text.indexOf("\"" + key + "\"");
        if (keyStart == -1) {
            return "";
        }
        int colon = text.indexOf(':', keyStart);
        int valueStart = text.indexOf('"', colon + 1);
        int valueEnd = findClosingQuote(text, valueStart + 1);
        return unescape(text.substring(valueStart + 1, valueEnd));
    }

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

    private static String unescape(String s) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char next = s.charAt(i + 1);
                if (next == 'n') {
                    out.append('\n');
                } else if (next == 'r') {
                    out.append('\r');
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
