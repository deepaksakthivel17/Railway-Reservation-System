// Store for managing application state
const store = {
    trains: {},
    bookings: new Map(),
    selectedTab: 'search',
    searchQuery: '',
    // simulation controls
    simulateMode: false,
    simulatedNow: null
};

// Rate per kilometer (₹ per km) - change this value to adjust fare calculation
const RATE_PER_KM = 5; // ₹5 per km
// Seat class multipliers
const CLASS_MULTIPLIERS = {
    'Sleeper': 1.0,
    'AC': 1.5,
    'First': 2.0
};
// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
    loadInitialData();
});

function initializeApp() {
    // Load initial data from localStorage
    store.trains = loadTrainsFromStorage();
    // If load returned empty object (corrupt or cleared storage), ensure we have seed data
    if (!store.trains || Object.keys(store.trains).length === 0) {
        store.trains = seedData().trains;
        // persist seeded data so subsequent loads are consistent
        localStorage.setItem('railway_data_v1', JSON.stringify({ trains: store.trains }));
    }
    // Load users (phone as id + OTP as password)
    store.users = loadUsersFromStorage();
    // Load current user session if any
    store.currentUser = localStorage.getItem('railway_current_user') || null;
    
    // Initialize tabs
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Initialize search
    const searchInput = document.querySelector('.search-box input');
    searchInput.addEventListener('input', (e) => {
        store.searchQuery = e.target.value.toLowerCase();
        filterTrains();
    });

    // initialize login UI state
    showLoginState();

    // start automatic refresh of live statuses every 30 seconds
    setInterval(() => {
        refreshLiveStatuses();
    }, 30000);
}

function setupEventListeners() {
    // Form submissions
    document.getElementById('bookForm').addEventListener('submit', handleBooking);
    document.getElementById('cancelForm').addEventListener('submit', handleCancellation);
    
    // Search form
    document.getElementById('search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        handleSearch();
    });

    // Train selection change
    document.getElementById('bookTrain')?.addEventListener('change', (e) => 
        showBookings(e.target.value)
    );

    // Login form buttons
    document.getElementById('sendOtpBtn')?.addEventListener('click', () => {
        const phone = document.getElementById('loginPhone').value.trim();
        sendOtp(phone);
    });
    document.getElementById('loginBtn')?.addEventListener('click', () => {
        const phone = document.getElementById('loginPhone').value.trim();
        const otp = document.getElementById('loginOtp').value.trim();
        handleLogin(phone, otp);
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
        handleLogout();
    });

    // Clear search button
    document.getElementById('clearSearch')?.addEventListener('click', () => {
        const src = document.getElementById('search-source');
        const dst = document.getElementById('search-destination');
        const dt = document.getElementById('search-date');
        if (src) src.value = '';
        if (dst) dst.value = '';
        if (dt) dt.value = '';
        // reset to full train list
        renderTrainList();
    });
    // Show all bookings
    document.getElementById('showAllBookingsBtn')?.addEventListener('click', () => showAllBookings());
    // quick train name/ID search
    document.getElementById('trainNameSearch')?.addEventListener('input', (e) => {
        store.searchQuery = e.target.value.toLowerCase();
        filterTrains();
    });

    // Simulation controls (simulate time)
    const simToggle = document.getElementById('simulateToggle');
    const simDt = document.getElementById('simulateDatetime');
    const simApply = document.getElementById('applySimBtn');
    const simReset = document.getElementById('resetSimBtn');
    const simInfo = document.getElementById('simulateInfo');
    if (simToggle) {
        simToggle.addEventListener('change', (e) => {
            store.simulateMode = !!e.target.checked;
            if (!store.simulateMode) {
                store.simulatedNow = null;
                if (simInfo) { simInfo.style.display = 'none'; }
            } else {
                // if toggled on, try to read datetime value
                if (simDt && simDt.value) store.simulatedNow = simDt.value;
                if (simInfo) { simInfo.style.display = 'block'; simInfo.textContent = `Simulated time: ${store.simulatedNow || 'not set'}`; }
            }
            refreshLiveStatuses();
        });
    }
    if (simApply) {
        simApply.addEventListener('click', () => {
            if (simDt && simDt.value) {
                store.simulatedNow = simDt.value;
                store.simulateMode = true;
                if (simToggle) simToggle.checked = true;
                if (simInfo) { simInfo.style.display = 'block'; simInfo.textContent = `Simulated time: ${store.simulatedNow}`; }
                refreshLiveStatuses();
                showMessage('Simulated time applied', true);
            } else {
                showMessage('Pick a date & time to simulate', false);
            }
        });
    }
    if (simReset) {
        simReset.addEventListener('click', () => {
            store.simulateMode = false;
            store.simulatedNow = null;
            if (simToggle) simToggle.checked = false;
            if (simInfo) { simInfo.style.display = 'none'; }
            if (simDt) simDt.value = '';
            refreshLiveStatuses();
            showMessage('Simulation reset to real time', true);
        });
    }
}

function loadInitialData() {
    // If there is no users/trains stored yet, seed example bookings
    if (!localStorage.getItem('railway_users_v1')) {
        store.users = seedUsers();
        saveUsersToStorage();
    }
    // If trains were empty (fresh seed), ensure example bookings exist
    if (!localStorage.getItem('railway_data_v1')) {
        seedBookingsForTrains(store.trains, store.users || seedUsers());
        saveToStorage();
    }

    // Migrate existing bookings' dates to match current train dates
    migrateBookingDates();

    renderTrainList();
    populateSelects();
}

// Ensure each booking and waitlist entry has the train's date (useful after changing seed dates)
function migrateBookingDates() {
    const dataRaw = localStorage.getItem('railway_data_v1');
    if (!dataRaw) return; // nothing to migrate
    let changed = false;
    try {
        const data = JSON.parse(dataRaw);
        const trains = data.trains || {};
        Object.keys(trains).forEach(tnum => {
            const train = trains[tnum];
            if (!train) return;
            const trainDate = train.date;
            // update bookings
            if (train.bookings) {
                Object.keys(train.bookings).forEach(s => {
                    const b = train.bookings[s];
                    if (b && b.date !== trainDate) {
                        b.date = trainDate;
                        changed = true;
                    }
                });
            }
            // update waitlist entries
            if (train.waitlist) {
                train.waitlist.forEach(w => {
                    if (w && w.date !== trainDate) {
                        w.date = trainDate;
                        changed = true;
                    }
                });
            }
        });

        if (changed) {
            // write back to storage
            localStorage.setItem('railway_data_v1', JSON.stringify(data));
            // reload in-memory store to reflect changes
            store.trains = loadTrainsFromStorage();
        }
    } catch (e) {
        // ignore parse errors
        console.warn('Could not migrate booking dates:', e);
    }
}

// --- Users storage ---
function loadUsersFromStorage() {
    const raw = localStorage.getItem('railway_users_v1');
    if (!raw) return seedUsers();
    try { return JSON.parse(raw); } catch (e) { return seedUsers(); }
}

function saveUsersToStorage() {
    if (!store.users) store.users = {};
    localStorage.setItem('railway_users_v1', JSON.stringify(store.users));
}

function seedUsers() {
    // 10 example Tamil names with phone numbers and OTP passwords
    return {
        '9876500001': { phone: '9876500001', name: 'Arun Kumar', otp: '1234' },
        '9876500002': { phone: '9876500002', name: 'Priya R', otp: '2345' },
        '9876500003': { phone: '9876500003', name: 'Karthik', otp: '3456' },
        '9876500004': { phone: '9876500004', name: 'Meena S', otp: '4567' },
        '9876500005': { phone: '9876500005', name: 'Vijay', otp: '5678' },
        '9876500006': { phone: '9876500006', name: 'Lakshmi', otp: '6789' },
        '9876500007': { phone: '9876500007', name: 'Ramesh', otp: '7890' },
        '9876500008': { phone: '9876500008', name: 'Anitha', otp: '8901' },
        '9876500009': { phone: '9876500009', name: 'Suresh', otp: '9012' },
        '9876500010': { phone: '9876500010', name: 'Divya', otp: '0123' }
    };
}

// --- Example bookings seeded across the trains (one per train) ---
function seedBookingsForTrains(trains, users) {
    // assign first user to each train seat 1
    const userKeys = Object.keys(users);
    let idx = 0;
    Object.values(trains).forEach(train => {
        if (!train.bookings) train.bookings = {};
        const phone = userKeys[idx % userKeys.length];
        const user = users[phone];
        const seatNo = 1;
        const pnr = `${train.number}-${phone.slice(-4)}-${seatNo}`;
        train.bookings[seatNo] = {
            name: user.name,
            contact: phone,
            userId: phone,
            pnr: pnr,
            status: 'Confirmed',
            seatNumber: seatNo,
            fare: computePrice(train)
        };
        idx++;
    });
}

// Storage functions
function loadTrainsFromStorage() {
    const raw = localStorage.getItem('railway_data_v1');
    if (!raw) return seedData().trains;
    try {
        return JSON.parse(raw).trains;
    } catch (e) {
        return seedData().trains;
    }
}

function saveToStorage() {
    localStorage.setItem('railway_data_v1', JSON.stringify({ trains: store.trains }));
    // also persist users
    saveUsersToStorage();
}

function seedData() {
    return {
        trains: {
            // 10 example trains serving Tamil Nadu routes (distances in km)
            'TN001': {
                number: 'TN001', name: 'Vaigai Express', origin: 'Chennai', destination: 'Madurai', departure: '06:00', arrival: '12:30', date: '2025-11-22', capacity: 100, distance: 460, price: 460 * RATE_PER_KM, bookings: {}, coach: 'A1',
                routeStops: [
                    { name: 'Chennai Egmore', km: 0 },
                    { name: 'Tambaram', km: 30 },
                    { name: 'Villupuram', km: 150 },
                    { name: 'Trichy', km: 300 },
                    { name: 'Madurai', km: 460 }
                ]
            },
            'TN002': {
                number: 'TN002', name: 'Kovai Express', origin: 'Chennai', destination: 'Coimbatore', departure: '07:30', arrival: '15:00', date: '2025-11-23', capacity: 100, distance: 495, price: 495 * RATE_PER_KM, bookings: {}, coach: 'A1',
                routeStops: [
                    { name: 'Chennai Egmore', km: 0 },
                    { name: 'Arakkonam', km: 70 },
                    { name: 'Salem', km: 300 },
                    { name: 'Erode', km: 420 },
                    { name: 'Coimbatore', km: 495 }
                ]
            },
            'TN003': {
                number: 'TN003', name: 'Cholan Express', origin: 'Chennai', destination: 'Tiruchirappalli', departure: '08:00', arrival: '12:00', date: '2025-11-24', capacity: 80, distance: 330, price: 330 * RATE_PER_KM, bookings: {}, coach: 'B1',
                routeStops: [
                    { name: 'Chennai Egmore', km: 0 },
                    { name: 'Villupuram', km: 150 },
                    { name: 'Trichy', km: 330 }
                ]
            },
            'TN004': {
                number: 'TN004', name: 'Rameswaram Express', origin: 'Madurai', destination: 'Rameswaram', departure: '10:00', arrival: '13:30', date: '2025-11-25', capacity: 60, distance: 170, price: 170 * RATE_PER_KM, bookings: {}, coach: 'A2',
                routeStops: [
                    { name: 'Madurai', km: 0 },
                    { name: 'Ramanathapuram', km: 120 },
                    { name: 'Rameswaram', km: 170 }
                ]
            },
            'TN005': {
                number: 'TN005', name: 'Coimbatore Passenger', origin: 'Coimbatore', destination: 'Erode', departure: '09:00', arrival: '11:00', date: '2025-11-26', capacity: 120, distance: 100, price: 100 * RATE_PER_KM, bookings: {}, coach: 'C1',
                routeStops: [
                    { name: 'Coimbatore', km: 0 },
                    { name: 'Erode', km: 100 }
                ]
            },
            'TN006': {
                number: 'TN006', name: 'Salem Express', origin: 'Salem', destination: 'Chennai', departure: '06:45', arrival: '11:30', date: '2025-11-27', capacity: 90, distance: 350, price: 350 * RATE_PER_KM, bookings: {}, coach: 'B2',
                routeStops: [
                    { name: 'Salem', km: 0 },
                    { name: 'Tiruppur', km: 180 },
                    { name: 'Chennai', km: 350 }
                ]
            },
            'TN007': {
                number: 'TN007', name: 'Tuticorin Passenger', origin: 'Tirunelveli', destination: 'Nagercoil', departure: '14:00', arrival: '16:00', date: '2025-11-28', capacity: 80, distance: 80, price: 80 * RATE_PER_KM, bookings: {}, coach: 'D1',
                routeStops: [
                    { name: 'Tirunelveli', km: 0 },
                    { name: 'Nagercoil', km: 80 }
                ]
            },
            'TN008': {
                number: 'TN008', name: 'Vellore Shuttle', origin: 'Vellore', destination: 'Chennai', departure: '07:00', arrival: '09:30', date: '2025-11-29', capacity: 70, distance: 140, price: 140 * RATE_PER_KM, bookings: {}, coach: 'E1',
                routeStops: [
                    { name: 'Vellore', km: 0 },
                    { name: 'Chengalpattu', km: 80 },
                    { name: 'Chennai', km: 140 }
                ]
            },
            'TN009': {
                number: 'TN009', name: 'Thanjavur Local', origin: 'Thanjavur', destination: 'Tiruchirappalli', departure: '12:00', arrival: '13:15', date: '2025-11-30', capacity: 60, distance: 55, price: 55 * RATE_PER_KM, bookings: {}, coach: 'F1',
                routeStops: [
                    { name: 'Thanjavur', km: 0 },
                    { name: 'Tiruchirappalli', km: 55 }
                ]
            },
            'TN010': {
                number: 'TN010', name: 'Nagercoil - Trivandrum Link', origin: 'Nagercoil', destination: 'Trivandrum', departure: '05:30', arrival: '07:30', date: '2025-12-01', capacity: 50, distance: 95, price: 95 * RATE_PER_KM, bookings: {}, coach: 'G1',
                routeStops: [
                    { name: 'Nagercoil', km: 0 },
                    { name: 'Kanyakumari', km: 40 },
                    { name: 'Trivandrum', km: 95 }
                ]
            }
        }
    };
}

// Tab switching
function switchTab(tabName) {
    store.selectedTab = tabName;
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.style.display = content.dataset.tab === tabName ? 'block' : 'none';
    });
}

// Train management
function renderTrainList() {
    const list = document.getElementById('trainList');
    if (!list) return;
    
    list.innerHTML = '';
    const allTrains = Object.values(store.trains || {});
    if (!allTrains || allTrains.length === 0) {
        list.innerHTML = '<div class="message">No trains available. Try clearing storage or reloading the app.</div>';
        return;
    }

    allTrains.forEach(train => {
        const availableSeats = train.capacity - Object.keys(train.bookings || {}).length;
        const item = document.createElement('div');
        item.className = 'train-item';
        item.innerHTML = `
            <h4>${train.number} - ${train.name}</h4>
            <div class="train-details">
                <div class="detail-item">
                    <strong>From:</strong> ${train.origin}
                </div>
                <div class="detail-item">
                    <strong>To:</strong> ${train.destination}
                </div>
                <div class="detail-item">
                    <strong>Departure:</strong> ${train.departure}
                </div>
                <div class="detail-item">
                    <strong>Arrival:</strong> ${train.arrival}
                </div>
                <div class="detail-item">
                    <strong>Live Status:</strong> ${getLiveStatusString(train)}
                </div>
                <div class="detail-item">
                    <strong>Location:</strong> ${getCurrentLocationString(train)}
                </div>
                <div class="detail-item">
                    <strong>Fare (1 seat):</strong> ₹${computePrice(train)}
                </div>
                <div class="detail-item">
                    <strong>Available Seats:</strong> ${availableSeats}
                </div>
                ${train.waitlist && train.waitlist.length ? `<div class="detail-item"><strong>Waiting:</strong> ${train.waitlist.length}</div>` : ''}
            </div>
            ${availableSeats > 0 ? `
                <button class="primary book-btn" onclick="selectTrain('${train.number}')">
                    Book Now
                </button>
            ` : `
                <button class="danger" disabled>
                    Sold Out
                </button>
            `}
        `;
        list.appendChild(item);
    });
}

function populateSelects() {
    const bookTrain = document.getElementById('bookTrain');
    const cancelTrain = document.getElementById('cancelTrain');
    if (!bookTrain || !cancelTrain) return;

    const keys = Object.keys(store.trains || {});
    [bookTrain, cancelTrain].forEach(select => {
        select.innerHTML = '';
        if (keys.length === 0) {
            const opt = document.createElement('option'); opt.value = ''; opt.textContent = 'No trains available'; select.appendChild(opt);
            return;
        }
        keys.forEach(number => {
            const option = document.createElement('option');
            option.value = number;
            option.textContent = `${number} - ${store.trains[number].name}`;
            select.appendChild(option);
        });
    });

    if (bookTrain.value) showBookings(bookTrain.value);
}

function filterTrains() {
    const searchString = store.searchQuery.toLowerCase();
    const filteredTrains = Object.values(store.trains).filter(train => {
        return train.name.toLowerCase().includes(searchString) ||
               train.origin.toLowerCase().includes(searchString) ||
               train.destination.toLowerCase().includes(searchString) ||
               train.number.toLowerCase().includes(searchString);
    });
    
    const list = document.getElementById('trainList');
    if (!list) return;
    
    list.innerHTML = '';
    if (filteredTrains.length === 0) {
        list.innerHTML = '<div class="message">No trains found matching your search.</div>';
        return;
    }
    
    filteredTrains.forEach(train => {
        const availableSeats = train.capacity - Object.keys(train.bookings || {}).length;
        const item = document.createElement('div');
        item.className = 'train-item';
        item.innerHTML = `
            <h4>${train.number} - ${train.name}</h4>
            <div class="train-details">
                <div class="detail-item">
                    <strong>From:</strong> ${train.origin}
                </div>
                <div class="detail-item">
                    <strong>To:</strong> ${train.destination}
                </div>
                <div class="detail-item">
                    <strong>Departure:</strong> ${train.departure}
                </div>
                <div class="detail-item">
                    <strong>Arrival:</strong> ${train.arrival}
                </div>
                <div class="detail-item">
                    <strong>Live Status:</strong> ${getLiveStatusString(train)}
                </div>
                <div class="detail-item">
                    <strong>Fare (1 seat):</strong> ₹${computePrice(train)}
                </div>
                <div class="detail-item">
                    <strong>Available Seats:</strong> ${availableSeats}
                </div>
            </div>
            ${availableSeats > 0 ? `
                <button class="primary book-btn" onclick="selectTrain('${train.number}')">
                    Book Now
                </button>
            ` : `
                <button class="danger" disabled>
                    Sold Out
                </button>
            `}
        `;
        list.appendChild(item);
    });
}

// Booking management
function showBookings(trainNumber) {
    const pane = document.getElementById('bookingsPane');
    if (!pane) return;
    
    const train = store.trains[trainNumber];
    if (!train) {
        pane.innerHTML = '<div class="message error">No such train</div>';
        return;
    }

    const bookings = train.bookings || {};
    const keys = Object.keys(bookings).map(k => parseInt(k)).sort((a,b) => a-b);
    
    if (keys.length === 0) {
        pane.innerHTML = '<div class="message">No bookings for this train</div>';
        return;
    }

    const list = document.createElement('div');
    list.className = 'bookings-list';
    
    keys.forEach(seatNumber => {
        const booking = bookings[seatNumber];
        const card = document.createElement('div');
        card.className = 'booking-card';
        card.innerHTML = `
                <div class="booking-header">
                <span class="pnr">Seat ${seatNumber} — PNR: ${booking.pnr || 'N/A'}</span>
                <span class="status confirmed">${booking.status || 'Confirmed'}</span>
                </div>
                <div class="booking-details">
                    <div><strong>Passenger:</strong> ${booking.name}</div>
                <div><strong>Age/Gender:</strong> ${booking.age || ''} / ${booking.gender || ''}</div>
                <div><strong>Contact:</strong> ${booking.contact}</div>
                <div><strong>Class:</strong> ${booking.seatClass || ''} — <strong>Coach:</strong> ${train.coach}</div>
                <div><strong>Fare:</strong> ₹${booking.fare ?? computePrice(train)}</div>
                </div>
        `;
        list.appendChild(card);
    });
    // show waiting list entries
    if (train.waitlist && train.waitlist.length) {
        const wlHeader = document.createElement('h4'); wlHeader.textContent = 'Waiting List'; list.appendChild(wlHeader);
        train.waitlist.forEach((b, idx) => {
            const w = document.createElement('div'); w.className = 'booking-card';
            w.innerHTML = `
                <div class="booking-header">
                    <span class="pnr">WL ${idx+1} — PNR: ${b.pnr}</span>
                    <span class="status">Waiting</span>
                </div>
                <div class="booking-details">
                    <div><strong>Passenger:</strong> ${b.name}</div>
                    <div><strong>Age/Gender:</strong> ${b.age || ''} / ${b.gender || ''}</div>
                    <div><strong>Class:</strong> ${b.seatClass || ''}</div>
                    <div><strong>Fare:</strong> ₹${b.fare}</div>
                </div>
            `;
            list.appendChild(w);
        });
    }
    
    pane.innerHTML = '';
    pane.appendChild(list);
}

// --- Login / OTP / Dashboard ---
function showLoginState() {
    const display = document.getElementById('currentUserDisplay');
    const logoutBtn = document.getElementById('logoutBtn');
    const loginBtn = document.getElementById('loginBtn');
    const sendBtn = document.getElementById('sendOtpBtn');
    const otpHint = document.getElementById('otpHint');
    const userBookingsPane = document.getElementById('userBookingsPane');

    if (store.currentUser) {
        display.textContent = `Signed in: ${store.currentUser} (${store.users?.[store.currentUser]?.name || 'User'})`;
        logoutBtn.style.display = 'inline-block';
        loginBtn.style.display = 'none';
        sendBtn.style.display = 'none';
        otpHint.style.display = 'none';
        renderUserBookings();
    } else {
        display.textContent = 'Not signed in';
        logoutBtn.style.display = 'none';
        loginBtn.style.display = 'inline-block';
        sendBtn.style.display = 'inline-block';
        userBookingsPane.innerHTML = 'Sign in to see your bookings';
    }
}

function sendOtp(phone) {
    const otpHint = document.getElementById('otpHint');
    if (!phone) { showMessage('Enter phone to send OTP', false); return; }
    const user = store.users?.[phone];
    if (!user) { showMessage('No user found with that phone', false); return; }
    // Simulate sending OTP: show it in the UI for testing (in real app, send via SMS)
    otpHint.style.display = 'block';
    otpHint.className = 'message success';
    otpHint.textContent = `Test OTP for ${phone}: ${user.otp}`;
    showMessage('OTP sent (simulated). Check the hint below.', true);
}

function handleLogin(phone, otp) {
    if (!phone || !otp) { showMessage('Phone and OTP required', false); return; }
    const user = store.users?.[phone];
    if (!user) { showMessage('User not found', false); return; }
    if (String(user.otp) === String(otp)) {
        store.currentUser = phone;
        localStorage.setItem('railway_current_user', phone);
        showMessage('Login successful', true);
        showLoginState();
        // prefill contact in booking form
        const contactEl = document.getElementById('passContact');
        if (contactEl) contactEl.value = phone;
    } else {
        showMessage('Invalid OTP', false);
    }
}

function handleLogout() {
    store.currentUser = null;
    localStorage.removeItem('railway_current_user');
    showMessage('Logged out', true);
    showLoginState();
}

function renderUserBookings() {
    const pane = document.getElementById('userBookingsPane');
    if (!pane) return;
    if (!store.currentUser) { pane.innerHTML = 'Sign in to see your bookings'; return; }

    const user = store.currentUser;
    const userBookings = [];
    Object.values(store.trains).forEach(train => {
        const bookings = train.bookings || {};
        Object.keys(bookings).forEach(k => {
            const b = bookings[k];
            if (b.userId === user || b.contact === user) {
                userBookings.push({ trainNumber: train.number, trainName: train.name, ...b });
            }
        });
    });

    if (userBookings.length === 0) {
        pane.innerHTML = '<div class="message">No bookings found for this user</div>';
        return;
    }

    const list = document.createElement('div');
    list.className = 'bookings-list';
    userBookings.forEach(b => {
        const card = document.createElement('div');
        card.className = 'booking-card';
        card.innerHTML = `
            <div class="booking-header">
                <span class="pnr">PNR: ${b.pnr}</span>
                <span class="status confirmed">${b.status}</span>
            </div>
            <div class="booking-details">
                <div><strong>Train:</strong> ${b.trainNumber} - ${b.trainName}</div>
                <div><strong>Passenger:</strong> ${b.name}</div>
                <div><strong>Seat:</strong> ${b.seatNumber}</div>
                <div><strong>Fare:</strong> ₹${b.fare ?? 'N/A'}</div>
            </div>
        `;
        list.appendChild(card);
    });
    pane.innerHTML = '';
    pane.appendChild(list);
}

function handleBooking(e) {
    e.preventDefault();
    const trainNumber = document.getElementById('bookTrain').value;
    const name = document.getElementById('passName').value.trim();
    const contact = document.getElementById('passContact').value.trim();
    const age = parseInt(document.getElementById('passAge')?.value || '0', 10);
    const gender = document.getElementById('passGender')?.value || '';
    const seatClass = document.getElementById('seatClass')?.value || 'Sleeper';
    const qty = parseInt(document.getElementById('ticketQty')?.value || '1', 10);
    const isStudent = document.getElementById('isStudent')?.checked || false;
    const journeyDate = document.getElementById('journeyDate')?.value || '';
    
    if (!name || !contact) {
        showMessage('Name and contact required', false);
        return;
    }

    const train = store.trains[trainNumber];
    if (!train) {
        showMessage('Invalid train selection', false);
        return;
    }

    // Create multiple bookings if qty>1; apply discounts and manage waitlist
    if (!train.bookings) train.bookings = {};
    if (!train.waitlist) train.waitlist = [];

    const created = [];
    for (let i = 0; i < qty; i++) {
        // compute best discount
        let discount = 0;
        if (qty > 5) discount = Math.max(discount, 0.10); // 10% for >5 tickets
        if (age >= 60) discount = Math.max(discount, 0.15); // senior
        if (isStudent) discount = Math.max(discount, 0.10); // student

        // find next available seat
        let seatNo = null;
        for (let s = 1; s <= train.capacity; s++) {
            if (!train.bookings[s]) { seatNo = s; break; }
        }

        const baseFare = computePriceForClass(train, seatClass);
        const fare = Math.round(baseFare * (1 - discount));

        const bookingObj = {
            name,
            age,
            gender,
            contact,
            userId: store.currentUser || contact,
            seatClass,
            pnr: generatePNR(trainNumber, seatNo || ('WL' + (train.waitlist.length + 1))),
            status: seatNo ? 'Confirmed' : 'Waiting',
            seatNumber: seatNo || null,
            fare,
            date: journeyDate
        };

        if (seatNo) {
            train.bookings[seatNo] = bookingObj;
            created.push({ type: 'confirmed', seat: seatNo, pnr: bookingObj.pnr });
        } else {
            // push to waitlist
            train.waitlist.push(bookingObj);
            created.push({ type: 'waiting', position: train.waitlist.length, pnr: bookingObj.pnr });
        }
    }

    // persist and update UI
    saveToStorage();
    renderTrainList();
    showBookings(trainNumber);
    
    // Reset only some fields but keep contact for convenience
    document.getElementById('passName').value = '';
    document.getElementById('passAge').value = '';
    document.getElementById('passGender').value = 'Male';
    document.getElementById('ticketQty').value = 1;
    document.getElementById('isStudent').checked = false;

    // build confirmation message
    const confirmedCount = created.filter(c => c.type === 'confirmed').length;
    const waitingCount = created.filter(c => c.type === 'waiting').length;
    let msg = `Booked ${confirmedCount} confirmed ticket(s)`;
    if (waitingCount) msg += `, ${waitingCount} on waiting list`;
    msg += ` for train ${trainNumber}.`;
    showMessage(msg, true);
}

function handleCancellation(e) {
    e.preventDefault();
    const trainNumber = document.getElementById('cancelTrain').value;
    const seatNumber = parseInt(document.getElementById('cancelSeat').value, 10);
    const cancelPnr = (document.getElementById('cancelPnr')?.value || '').trim();

    // If PNR provided, search across all trains for that PNR and cancel
    if (cancelPnr) {
        let found = false;
        let foundTrainNum = null;
        let foundSeat = null;
        Object.keys(store.trains).forEach(tnum => {
            const t = store.trains[tnum];
            if (!t || !t.bookings) return;
            Object.keys(t.bookings).forEach(s => {
                const b = t.bookings[s];
                if (b && b.pnr === cancelPnr) {
                    found = true;
                    foundTrainNum = tnum;
                    foundSeat = s;
                }
            });
        });

        if (!found) {
            showMessage('No booking found with that PNR', false);
            return;
        }

        // remove the confirmed booking and attempt to promote from waitlist
        const trainObj = store.trains[foundTrainNum];
        const removed = trainObj.bookings[foundSeat];
        delete trainObj.bookings[foundSeat];
        // promote first in waitlist if any
        if (trainObj.waitlist && trainObj.waitlist.length) {
            const promote = trainObj.waitlist.shift();
            promote.status = 'Confirmed';
            promote.seatNumber = parseInt(foundSeat, 10);
            // keep pnr but now put into bookings
            trainObj.bookings[foundSeat] = promote;
        }
        saveToStorage();
        renderTrainList();
        showBookings(foundTrainNum);
        e.target.reset();
        showMessage(`Successfully cancelled booking PNR ${cancelPnr} (Train ${foundTrainNum} Seat ${foundSeat})`, true);
        return;
    }

    // Otherwise cancel by train+seat as before
    const train = store.trains[trainNumber];
    if (!train) {
        showMessage('Invalid train selection', false);
        return;
    }

    if (!train.bookings?.[seatNumber]) {
        showMessage('No booking found for this seat', false);
        return;
    }

    const removedPnr = train.bookings[seatNumber].pnr;
    delete train.bookings[seatNumber];
    // promote from waitlist if any
    if (train.waitlist && train.waitlist.length) {
        const promote = train.waitlist.shift();
        promote.status = 'Confirmed';
        promote.seatNumber = seatNumber;
        train.bookings[seatNumber] = promote;
    }
    
    // Update storage and UI
    saveToStorage();
    renderTrainList();
    showBookings(trainNumber);
    
    // Reset form and show success message
    e.target.reset();
    showMessage(`Successfully cancelled seat ${seatNumber} on train ${trainNumber} (PNR ${removedPnr})`, true);
}

// Search functionality
function handleSearch() {
    const source = document.getElementById('search-source')?.value.toLowerCase();
    const destination = document.getElementById('search-destination')?.value.toLowerCase();
    
    if (!source || !destination) {
        showMessage('Please enter both source and destination', false);
        return;
    }

    const results = Object.values(store.trains).filter(train => 
        train.origin.toLowerCase().includes(source) &&
        train.destination.toLowerCase().includes(destination)
    );

    if (results.length === 0) {
        showMessage('No trains found for this route', false);
        return;
    }

    store.searchResults = results;
    displaySearchResults(results);
    switchTab('search-results');
}

// Render a provided array of train objects into the main train list
function displaySearchResults(trains) {
    const list = document.getElementById('trainList');
    if (!list) return;
    list.innerHTML = '';
    trains.forEach(train => {
        const availableSeats = train.capacity - Object.keys(train.bookings || {}).length;
        const item = document.createElement('div');
        item.className = 'train-item';
        item.innerHTML = `
            <h4>${train.number} - ${train.name}</h4>
            <div class="train-details">
                <div class="detail-item"><strong>From:</strong> ${train.origin}</div>
                <div class="detail-item"><strong>To:</strong> ${train.destination}</div>
                <div class="detail-item"><strong>Departure:</strong> ${train.departure}</div>
                <div class="detail-item"><strong>Arrival:</strong> ${train.arrival}</div>
                <div class="detail-item"><strong>Live Status:</strong> ${getLiveStatusString(train)}</div>
                <div class="detail-item"><strong>Location:</strong> ${getCurrentLocationString(train)}</div>
                <div class="detail-item"><strong>Fare (1 seat):</strong> ₹${computePrice(train)}</div>
                <div class="detail-item"><strong>Available Seats:</strong> ${availableSeats}</div>
                ${train.waitlist && train.waitlist.length ? `<div class="detail-item"><strong>Waiting:</strong> ${train.waitlist.length}</div>` : ''}
            </div>
            ${availableSeats > 0 ? `
                <button class="primary book-btn" onclick="selectTrain('${train.number}')">Book Now</button>
            ` : `<button class="danger" disabled>Sold Out</button>`}
        `;
        list.appendChild(item);
    });
}

// Utility functions
function computePrice(train) {
    if (!train) return 0;
    const dist = Number(train.distance || 0);
    // default class multiplier 1
    return dist * RATE_PER_KM;
}

function computePriceForClass(train, seatClass) {
    const base = computePrice(train);
    const mult = CLASS_MULTIPLIERS[seatClass] || 1;
    return Math.round(base * mult);
}

function generatePNR(trainNumber, seatNumber) {
    const date = new Date();
    const random = Math.floor(Math.random() * 1000);
    return `${trainNumber}${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2,'0')}${date.getDate().toString().padStart(2,'0')}${seatNumber}${random}`;
}

// --- Live status / ETA utilities ---
function parseDateTime(dateStr, timeStr) {
    // dateStr expected 'YYYY-MM-DD', timeStr 'HH:MM'
    if (!dateStr || !timeStr) return null;
    const iso = `${dateStr}T${timeStr}:00`;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d;
}

function computeTrainProgress(train, now = new Date()) {
    // returns null if cannot compute
    if (!train || !train.date || !train.departure || !train.arrival) return null;
    const depart = parseDateTime(train.date, train.departure);
    const arrive = parseDateTime(train.date, train.arrival);
    if (!depart || !arrive) return null;

    // if arrival is earlier than departure assume same-day; if arrival < depart, add 1 day to arrival
    if (arrive <= depart) {
        arrive.setDate(arrive.getDate() + 1);
    }

    const totalMs = arrive - depart;
    if (now < depart) {
        return { state: 'not-started', minutesToStart: Math.round((depart - now) / 60000), depart, arrive };
    }
    if (now > arrive) {
        return { state: 'completed', minutesSinceArrival: Math.round((now - arrive) / 60000), depart, arrive };
    }

    // in-progress
    const elapsed = now - depart;
    const fraction = Math.max(0, Math.min(1, elapsed / totalMs));
    const distance = Number(train.distance || 0);
    const currentKm = fraction * distance;

    // find next stop
    let nextStop = null;
    let prevStop = null;
    if (train.routeStops && train.routeStops.length) {
        for (let i = 0; i < train.routeStops.length; i++) {
            const s = train.routeStops[i];
            if (s.km > currentKm) { nextStop = s; prevStop = train.routeStops[Math.max(0, i-1)]; break; }
        }
        if (!nextStop) {
            prevStop = train.routeStops[train.routeStops.length-1];
            nextStop = null;
        }
    }

    // estimate average speed (km per ms)
    const speed = distance / (totalMs / 1000 / 3600); // km per hour
    // time to next stop in minutes
    let minutesToNext = null;
    if (nextStop) {
        const kmLeft = Math.max(0, nextStop.km - currentKm);
        const hours = kmLeft / (speed || 1);
        minutesToNext = Math.round(hours * 60);
    }

    return { state: 'running', fraction, currentKm: Math.round(currentKm), nextStop, prevStop, minutesToNext, depart, arrive };
}

function getLiveStatusString(train) {
    try {
        const now = getNow();
        const prog = computeTrainProgress(train, now);
        if (!prog) return 'No schedule';
        if (prog.state === 'not-started') {
            const m = prog.minutesToStart;
            if (m <= 60) return `Departs in ${m} min`;
            return `Departs in ${Math.floor(m/60)}h ${m%60}m`;
        }
        if (prog.state === 'completed') {
            const m = prog.minutesSinceArrival;
            if (m < 60) return `Arrived ${m} min ago`;
            return `Arrived ${Math.floor(m/60)}h ${m%60}m ago`;
        }
        // running
        const parts = [];
        if (prog.nextStop) parts.push(`Next: ${prog.nextStop.name} in ${prog.minutesToNext} min`);
        parts.push(`ETA Dest: ${prog.arrive.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`);
        return parts.join(' | ');
    } catch (e) {
        return 'Status unknown';
    }
}

function getCurrentLocationString(train) {
    try {
        const now = getNow();
        const prog = computeTrainProgress(train, now);
        if (!prog) return 'No schedule';
        if (prog.state === 'not-started') return `${train.origin} (yet to depart)`;
        if (prog.state === 'completed') return `${train.destination} (arrived)`;
        // running
        const km = prog.currentKm;
        if (prog.prevStop && prog.nextStop) {
            return `Between ${prog.prevStop.name} and ${prog.nextStop.name} (~${km} km)`;
        }
        if (prog.prevStop) return `Passed ${prog.prevStop.name} (~${km} km)`;
        return `Approx ${km} km from origin`;
    } catch (e) {
        return 'Unknown';
    }
}

function refreshLiveStatuses() {
    // if user is viewing search-results, update that, otherwise update main list
    if (store.selectedTab === 'search-results' && store.searchResults) {
        displaySearchResults(store.searchResults);
    } else {
        renderTrainList();
    }
}

// return the current time, respecting simulation mode if enabled
function getNow() {
    if (store.simulateMode && store.simulatedNow) {
        const d = new Date(store.simulatedNow);
        if (!isNaN(d.getTime())) return d;
    }
    return new Date();
}

function showMessage(text, isSuccess) {
    const messageArea = document.getElementById('message');
    if (!messageArea) return;
    
    messageArea.textContent = text;
    messageArea.className = `message ${isSuccess ? 'success' : 'error'}`;
    setTimeout(() => messageArea.textContent = '', 5000);
}

function selectTrain(trainNumber) {
    const train = store.trains[trainNumber];
    if (!train) return;
    
    // Fill booking form
    const bookTrainSelect = document.getElementById('bookTrain');
    if (bookTrainSelect) {
        bookTrainSelect.value = trainNumber;
    }
    
    // Switch to booking tab
    switchTab('booking');
    
    // Focus on passenger name input
    const nameInput = document.getElementById('passName');
    if (nameInput) {
        nameInput.focus();
    }
}

function showAllBookings() {
    const pane = document.getElementById('bookingsPane');
    if (!pane) return;
    const list = document.createElement('div');
    list.className = 'bookings-list';

    Object.values(store.trains).forEach(train => {
        const header = document.createElement('h4');
        header.textContent = `${train.number} - ${train.name}`;
        list.appendChild(header);

        const bookings = train.bookings || {};
        const keys = Object.keys(bookings).map(k => parseInt(k)).sort((a,b)=>a-b);
        if (keys.length === 0) {
            const none = document.createElement('div'); none.textContent = 'No confirmed bookings'; list.appendChild(none);
        } else {
            keys.forEach(seat => {
                const b = bookings[seat];
                const card = document.createElement('div'); card.className = 'booking-card';
                card.innerHTML = `
                    <div class="booking-header"><span class="pnr">PNR: ${b.pnr}</span><span class="status confirmed">${b.status}</span></div>
                    <div class="booking-details">
                        <div><strong>Train:</strong> ${train.number} - ${train.name}</div>
                        <div><strong>Passenger:</strong> ${b.name} (${b.age || ''}/${b.gender || ''})</div>
                        <div><strong>Seat:</strong> ${b.seatNumber} | <strong>Class:</strong> ${b.seatClass || ''} | <strong>Fare:</strong> ₹${b.fare}</div>
                    </div>
                `;
                list.appendChild(card);
            });
        }
    });

    pane.innerHTML = '';
    pane.appendChild(list);
}
