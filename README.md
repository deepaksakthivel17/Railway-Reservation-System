Railway Reservation System (Java)

Files:
- Main.java: CLI menu and entry point
- Train.java, Passenger.java, Reservation.java, ReservationSystem.java: model and system logic

How to compile and run (Windows PowerShell):

javac -d . *.java
java Main

What it does:
- Lists seeded trains
- Lets you book a seat by train number (e.g., 100A)
- Lets you list bookings per train and cancel by seat number

Notes / next steps:
- Persistence (file/DB) not included — all data is in-memory and resets each run
- Add validation, seat classes, multi-ticket booking, PNR generation if needed

Web UI:
- index.html, styles.css, app.js provide a small web-based UI storing data in browser localStorage.

To open the web UI:
1) Open `index.html` in a browser, or
2) Run a simple local server from the project folder (recommended) e.g. PowerShell:

	python -m http.server 8000

Then open http://localhost:8000 in your browser.

Java HTTP server (serves the web UI + REST API):

Files created for the Java server:
- ServerMain.java — entry point (starts a small HttpServer on port 8000)
- ApiHandler.java — handles /api/* endpoints (list trains, bookings, book, cancel)
- StaticFileHandler.java — serves static files (index.html, app.js, styles.css)
- Train.java, Passenger.java, Reservation.java, ReservationSystem.java — models and logic

To compile and run the Java server (Windows PowerShell):

javac -d . *.java
java ServerMain

Then open http://localhost:8000 in a browser. The server will serve the web UI and the API under /api.
