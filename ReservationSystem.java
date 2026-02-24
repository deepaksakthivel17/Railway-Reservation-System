import java.util.*;

public class ReservationSystem {
    private final Map<String, Train> trains = new HashMap<>();

    public ReservationSystem() {
        // seed with some trains
        addTrain(new Train("100A", "Express A", "CityX", "CityY", "09:30", "13:45", "2025-10-14", 5, 500.0));
        addTrain(new Train("200B", "Express B", "CityA", "CityB", "15:00", "18:30", "2025-10-14", 3, 750.0));
        // add a sample train with larger capacity to hold example reservations
        addTrain(new Train("300C", "Sample Express", "Metro1", "Metro2", "08:00", "12:00", "2025-10-14", 30, 650.0));
        seedExampleReservations();
    }

    private void seedExampleReservations() {
        // create 10 example reservations across trains
        String[] names = {"Asha","Raj","Priya","Vikram","Deepa","Sameer","Neha","Rohit","Anita","Karan"};
        String[] contacts = {"asha@example.com","raj@example.com","priya@example.com","vikram@example.com","deepa@example.com","sameer@example.com","neha@example.com","rohit@example.com","anita@example.com","karan@example.com"};
        String[] trainsArr = {"100A","100A","100A","100A","100A","200B","200B","200B","100A","200B"};
        for (int i=0;i<10;i++){
            String tnum = trainsArr[i%trainsArr.length];
            Train t = trains.get(tnum);
            // fallback to 300C if chosen train is full or missing
            if (t==null || t.nextAvailableSeat() < 0) {
                tnum = "300C";
                t = trains.get(tnum);
            }
            if (t==null) continue;
            int seat = t.nextAvailableSeat();
            if (seat<0) continue;
            Reservation r = new Reservation(new Passenger(names[i], contacts[i]), tnum, seat, t.getDestination(), t.getPrice());
            t.bookSeat(r);
        }
    }

    public void addTrain(Train t) {
        trains.put(t.getTrainNumber(), t);
    }

    public Optional<Integer> book(String trainNumber, Passenger p) {
        Train t = trains.get(trainNumber);
        if (t == null) return Optional.empty();
        // reserve next seat and attach destination and price
        int next = t.nextAvailableSeat();
        if (next < 0) return Optional.empty();
        Reservation r = new Reservation(p, trainNumber, next, t.getDestination(), t.getPrice());
        return t.bookSeat(r);
    }

    public boolean cancel(String trainNumber, int seatNumber) {
        Train t = trains.get(trainNumber);
        if (t == null) return false;
        return t.cancelSeat(seatNumber);
    }

    public List<String> listTrainBookings(String trainNumber) {
        Train t = trains.get(trainNumber);
        if (t == null) return Collections.emptyList();
        return t.listBookings();
    }

    public List<String> listTrains() {
        List<String> out = new ArrayList<>();
        for (Train t : trains.values()) {
            out.add(String.format("%s - %s (cap %d)", t.getTrainNumber(), t.getName(), t.getCapacity()));
        }
        out.sort(Comparator.naturalOrder());
        return out;
    }

    // JSON helpers for API
    public String listTrainsJson() {
        StringBuilder sb = new StringBuilder();
        sb.append("[");
        boolean first = true;
        for (Train t : trains.values()) {
            if (!first) sb.append(",");
            first = false;
            sb.append(String.format("{\"number\":\"%s\",\"name\":\"%s\",\"origin\":\"%s\",\"destination\":\"%s\",\"departure\":\"%s\",\"arrival\":\"%s\",\"date\":\"%s\",\"capacity\":%d,\"price\":%.2f,\"seatsAvailable\":%d}",
                    t.getTrainNumber(), t.getName(), t.getOrigin(), t.getDestination(), t.getDepartureTime(), t.getArrivalTime(), t.getDate(), t.getCapacity(), t.getPrice(), (t.getCapacity() - t.getBookings().size())));
        }
        sb.append("]");
        return sb.toString();
    }

    public String listTrainBookingsJson(String trainNumber) {
        Train t = trains.get(trainNumber);
        if (t == null) return "[]";
        StringBuilder sb = new StringBuilder(); sb.append("[");
        boolean first = true;
        for (Map.Entry<Integer, Reservation> e : t.getBookings().entrySet()) {
            if (!first) sb.append(","); first = false;
            Reservation r = e.getValue();
            sb.append(String.format("{\"seat\":%d,\"name\":\"%s\",\"contact\":\"%s\",\"destination\":\"%s\",\"price\":%.2f,\"date\":\"%s\",\"departure\":\"%s\",\"arrival\":\"%s\",\"pnr\":\"%s\",\"status\":\"%s\",\"coach\":\"%s\"}",
                    e.getKey(), r.getPassenger().getName(), r.getPassenger().getContact(), r.getDestination(), r.getPrice(), t.getDate(), t.getDepartureTime(), t.getArrivalTime(), r.getPnr(), r.getStatus(), r.getCoach()));
        }
        sb.append("]");
        return sb.toString();
    }
}
