 document.addEventListener('DOMContentLoaded', () => {

    // --- Inicjalizacja Firebase ---
    // Upewnij się, że obiekt firebase jest dostępny
    if (typeof firebase === 'undefined') {
        console.error('Krytyczny błąd: Skrypty Firebase nie załadowały się.');
        // Można tu opcjonalnie ukryć sekcję wyszukiwania, jeśli Firebase się nie załaduje
        const seatingSection = document.getElementById('lista-stolikow');
        if(seatingSection) seatingSection.innerHTML = '<p class="text-center text-danger">Funkcja wyszukiwania miejsc jest chwilowo niedostępna.</p>';
        return;
    }

    // Konfiguracja Twojej bazy danych
    const firebaseConfig = {
        apiKey: "AIzaSyCnxaBOzvQ-gN8vtJLe-SQs7TMV_NRRryg",
        authDomain: "slub-e0c26.firebaseapp.com",
        projectId: "slub-e0c26",
        storageBucket: "slub-e0c26.firebasestorage.app",
        messagingSenderId: "892982346180",
        appId: "1:892982346180:web:f1981b79231d1af9a82491"
    };

    // Inicjalizacja aplikacji Firebase
    const app = firebase.initializeApp(firebaseConfig);
    const db = firebase.firestore();

    // --- Standard page scripts (AOS, Countdown, ScrollToTop, Navbar) ---
    AOS.init({
        duration: 1000,
        once: true,
    });

    const countdownDate = new Date("Sep 20, 2025 16:00:00").getTime();
    const countdownFunction = setInterval(function() {
        const now = new Date().getTime();
        const distance = countdownDate - now;

        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        const daysEl = document.getElementById("days");
        const hoursEl = document.getElementById("hours");
        const minutesEl = document.getElementById("minutes");
        const secondsEl = document.getElementById("seconds");

        if(daysEl) daysEl.innerText = days;
        if(hoursEl) hoursEl.innerText = hours;
        if(minutesEl) minutesEl.innerText = minutes;
        if(secondsEl) secondsEl.innerText = seconds;

        const countdownTitleEl = document.getElementById("countdown-title");
        const countdownDivEl = document.getElementById("countdown");

        if (distance < 0) {
            clearInterval(countdownFunction);
            if(countdownTitleEl) countdownTitleEl.innerText = "Właśnie się zaczęło!";
            if(countdownDivEl) countdownDivEl.innerHTML = "<h4>Życzymy udanej zabawy!</h4>";
        }
    }, 1000);

    const scrollToTopBtn = document.getElementById("scrollToTopBtn");
    if(scrollToTopBtn) {
        scrollToTopBtn.addEventListener("click", () => rootElement.scrollTo({ top: 0, behavior: "smooth" }));
    }

    document.querySelectorAll('a[href*="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            if (this.getAttribute('href').startsWith('index.html#')) return;
            e.preventDefault();
            const targetId = this.getAttribute('href');
            if (targetId && targetId.length > 1) {
                const targetElement = document.querySelector(targetId);
                if (targetElement) {
                    const navbarEl = document.querySelector('.navbar');
                    const navbarHeight = navbarEl ? navbarEl.offsetHeight : 0;
                    const elementPosition = targetElement.getBoundingClientRect().top;
                    const offsetPosition = elementPosition + window.pageYOffset - navbarHeight;
                    window.scrollTo({ top: offsetPosition });
                }
            } else if (targetId === "#") {
                window.scrollTo({ top: 0 });
            }
        });
    });


    // --- NOWA LOGIKA: Pobieranie listy gości z Firestore ---
    async function loadGuestListAndSetupFinder() {
        const seatingSection = document.getElementById('lista-stolikow');
        if (!seatingSection) return;

        const nameInput = document.getElementById('guest-name-input');
        const searchBtn = document.getElementById('search-seat-btn');
        const resultDiv = document.getElementById('seating-result');

        try {
            resultDiv.textContent = 'Ładowanie listy gości...';
            const snapshot = await db.collection("seatingPlan").get();
            const guestList = snapshot.docs.map(doc => doc.data());
            
            if (guestList.length === 0) {
                 resultDiv.textContent = 'Błąd: nie udało się załadować listy gości.';
                 return;
            }
            
            resultDiv.textContent = ''; // Wyczyść komunikat o ładowaniu
            searchBtn.disabled = false; // Odblokuj przycisk po załadowaniu
            nameInput.disabled = false;

            let lastHighlightedSeats = [];
            const seatingInfoModal = new bootstrap.Modal(document.getElementById('seatingInfoModal'));
            const seatingInfoModalBody = document.getElementById('seatingInfoModalBody');
            const showOnMapBtn = document.getElementById('showOnMapBtn');

            function findSeat() {
                const guestName = nameInput.value.trim().toLowerCase();
                lastHighlightedSeats.forEach(seat => seat.classList.remove('highlighted-seat'));
                lastHighlightedSeats = [];
                resultDiv.textContent = '';

                if (guestName === '') {
                    resultDiv.textContent = 'Proszę wpisać imię i nazwisko.';
                    return;
                }

                const foundGuest = guestList.find(guest => guest.name.toLowerCase() === guestName);

                if (foundGuest) {
                    const seatsToHighlight = foundGuest.seats || (foundGuest.seat ? [foundGuest.seat] : []);
                    if (seatsToHighlight.length > 0) {
                        let firstSeatElement = null;
                        seatsToHighlight.forEach(seatId => {
                            const seatElement = document.getElementById(seatId);
                            if (seatElement) {
                                seatElement.classList.add('highlighted-seat');
                                lastHighlightedSeats.push(seatElement);
                                if (!firstSeatElement) firstSeatElement = seatElement;
                            }
                        });

                        if (firstSeatElement) {
                            const tableName = firstSeatElement.getAttribute('data-table-name');
                            seatingInfoModalBody.textContent = `Twoje miejsce znajduje się przy: ${tableName}.`;
                            seatingInfoModal.show();
                            showOnMapBtn.onclick = () => {
                                seatingInfoModal.hide();
                                firstSeatElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            };
                        } else {
                            resultDiv.textContent = 'Błąd: nie znaleziono miejsc na mapie.';
                        }
                    } else {
                        resultDiv.textContent = 'Błąd: Ten gość nie ma przypisanego miejsca.';
                    }
                } else {
                    resultDiv.textContent = 'Nie znaleziono gościa na liście. Sprawdź, czy nie ma literówki.';
                }
            }

            searchBtn.addEventListener('click', findSeat);
            nameInput.addEventListener('keyup', (event) => {
                if (event.key === 'Enter') findSeat();
            });

        } catch (error) {
            console.error("Błąd podczas pobierania listy gości: ", error);
            resultDiv.textContent = 'Wystąpił błąd podczas ładowania listy gości.';
            searchBtn.disabled = true;
            nameInput.disabled = true;
        }
    }

    // Uruchomienie funkcji
    loadGuestListAndSetupFinder();
})