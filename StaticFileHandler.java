import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import java.io.*;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;

public class StaticFileHandler implements HttpHandler {
    private final String root;
    public StaticFileHandler(String root) { this.root = root; }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        URI uri = exchange.getRequestURI();
        String path = uri.getPath();
        if (path.equals("/")) path = "/index.html";
        Path p = Path.of(root + path);
        if (!Files.exists(p) || Files.isDirectory(p)) {
            String not = "Not found";
            exchange.sendResponseHeaders(404, not.length());
            try (OutputStream os = exchange.getResponseBody()) { os.write(not.getBytes()); }
            return;
        }
        byte[] b = Files.readAllBytes(p);
        String ct = Files.probeContentType(p);
        if (ct==null) ct="application/octet-stream";
        exchange.getResponseHeaders().add("Content-Type", ct);
        exchange.sendResponseHeaders(200, b.length);
        try (OutputStream os = exchange.getResponseBody()) { os.write(b); }
    }
}
