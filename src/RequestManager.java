import java.io.File;
import java.io.IOException;
import java.io.PrintWriter;
import java.util.Scanner;

public class RequestManager {
    private HelpRequest[] requests = new HelpRequest[200];
    private int requestCount = 0;
    private int nextNumber = 1;
    private UserManager userManager;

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
                p.addPhoto(files[i]);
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

    public void saveRequests() throws IOException {
        PrintWriter requestFile = new PrintWriter(FileManager.getFile("requests.txt"), "UTF-8");
        PrintWriter answerFile = new PrintWriter(FileManager.getFile("answers.txt"), "UTF-8");
        for (int i = 0; i < requestCount; i++) {
            HelpRequest r = requests[i];
            requestFile.println(r.toFileLine());
            for (int j = 0; j < r.getAnswerCount(); j++) {
                answerFile.println(r.getAnswer(j).toFileLine(r.getId()));
            }
        }
        requestFile.close();
        answerFile.close();
    }

    public void loadRequests() throws IOException, InvalidMediaException {
        File file = FileManager.getFile("requests.txt");
        if (!file.exists()) {
            return;
        }

        Scanner in = new Scanner(file, "UTF-8");
        while (in.hasNextLine()) {
            String line = in.nextLine();
            if (!line.isEmpty()) {
                String[] parts = line.split("\\|");
                String id = parts[1];
                long createdAt = Long.parseLong(parts[5]);
                String[] files = parts[7].split(",");

                HelpRequest r;
                if (parts[0].equals("PHOTO")) {
                    PhotoRequest p = new PhotoRequest(id, parts[2], parts[3], parts[4], createdAt);
                    for (int i = 0; i < files.length; i++) {
                        p.addPhoto(files[i]);
                    }
                    r = p;
                } else {
                    r = new VideoRequest(id, parts[2], parts[3], parts[4], createdAt, files[0]);
                }

                if (parts[6].equals("CLOSED")) {
                    r.close();
                }

                if (parts.length > 8) {
                    r.setAiDescription(parts[8]);
                }

                requests[requestCount] = r;
                requestCount++;

                int number = Integer.parseInt(id.substring(3));
                if (number >= nextNumber) {
                    nextNumber = number + 1;
                }
            }
        }
        in.close();

        loadAnswers();
    }

    private void loadAnswers() throws IOException {
        File file = FileManager.getFile("answers.txt");
        if (!file.exists()) {
            return;
        }

        Scanner in = new Scanner(file, "UTF-8");
        while (in.hasNextLine()) {
            String line = in.nextLine();
            if (!line.isEmpty()) {
                String[] parts = line.split("\\|");
                HelpRequest r = findRequest(parts[0]);
                if (r != null && r.hasRoomForAnswer()) {
                    long createdAt = Long.parseLong(parts[4]);
                    r.addAnswer(new Answer(parts[1], parts[2], parts[3], createdAt));
                }
            }
        }
        in.close();
    }
}
