public class Main {
    public static void main(String[] args) throws Exception {
        System.out.println("SeeMate backend starting...");

        UserManager userManager = new UserManager();
        RequestManager requestManager = new RequestManager(userManager);

        Server server = new Server(userManager, requestManager);
        server.start(8080);
    }
}
