import java.util.*;

public class Train {
    private final String trainNumber;
    private final String name;
    private final String origin;
    private final String destination;
    private final String departureTime; // e.g. "09:30"
    private final String arrivalTime; // e.g. "13:45"
    private final String date; // e.g. "2025-10-14"
    private final int capacity;
    private final double price; // price per ticket
    private final Map<Integer, Reservation> bookings = new HashMap<>();
    private int nextSeat = 1;

    public Train(String trainNumber, String name, String origin, String destination,
                 String departureTime, String arrivalTime, String date, int capacity, double price) {
        this.trainNumber = trainNumber;
        this.name = name;
        this.origin = origin;
        this.destination = destination;
        this.departureTime = departureTime;
        this.arrivalTime = arrivalTime;
        this.date = date;
        this.capacity = capacity;
        this.price = price;
    }

    public String getTrainNumber() { return trainNumber; }
    public String getName() { return name; }
    public String getOrigin() { return origin; }
    public String getDestination() { return destination; }
    public String getDepartureTime() { return departureTime; }
    public String getArrivalTime() { return arrivalTime; }
    public String getDate() { return date; }
    public int getCapacity() { return capacity; }
    public double getPrice() { return price; }

    public synchronized Optional<Integer> bookSeat(Reservation res) {
        if (bookings.size() >= capacity) return Optional.empty();
        int seat = nextSeat++;
        bookings.put(seat, res);
        return Optional.of(seat);
    }

    public synchronized boolean cancelSeat(int seatNumber) {
        return bookings.remove(seatNumber) != null;
    }

    public synchronized List<String> listBookings() {
        List<String> out = new ArrayList<>();
        for (Map.Entry<Integer, Reservation> e : bookings.entrySet()) {
            out.add(String.format("Seat %d: %s", e.getKey(), e.getValue().brief()));
        }
        out.sort(Comparator.naturalOrder());
        return out;
    }

    // expose a snapshot of bookings for server-side JSON building
    public synchronized Map<Integer, Reservation> getBookings() {
        return new HashMap<>(bookings);
    }

    public synchronized int nextAvailableSeat() {
        if (bookings.size() >= capacity) return -1;
        return nextSeat;
    }

    public synchronized int seatsAvailable() {
        return capacity - bookings.size();
    }
}
