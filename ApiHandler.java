import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import java.io.*;
import java.net.URI;
import java.nio.file.Files;
import java.util.*;

public class ApiHandler implements HttpHandler {
    private final ReservationSystem system = new ReservationSystem();

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod();
        URI uri = exchange.getRequestURI();
        String path = uri.getPath();

        if (method.equalsIgnoreCase("GET") && path.equals("/api/trains")) {
            writeJson(exchange, system.listTrainsJson());
            return;
        }

        if (method.equalsIgnoreCase("GET") && path.startsWith("/api/bookings/")) {
            String train = path.substring("/api/bookings/".length());
            writeJson(exchange, system.listTrainBookingsJson(train));
            return;
        }

        if (method.equalsIgnoreCase("POST") && path.equals("/api/book")) {
            String body = new String(exchange.getRequestBody().readAllBytes(), "UTF-8");
            Map<String,String> m = parseJson(body);
            String train = m.get("train");
            String name = m.get("name");
            String contact = m.get("contact");
            Optional<Integer> seat = system.book(train, new Passenger(name, contact));
            if (seat.isPresent()) writeJson(exchange, String.format("{\"seat\":%d}", seat.get()));
            else writeStatus(exchange, 400, "{\"error\":\"booking failed\"}");
            return;
        }

        if (method.equalsIgnoreCase("POST") && path.equals("/api/cancel")) {
            String body = new String(exchange.getRequestBody().readAllBytes(), "UTF-8");
            Map<String,String> m = parseJson(body);
            String train = m.get("train");
            int seat = Integer.parseInt(m.getOrDefault("seat","0"));
            boolean ok = system.cancel(train, seat);
            writeJson(exchange, String.format("{\"ok\":%b}", ok));
            return;
        }

        writeStatus(exchange, 404, "{\"error\":\"not found\"}");
    }

    private void writeJson(HttpExchange ex, String s) throws IOException {
        byte[] b = s.getBytes("UTF-8");
        ex.getResponseHeaders().add("Content-Type","application/json; charset=utf-8");
        ex.sendResponseHeaders(200,b.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(b); }
    }

    private void writeStatus(HttpExchange ex, int code, String s) throws IOException {
        byte[] b = s.getBytes("UTF-8");
        ex.getResponseHeaders().add("Content-Type","application/json; charset=utf-8");
        ex.sendResponseHeaders(code,b.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(b); }
    }

    // Very tiny JSON parser for flat objects {"a":"b","c":"d"}
    private Map<String,String> parseJson(String s){
        Map<String,String> out = new HashMap<>();
        s = s.trim();
        if (!s.startsWith("{")) return out;
        s = s.substring(1,s.length()-1).trim();
        if (s.isEmpty()) return out;
        String[] parts = s.split(",");
        for (String p: parts){
            String[] kv = p.split(":",2);
            String k = kv[0].trim().replaceAll("^\"|\"$",""), v = kv[1].trim().replaceAll("^\"|\"$","");
            out.put(k,v);
        }
        return out;
    }
}
