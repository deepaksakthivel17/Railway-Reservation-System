public class ExamplePrinter {
    public static void main(String[] args) {
        ReservationSystem rs = new ReservationSystem();
        System.out.println("--- Trains ---");
        System.out.println(rs.listTrainsJson());
        System.out.println("--- Bookings for 100A ---");
        System.out.println(rs.listTrainBookingsJson("100A"));
        System.out.println("--- Bookings for 200B ---");
        System.out.println(rs.listTrainBookingsJson("200B"));
        System.out.println("--- Bookings for 300C ---");
        System.out.println(rs.listTrainBookingsJson("300C"));
    }
}
