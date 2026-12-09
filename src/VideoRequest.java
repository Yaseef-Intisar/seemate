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
