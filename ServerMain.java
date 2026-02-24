import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.io.IOException;

public class ServerMain {
    public static void main(String[] args) throws IOException {
        int port = 8000;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api", new ApiHandler());
        // serve static files from current directory
        server.createContext("/", new StaticFileHandler("."));
        server.setExecutor(null);
        server.start();
        System.out.println("Server started at http://localhost:" + port);
    }
}
