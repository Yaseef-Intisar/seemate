// Stores every help request and checks the rules for sending, answering and closing them.
// Works like UserManager: an array + a counter, and a custom exception for every broken rule.
public class RequestManager {
    private HelpRequest[] requests = new HelpRequest[200];
    private int requestCount = 0;
    private int nextNumber = 1;              // used to make ids: REQ1, REQ2, ...
    private UserManager userManager;         // to look up who is asking / answering

    public RequestManager(UserManager userManager) {
        this.userManager = userManager;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public HelpRequest getRequest(int index) {
        return requests[index];
    }

    public HelpRequest findRequest(String id) {
        for (int i = 0; i < requestCount; i++) {
            if (requests[i].getId().equals(id)) {
                return requests[i];
            }
        }
        return null;
    }

    // Checks one uploaded photo/video before it is saved.
    // kind is "PHOTO" or "VIDEO"; fileType is what the phone says it is, e.g. "image/jpeg"
    public void checkMedia(String kind, String fileType, int sizeInBytes) throws InvalidMediaException {
        int oneMB = 1024 * 1024;

        if (sizeInBytes == 0) {
            throw new InvalidMediaException("The file is empty.");
        }
        if (kind.equals("PHOTO")) {
            if (!fileType.startsWith("image/")) {
                throw new InvalidMediaException("Please choose an image file.");
            }
            if (sizeInBytes > 3 * oneMB) {
                throw new InvalidMediaException("Photos must be 3 MB or smaller.");
            }
        } else {
            if (!fileType.startsWith("video/")) {
                throw new InvalidMediaException("Please choose a video file.");
            }
            if (sizeInBytes > 15 * oneMB) {
                throw new InvalidMediaException("Videos must be 15 MB or smaller.");
            }
        }
    }

    // A visually impaired user sends a new request.
    // mediaFiles is the saved file names joined by commas, e.g. "media-1.jpg,media-2.jpg"
    public HelpRequest createRequest(String userId, String type, String description, String mediaFiles)
            throws NotAllowedException, InvalidRequestException, InvalidMediaException {

        User u = userManager.findUser(userId);
        if (!(u instanceof VisuallyImpairedUser)) {
            throw new NotAllowedException("Only visually impaired users can send requests.");
        }
        if (description.isEmpty()) {
            throw new InvalidRequestException("Please describe what you need help with.");
        }
        if (mediaFiles.isEmpty()) {
            throw new InvalidRequestException("Please add a photo or video.");
        }
        if (requestCount == requests.length) {
            throw new InvalidRequestException("Too many requests right now. Please try again later.");
        }

        String id = "REQ" + nextNumber;
        long now = System.currentTimeMillis();
        String[] files = mediaFiles.split(",");

        HelpRequest r;
        if (type.equals("PHOTO")) {
            PhotoRequest p = new PhotoRequest(id, u.getId(), u.getFullName(), description, now);
            for (int i = 0; i < files.length; i++) {
                p.addPhoto(files[i]);          // throws if there are more than 3
            }
            r = p;
        } else if (type.equals("VIDEO")) {
            if (files.length > 1) {
                throw new InvalidMediaException("Only one video can be added.");
            }
            r = new VideoRequest(id, u.getId(), u.getFullName(), description, now, files[0]);
        } else {
            throw new InvalidRequestException("Unknown request type.");
        }

        requests[requestCount] = r;
        requestCount++;
        nextNumber++;
        return r;
    }

    // A volunteer answers a request.
    public HelpRequest addAnswer(String requestId, String volunteerId, String text)
            throws NotAllowedException, RequestNotFoundException, RequestClosedException,
                   InvalidRequestException, DuplicateAnswerException {

        User u = userManager.findUser(volunteerId);
        if (!(u instanceof Volunteer)) {
            throw new NotAllowedException("Only volunteers can answer requests.");
        }
        Volunteer v = (Volunteer) u;
        if (!v.hasAgreedToGuidelines()) {
            throw new NotAllowedException("Please agree to the volunteer guidelines first.");
        }

        HelpRequest r = findRequest(requestId);
        if (r == null) {
            throw new RequestNotFoundException("That request no longer exists.");
        }
        if (!r.isOpen()) {
            throw new RequestClosedException("This request has already been solved.");
        }
        if (text.isEmpty()) {
            throw new InvalidRequestException("Please write an answer first.");
        }
        if (r.hasAnswerFrom(volunteerId)) {
            throw new DuplicateAnswerException("You have already answered this request.");
        }
        if (!r.hasRoomForAnswer()) {
            throw new InvalidRequestException("This request already has enough answers.");
        }

        r.addAnswer(new Answer(v.getId(), v.getFullName(), text, System.currentTimeMillis()));
        v.addPersonHelped();
        return r;
    }

    // The person who sent the request marks it as solved.
    public HelpRequest closeRequest(String requestId, String userId)
            throws RequestNotFoundException, NotAllowedException, RequestClosedException {

        HelpRequest r = findRequest(requestId);
        if (r == null) {
            throw new RequestNotFoundException("That request no longer exists.");
        }
        if (!r.getRequesterId().equals(userId)) {
            throw new NotAllowedException("You can only close your own requests.");
        }
        if (!r.isOpen()) {
            throw new RequestClosedException("This request has already been solved.");
        }
        r.close();
        return r;
    }
}
