public class Answer {
    private String volunteerId;
    private String volunteerName;
    private String text;
    private long createdAt;

    public Answer(String volunteerId, String volunteerName, String text, long createdAt) {
        this.volunteerId = volunteerId;
        this.volunteerName = volunteerName;
        this.text = text;
        this.createdAt = createdAt;
    }

    public String getVolunteerId() {
        return volunteerId;
    }

    public String getVolunteerName() {
        return volunteerName;
    }

    public String getText() {
        return text;
    }

    public long getCreatedAt() {
        return createdAt;
    }

    public String toFileLine(String requestId) {
        return requestId + "|" + volunteerId + "|" + FileManager.clean(volunteerName) + "|" + FileManager.clean(text) + "|" + createdAt;
    }
}
