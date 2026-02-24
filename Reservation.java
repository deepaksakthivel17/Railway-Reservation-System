public class Reservation {
    private final Passenger passenger;
    private final String trainNumber;
    private final int seatNumber;
    private final String destination;
    private final double price;
    private final String pnr;
    private final String status; // e.g., "CONFIRMED" or "WAITLISTED"
    private final String coach; // e.g., "A1"

    // Full constructor
    public Reservation(Passenger passenger, String trainNumber, int seatNumber, String destination, double price,
                       String pnr, String status, String coach) {
        this.passenger = passenger;
        this.trainNumber = trainNumber;
        this.seatNumber = seatNumber;
        this.destination = destination;
        this.price = price;
        this.pnr = pnr;
        this.status = status;
        this.coach = coach;
    }

    // Convenience constructor that auto-generates PNR, coach and marks CONFIRMED
    public Reservation(Passenger passenger, String trainNumber, int seatNumber, String destination, double price) {
        this(passenger, trainNumber, seatNumber, destination, price,
                generatePnr(), "CONFIRMED", generateCoach());
    }

    public Passenger getPassenger() { return passenger; }
    public String getTrainNumber() { return trainNumber; }
    public int getSeatNumber() { return seatNumber; }
    public String getDestination() { return destination; }
    public double getPrice() { return price; }
    public String getPnr() { return pnr; }
    public String getStatus() { return status; }
    public String getCoach() { return coach; }

    public String brief() {
        return String.format("%s (%s) - Seat %d %s coach %s PNR:%s %s @%.2f",
                passenger.getName(), passenger.getContact(), seatNumber, destination, coach, pnr, status, price);
    }

    private static String generatePnr() {
        int n = 100000 + (int)(Math.random() * 900000);
        return String.valueOf(n);
    }

    private static String generateCoach() {
        char c = (char)('A' + (int)(Math.random()*3));
        int num = 1 + (int)(Math.random()*10);
        return String.format("%c%d", c, num);
    }
}
