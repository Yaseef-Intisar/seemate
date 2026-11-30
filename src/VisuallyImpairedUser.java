public class VisuallyImpairedUser extends User {

    public VisuallyImpairedUser(String id, String fullName, String email, String password) {
        super(id, fullName, email, password);
    }

    @Override
    public String getRole() {
        return "VISUALLY_IMPAIRED";
    }
    
}
