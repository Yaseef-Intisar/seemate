public class Main {
    public static void main(String[] args) throws Exception {
        System.out.println("SeeMate backend starting...");

        UserManager userManager = new UserManager();

        Server server = new Server(userManager);
        server.start(8080);
    }
}
