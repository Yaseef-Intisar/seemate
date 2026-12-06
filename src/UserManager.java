import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

public class UserManager {

    private User[] users = new User[100];
    private int userCount = 0;
    private final Path storageFile;

    public UserManager() throws IOException {
        Path frontendFolder = Paths.get("Frontend");
        Path projectFolder = Files.isDirectory(frontendFolder) ? Paths.get(".") : Paths.get("..");
        storageFile = projectFolder.resolve(Paths.get("data", "users.txt")).toAbsolutePath().normalize();
        loadUsers();
    }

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

                if (id.isEmpty() || fullName.isEmpty() || email.isEmpty() || password.isEmpty()) {

                    throw new InvalidRegistrationException("Please fill in every box.");
                }

                if (!email.contains("@")) {
                    throw new InvalidRegistrationException("Please enter a valid email address.");
                }

                if (!password.equals(confirmPassword)) {
                    throw new InvalidRegistrationException("Passwords do not match.");
                }

                if (password.length() < 6 || !password.matches(".*[a-zA-Z].*") || !password.matches(".*\\d.*")) {
                    throw new InvalidRegistrationException("Password must be at least 6 characters and contain letters and numbers.");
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

                String passwordSalt = PasswordUtil.createSalt();
                String passwordHash = PasswordUtil.hash(password, passwordSalt);
                User u;
                if (role.equals("VOLUNTEER")) {
                    u = new Volunteer(id, fullName, email, passwordSalt, passwordHash, false, 0);
                } else {
                    u = new VisuallyImpairedUser(id, fullName, email, passwordSalt, passwordHash);
                }
                saveUsers(u);
                addUser(u);
                return u;
    }

    private void loadUsers() throws IOException {
        if (!Files.exists(storageFile)) {
            return;
        }
        List<String> lines = Files.readAllLines(storageFile, StandardCharsets.UTF_8);
        for (int lineNumber = 0; lineNumber < lines.size(); lineNumber++) {
            String[] fields = lines.get(lineNumber).split("\t", -1);
            try {
                if (fields.length != 7 && fields.length != 8) {
                    throw new IllegalArgumentException("Invalid account record");
                }
                String role = fields[0];
                String id = decode(fields[1]);
                String fullName = decode(fields[2]);
                String email = decode(fields[3]);
                String salt = fields[4];
                String hash = fields[5];
                User user;
                if (role.equals("VOLUNTEER") && fields.length == 8) {
                    user = new Volunteer(id, fullName, email, salt, hash,
                            Boolean.parseBoolean(fields[6]), Integer.parseInt(fields[7]));
                } else if (role.equals("VISUALLY_IMPAIRED") && fields.length == 7) {
                    user = new VisuallyImpairedUser(id, fullName, email, salt, hash);
                } else {
                    throw new IllegalArgumentException("Invalid account role");
                }
                if (userCount == users.length) {
                    throw new IOException("User limit reached in " + storageFile);
                }
                users[userCount++] = user;
            } catch (IllegalArgumentException e) {
                throw new IOException("Invalid account data on line " + (lineNumber + 1)
                        + " in " + storageFile, e);
            }
        }
    }

    private void saveUsers(User newUser) {
        List<String> lines = new ArrayList<>();
        for (int i = 0; i < userCount; i++) {
            lines.add(encodeUser(users[i]));
        }
        lines.add(encodeUser(newUser));

        Path temporaryFile = storageFile.resolveSibling(storageFile.getFileName() + ".tmp");
        try {
            Files.createDirectories(storageFile.getParent());
            Files.write(temporaryFile, lines, StandardCharsets.UTF_8);
            try {
                Files.move(temporaryFile, storageFile, StandardCopyOption.REPLACE_EXISTING,
                        StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temporaryFile, storageFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            try {
                Files.deleteIfExists(temporaryFile);
            } catch (IOException cleanupError) {
                e.addSuppressed(cleanupError);
            }
            throw new IllegalStateException("Could not save user accounts to " + storageFile, e);
        }
    }

    private String encodeUser(User user) {
        String record = user.getRole() + "\t"
                + encode(user.getId()) + "\t"
                + encode(user.getFullName()) + "\t"
                + encode(user.getEmail()) + "\t"
                + user.getPasswordSalt() + "\t"
                + user.getPasswordHash();
        if (user instanceof Volunteer) {
            Volunteer volunteer = (Volunteer) user;
            record += "\t" + volunteer.hasAgreedToGuidelines() + "\t" + volunteer.getPeopleHelped();
        } else {
            record += "\t";
        }
        return record;
    }

    private static String encode(String value) {
        return Base64.getEncoder().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }

    private static String decode(String value) {
        return new String(Base64.getDecoder().decode(value), StandardCharsets.UTF_8);
    }
}
