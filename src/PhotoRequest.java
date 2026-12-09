public class PhotoRequest extends HelpRequest {
    private String[] photoFiles = new String[3];
    private int photoCount = 0;

    public PhotoRequest(String id, String requesterId, String requesterName, String description, long createdAt) {
        super(id, requesterId, requesterName, description, createdAt);
    }

    public void addPhoto(String fileName) throws InvalidMediaException {
        if (photoCount == photoFiles.length) {
            throw new InvalidMediaException("You can add up to 3 photos.");
        }
        photoFiles[photoCount] = fileName;
        photoCount++;
    }

    public int getPhotoCount() {
        return photoCount;
    }

    @Override
    public String getType() {
        return "PHOTO";
    }

    @Override
    public String[] getMediaFiles() {
        String[] files = new String[photoCount];
        for (int i = 0; i < photoCount; i++) {
            files[i] = photoFiles[i];
        }
        return files;
    }
}
