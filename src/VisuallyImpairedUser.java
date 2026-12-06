public class VisuallyImpairedUser extends User {

    public VisuallyImpairedUser(String id, String fullName, String email, String passwordSalt, String passwordHash) {
        super(id, fullName, email, passwordSalt, passwordHash);
    }

    @Override
    public String getRole() {
        return "VISUALLY_IMPAIRED";
    }
    
}
