// A request with one short video (10 seconds or less, checked by the phone).
public class VideoRequest extends HelpRequest {
    private String videoFile;

    public VideoRequest(String id, String requesterId, String requesterName, String description, long createdAt, String videoFile) {
        super(id, requesterId, requesterName, description, createdAt);
        this.videoFile = videoFile;
    }

    public String getVideoFile() {
        return videoFile;
    }

    @Override
    public String getType() {
        return "VIDEO";
    }

    @Override
    public String[] getMediaFiles() {
        String[] files = { videoFile };
        return files;
    }
}
