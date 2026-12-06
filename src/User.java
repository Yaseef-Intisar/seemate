public abstract class User {
    private String id;
    private String fullName;
    private String email;
    private String passwordSalt;
    private String passwordHash;

    public User(String id, String fullName, String email, String passwordSalt, String passwordHash) {
        this.id = id;
        this.fullName = fullName;
        this.email = email;
        this.passwordSalt = passwordSalt;
        this.passwordHash = passwordHash;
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

    String getPasswordSalt() {
        return passwordSalt;
    }

    String getPasswordHash() {
        return passwordHash;
    }

    public boolean checkPassword(String attempt) {
        return PasswordUtil.verify(attempt, passwordSalt, passwordHash);
    }

    public String getFirstName() {
        String[] parts = fullName.split(" ");
        return parts[0];
    }

    public abstract String getRole();

   
}
