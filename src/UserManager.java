import java.io.File;
import java.io.IOException;
import java.io.PrintWriter;
import java.util.Scanner;

public class UserManager {

    private User[] users = new User[100];
    private int userCount = 0;

    public void addUser(User u) {
        users[userCount] = u;
        userCount++;
    }

    public int getUserCount() {
        return userCount;
    }

    public User findUser(String idOrEmail) {
        for (int i = 0; i< userCount; i++) {
            if (users[i].getId().equals(idOrEmail) || users[i].getEmail().equals(idOrEmail)){

                return users[i];
            }
        }
        return null;
    }

    public User login(String idOrEmail, String password) throws InvalidLoginException {
        User u = findUser(idOrEmail);

        if (u == null || !u.checkPassword(password)) {
            throw new InvalidLoginException("Wrong username or password");
        }
        return u;
    }

    public User register(String role, String id, String fullName, String email, String password, String confirmPassword)  

            throws InvalidRegistrationException, UserAlreadyExistsException {

                if(id.isEmpty() || fullName.isEmpty() || email.isEmpty() || password.isEmpty()) {

                    throw new InvalidRegistrationException("Please fill in every box.");
                }

                if (!email.contains("@")) {
                    throw new InvalidRegistrationException("Please enter a valid email address.");
                }

                if (!password.equals(confirmPassword)) {
                    throw new InvalidRegistrationException("Passwords do not match.");
                }

                        if (password.length() < 6) {
            throw new InvalidRegistrationException("Password must be at least 6 characters.");
                }   

                if (findUser(id) != null) {
                    throw new UserAlreadyExistsException("That user ID is already taken.");
                }

                if (findUser(email) != null) {
                    throw new UserAlreadyExistsException("That email is already registered.");
                }

                if (userCount == users.length) {
                    throw new InvalidRegistrationException("User limit reached. Cannot register more users.");
                }

                User u;
                if (role.equals("VOLUNTEER")) {
                    u = new Volunteer(id, fullName, email, password, false, 0);
                } else {
                    u = new VisuallyImpairedUser(id, fullName, email, password);
                }
                addUser(u);
                return u;


                }

    public Volunteer agreeToGuidelines(String userId) throws NotAllowedException {
        User u = findUser(userId);
        if (!(u instanceof Volunteer)) {
            throw new NotAllowedException("Only volunteers can agree to the guidelines.");
        }
        Volunteer v = (Volunteer) u;
        v.agreeToGuidelines();
        return v;
    }

    public void saveUsers() throws IOException {
        PrintWriter out = new PrintWriter(FileManager.getFile("users.txt"), "UTF-8");
        for (int i = 0; i < userCount; i++) {
            out.println(users[i].toFileLine());
        }
        out.close();
    }

    public void loadUsers() throws IOException {
        File file = FileManager.getFile("users.txt");
        if (!file.exists()) {
            return;
        }

        Scanner in = new Scanner(file, "UTF-8");
        while (in.hasNextLine()) {
            String line = in.nextLine();
            if (!line.isEmpty()) {
                String[] parts = line.split("\\|");
                User u;
                if (parts[0].equals("VOLUNTEER")) {
                    boolean agreed = Boolean.parseBoolean(parts[5]);
                    int helped = Integer.parseInt(parts[6]);
                    u = new Volunteer(parts[1], parts[2], parts[3], parts[4], agreed, helped);
                } else {
                    u = new VisuallyImpairedUser(parts[1], parts[2], parts[3], parts[4]);
                }
                addUser(u);
            }
        }
        in.close();
    }

    

    
    



}
