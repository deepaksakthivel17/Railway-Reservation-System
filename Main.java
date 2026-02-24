import java.util.*;

public class Main {
    private static final Scanner scanner = new Scanner(System.in);

    public static void main(String[] args) {
        ReservationSystem system = new ReservationSystem();

        while (true) {
            System.out.println("\n=== Railway Reservation System ===");
            System.out.println("1) List trains");
            System.out.println("2) List train bookings");
            System.out.println("3) Book ticket");
            System.out.println("4) Cancel ticket");
            System.out.println("5) Exit");
            System.out.print("Choose an option: ");

            String opt = scanner.nextLine().trim();
            switch (opt) {
                case "1":
                    listTrains(system);
                    break;
                case "2":
                    listBookings(system);
                    break;
                case "3":
                    bookTicket(system);
                    break;
                case "4":
                    cancelTicket(system);
                    break;
                case "5":
                    System.out.println("Goodbye");
                    return;
                default:
                    System.out.println("Invalid option");
            }
        }
    }

    private static void listTrains(ReservationSystem sys) {
        System.out.println("Available trains:");
        for (String t : sys.listTrains()) System.out.println("  " + t);
    }

    private static void listBookings(ReservationSystem sys) {
        System.out.print("Enter train number: ");
        String tn = scanner.nextLine().trim();
        List<String> b = sys.listTrainBookings(tn);
        if (b.isEmpty()) System.out.println("No bookings or no such train.");
        else {
            System.out.println("Bookings for " + tn + ":");
            for (String s : b) System.out.println("  " + s);
        }
    }

    private static void bookTicket(ReservationSystem sys) {
        System.out.print("Enter train number: ");
        String tn = scanner.nextLine().trim();
        System.out.print("Passenger name: ");
        String name = scanner.nextLine().trim();
        System.out.print("Contact (phone/email): ");
        String contact = scanner.nextLine().trim();

        Passenger p = new Passenger(name, contact);
        Optional<Integer> seat = sys.book(tn, p);
        if (seat.isPresent()) System.out.println("Booked seat #" + seat.get() + " on " + tn);
        else System.out.println("Booking failed: train full or not found.");
    }

    private static void cancelTicket(ReservationSystem sys) {
        System.out.print("Enter train number: ");
        String tn = scanner.nextLine().trim();
        System.out.print("Enter seat number to cancel: ");
        String s = scanner.nextLine().trim();
        try {
            int seat = Integer.parseInt(s);
            boolean ok = sys.cancel(tn, seat);
            System.out.println(ok ? "Cancellation successful" : "Cancellation failed");
        } catch (NumberFormatException e) {
            System.out.println("Invalid seat number");
        }
    }
}
