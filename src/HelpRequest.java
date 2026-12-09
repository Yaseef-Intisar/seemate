// The parent of every kind of help request, just like User is the parent of every kind of user.
// A request starts OPEN and becomes CLOSED when the person who sent it marks it as solved.
public abstract class HelpRequest {
    private String id;
    private String requesterId;
    private String requesterName;
    private String description;
    private long createdAt;          // the time it was sent, in milliseconds
    private String status;

    // the volunteers' answers to this request (array + counter, like the users array)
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

    public boolean isOpen() {
        return status.equals("OPEN");
    }

    public void close() {
        status = "CLOSED";
    }

    // ---------- Answers ----------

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

    // Has this volunteer already answered? (each volunteer answers a request once)
    public boolean hasAnswerFrom(String volunteerId) {
        for (int i = 0; i < answerCount; i++) {
            if (answers[i].getVolunteerId().equals(volunteerId)) {
                return true;
            }
        }
        return false;
    }

    // Each child decides these (polymorphism, like getRole() in User)
    public abstract String getType();

    public abstract String[] getMediaFiles();
}
