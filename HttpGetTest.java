import java.net.*;
import java.io.*;
public class HttpGetTest {
    public static void main(String[] args) throws Exception {
        URL u = new URL("http://localhost:8000/api/trains");
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setRequestMethod("GET");
        int code = c.getResponseCode();
        System.out.println("Code: " + code);
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()))) {
            String line; while ((line = r.readLine()) != null) System.out.println(line);
        }
    }
}
