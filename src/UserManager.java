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

    
    



}
