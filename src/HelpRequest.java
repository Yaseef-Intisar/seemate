public abstract class HelpRequest {
    private String id;
    private String requesterId;
    private String requesterName;
    private String description;
    private long createdAt;
    private String status;
    private String aiDescription = "";

    private Answer[] answers = new Answer[20];
    private int answerCount = 0;

    public HelpRequest(String id, String requesterId, String requesterName, String description, long createdAt) {
        this.id = id;
        this.requesterId = requesterId;
        this.requesterName = requesterName;
        this.description = description;
        this.createdAt = createdAt;
        this.status = "OPEN";
    }

    public String getId() {
        return id;
    }

    public String getRequesterId() {
        return requesterId;
    }

    public String getRequesterName() {
        return requesterName;
    }

    public String getDescription() {
        return description;
    }

    public long getCreatedAt() {
        return createdAt;
    }

    public String getStatus() {
        return status;
    }

    public String getAiDescription() {
        return aiDescription;
    }

    public void setAiDescription(String aiDescription) {
        this.aiDescription = aiDescription;
    }

    public boolean isOpen() {
        return status.equals("OPEN");
    }

    public void close() {
        status = "CLOSED";
    }

    public boolean hasRoomForAnswer() {
        return answerCount < answers.length;
    }

    public void addAnswer(Answer a) {
        answers[answerCount] = a;
        answerCount++;
    }

    public int getAnswerCount() {
        return answerCount;
    }

    public Answer getAnswer(int index) {
        return answers[index];
    }

    public boolean hasAnswerFrom(String volunteerId) {
        for (int i = 0; i < answerCount; i++) {
            if (answers[i].getVolunteerId().equals(volunteerId)) {
                return true;
            }
        }
        return false;
    }

    public abstract String getType();

    public abstract String[] getMediaFiles();

    public String toFileLine() {
        String[] files = getMediaFiles();
        String media = "";
        for (int i = 0; i < files.length; i++) {
            if (i > 0) {
                media = media + ",";
            }
            media = media + files[i];
        }
        return getType() + "|" + id + "|" + requesterId + "|" + FileManager.clean(requesterName) + "|"
                + FileManager.clean(description) + "|" + createdAt + "|" + status + "|" + media + "|" + FileManager.clean(aiDescription);
    }
}
