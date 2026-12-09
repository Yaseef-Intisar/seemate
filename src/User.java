public abstract class User {
    private String id;
    private String fullName;
    private String email;
    private String password;

    public User(String id, String fullName, String email, String password) {
        this.id = id;
        this.fullName = fullName; 
        this.email = email;
        this.password = password;
    }

    public String getId() {
        return id;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public boolean checkPassword(String attempt) {
        return password.equals(attempt);
    }

    public String getFirstName() {
        String[] parts = fullName.split(" ");
        return parts [0];
    }

    public abstract String getRole();

    public String toFileLine() {
        return getRole() + "|" + id + "|" + FileManager.clean(fullName) + "|" + FileManager.clean(email) + "|" + FileManager.clean(password);
    }

   
}
