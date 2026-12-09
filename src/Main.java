public class Main {
    public static void main(String[] args) throws Exception {
        System.out.println("SeeMate backend starting...");

        UserManager userManager = new UserManager();
        userManager.loadUsers();

        RequestManager requestManager = new RequestManager(userManager);
        requestManager.loadRequests();

        System.out.println("Loaded " + userManager.getUserCount() + " users and " + requestManager.getRequestCount() + " requests");

        Server server = new Server(userManager, requestManager);
        server.start(8080);
    }
}
