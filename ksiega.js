 // Ten plik używa składni kompatybilnej z Firebase v10 (bez import/export)

document.addEventListener('DOMContentLoaded', () => {

    if (typeof firebase === 'undefined') {
        console.error('Krytyczny błąd: Skrypty Firebase nie załadowały się.');
        alert('Nie można połączyć się z księgą gości. Odśwież stronę lub spróbuj później.');
        return;
    }

    // ZMIANA: Zaktualizowano `storageBucket` na poprawną wartość
    const firebaseConfig = {
        apiKey: "AIzaSyCnxaBOzvQ-gN8vtJLe-SQs7TMV_NRRryg",
        authDomain: "slub-e0c26.firebaseapp.com",
        projectId: "slub-e0c26",
        storageBucket: "slub-e0c26.firebasestorage.app",
        messagingSenderId: "892982346180",
        appId: "1:892982346180:web:f1981b79231d1af9a82491",
        measurementId: "G-P34D7GZVC7"
    };

    // Inicjalizacja Firebase
    const app = firebase.initializeApp(firebaseConfig);
    const db = firebase.firestore();
    const auth = firebase.auth();
    const storage = firebase.storage();

    let currentUserId;
    let currentPage = 0;
    let pages = [];
    let selectedPhotoFile = null;
    let cameraStream = null;

    // Elementy DOM
    const guestNameInput = document.getElementById('guestName');
    const guestMessageInput = document.getElementById('guestMessage');
    const guestPhotoInput = document.getElementById('guestPhotoInput');
    const guestbookForm = document.getElementById('guestbook-form');
    const guestbookSubmitBtn = document.getElementById('guestbookSubmitBtn');
    const guestbookStatus = document.getElementById('guestbookStatus');
    const loadingEntriesMsg = document.getElementById('loadingEntriesMsg');
    const bookContainer = document.querySelector('.book-container');
    const navControls = document.querySelector('.navigation-controls');
    const book = document.getElementById('guestbook-book');
    const pageCounter = document.getElementById('page-counter');
    const selectPhotoButton = document.getElementById('select-photo-btn');
    const takePhotoButton = document.getElementById('take-photo-btn');
    const photoPreviewContainer = document.getElementById('photo-preview-container');
    const photoPreview = document.getElementById('photo-preview');
    const removePhotoButton = document.getElementById('remove-photo-btn');
    const cameraModalEl = document.getElementById('cameraModal');
    const cameraModal = new bootstrap.Modal(cameraModalEl);
    const cameraFeed = document.getElementById('camera-feed');
    const cameraCanvas = document.getElementById('camera-canvas');
    const capturePhotoButton = document.getElementById('capture-photo-btn');
    const photoOptions = document.querySelector('.photo-options');

    let messageModalInstance;

    function showModalMessage(message, title = "Powiadomienie") {
        if (!messageModalInstance) {
            const modalEl = document.getElementById('messageModal');
            if (modalEl) {
                messageModalInstance = new bootstrap.Modal(modalEl);
            } else {
                alert(message);
                return;
            }
        }
        document.getElementById('messageModalLabel').textContent = title;
        document.getElementById('messageModalText').textContent = message;
        messageModalInstance.show();
    }
    
    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error(`Nie udało się załadować skryptu: ${src}`));
            document.head.appendChild(script);
        });
    }

    async function initializePhotoFeatures() {
        if (photoOptions) photoOptions.style.display = 'none';
        try {
            await loadScript("https://cdn.jsdelivr.net/npm/browser-image-compression@2.0.2/dist/browser-image-compression.js");
            if (photoOptions) photoOptions.style.display = 'flex';
        } catch (error) {
            console.error(error);
            showModalMessage("Nie udało się załadować funkcji do obsługi zdjęć. Możesz dodawać tylko wpisy tekstowe.", "Ostrzeżenie");
        }
    }

    async function initializeGuestbook() {
        try {
            const user = await new Promise((resolve, reject) => {
                const unsubscribe = auth.onAuthStateChanged(async (user) => {
                    unsubscribe();
                    if (user) {
                        resolve(user);
                    } else {
                        try {
                            const userCredential = await auth.signInAnonymously();
                            resolve(userCredential.user);
                        } catch (error) {
                            reject(error);
                        }
                    }
                });
            });

            currentUserId = user.uid;
            if (guestbookSubmitBtn) guestbookSubmitBtn.disabled = false;
            if (guestbookStatus) guestbookStatus.style.display = 'none';
            
            loadGuestbookEntries();
            initializePhotoFeatures();

        } catch (error) {
            console.error("Błąd inicjalizacji księgi gości:", error);
            showModalMessage(`Wystąpił błąd podczas inicjalizacji: ${error.message}. Spróbuj odświeżyć stronę.`, "Błąd krytyczny");
            if (guestbookStatus) guestbookStatus.textContent = "Błąd inicjalizacji.";
        }
    }

    initializeGuestbook();


    async function addEntryToGuestbook(event) {
        event.preventDefault();
        if (!db || !currentUserId) {
            showModalMessage("Serwis księgi gości nie jest gotowy.", "Błąd");
            return;
        }
        const name = guestNameInput.value.trim();
        const message = guestMessageInput.value.trim();
        
        if (!name || !message) {
            showModalMessage("Proszę wypełnić imię/podpis oraz treść życzeń.", "Uwaga");
            return;
        }

        if (selectedPhotoFile && typeof imageCompression === 'undefined') {
            showModalMessage("Funkcja dodawania zdjęć nie jest jeszcze gotowa. Spróbuj ponownie za chwilę.", "Błąd");
            return;
        }

        guestbookSubmitBtn.disabled = true;
        guestbookStatus.textContent = "Wysyłanie wpisu...";
        guestbookStatus.style.display = 'block';
        try {
            let photoURL = null;
            if (selectedPhotoFile) {
                // ZMIANA: Ustawienie początkowego statusu kompresji na 0%
                guestbookStatus.textContent = "Kompresowanie zdjęcia: 0%";
                const options = {
                    maxSizeMB: 0.4,
                    maxWidthOrHeight: 1024,
                    useWebWorker: true,
                    onProgress: (progress) => {
                        guestbookStatus.textContent = `Kompresowanie zdjęcia: ${Math.round(progress)}%`;
                    }
                };
                const compressedFile = await imageCompression(selectedPhotoFile, options);

                const filePath = `guestbook-photos/${Date.now()}-${compressedFile.name || 'captured.jpg'}`;
                const storageRef = storage.ref(filePath);
                
                photoURL = await new Promise((resolve, reject) => {
                    const uploadTask = storageRef.put(compressedFile);
                    uploadTask.on('state_changed',
                        (snapshot) => {
                            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                            guestbookStatus.textContent = `Wysyłanie zdjęcia: ${Math.round(progress)}%`;
                        },
                        (error) => {
                            console.error("Błąd wysyłania zdjęcia:", error);
                            reject(error);
                        },
                        () => {
                            uploadTask.snapshot.ref.getDownloadURL().then((downloadURL) => {
                                resolve(downloadURL);
                            });
                        }
                    );
                });
            }
            guestbookStatus.textContent = "Zapisywanie wpisu...";
            const entryData = {
                name, message, photoURL,
                timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                authorId: currentUserId
            };
            await db.collection("guestbookEntries").add(entryData);
            guestbookForm.reset();
            removePhoto();
            showModalMessage("Dziękujemy za wpis!", "Wpis dodany");
        } catch (error) {
            console.error("Błąd podczas dodawania wpisu: ", error);
            showModalMessage(`Nie udało się dodać wpisu. Błąd: ${error.code || error.message}`, "Błąd zapisu");
        } finally {
            guestbookSubmitBtn.disabled = false;
            guestbookStatus.style.display = 'none';
        }
    }

    function updateBook() {
        pages.forEach((page, i) => {
            if (i < currentPage) {
                page.classList.add('flipped');
                page.style.zIndex = i + 1;
            } else {
                page.classList.remove('flipped');
                page.style.zIndex = pages.length - i;
            }
        });
        pageCounter.textContent = `Strona ${currentPage} z ${pages.length - 1}`;
        if (pages.length <= 1) pageCounter.textContent = 'Brak wpisów';
    }

    function createPage(entry, pageNum) {
        const page = document.createElement('div');
        page.classList.add('page');
        page.style.zIndex = pageNum;
        let photoHtml = '';
        if (entry.photoURL) {
            const rotationClass = Math.random() > 0.5 ? 'rotate-left' : 'rotate-right';
            photoHtml = `<div class="polaroid ${rotationClass}"><a href="${entry.photoURL}" data-lightbox="guestbook-gallery-${pageNum}" data-title="${entry.name}"><img src="${entry.photoURL}" alt="Zdjęcie od ${entry.name}"></a></div>`;
        }
        const messageContainerId = `message-${pageNum}`;
        const isLongMessage = entry.message.length > 200;
        let readMoreButton = isLongMessage ? `<button class="read-more-btn" data-target="${messageContainerId}">Czytaj więcej</button>` : '';
        page.innerHTML = `<div class="page-front"><div class="page-content"><p class="guest-name">${entry.name}</p><div class="message-container ${isLongMessage ? 'collapsed' : ''}" id="${messageContainerId}"><p class="guest-message">${entry.message.replace(/\n/g, '<br>')}</p></div>${readMoreButton}${photoHtml}<span class="entry-date">${entry.timestamp ? entry.timestamp.toDate().toLocaleString('pl-PL') : ''}</span></div></div><div class="page-back"></div>`;
        const readMoreBtn = page.querySelector('.read-more-btn');
        if(readMoreBtn) {
            readMoreBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const container = document.getElementById(e.target.getAttribute('data-target'));
                container.classList.remove('collapsed');
                e.target.style.display = 'none';
            });
        }
        return page;
    }

    function loadGuestbookEntries() {
        db.collection("guestbookEntries").orderBy("timestamp", "desc").onSnapshot((querySnapshot) => {
            loadingEntriesMsg.style.display = 'none';
            bookContainer.style.display = 'flex';
            navControls.style.display = 'flex';
            book.innerHTML = '';
            pages = [];
            const frontCover = document.createElement('div');
            frontCover.classList.add('page');
            frontCover.style.zIndex = 100;
            frontCover.innerHTML = `<div class="page-front front-cover"><h3>Księga Gości</h3><p>Grażka i Rafał</p></div><div class="page-back"></div>`;
            const entries = [];
            querySnapshot.forEach(doc => entries.push(doc.data()));
            if (entries.length === 0) {
                book.appendChild(frontCover);
                pageCounter.textContent = 'Brak wpisów';
                navControls.style.display = 'none';
                return;
            }
            pages = [frontCover, ...entries.map((entry, i) => createPage(entry, entries.length - i))];
            pages.forEach(p => book.appendChild(p));
            currentPage = 0;
            updateBook();
        }, (error) => {
            console.error("Błąd podczas ładowania wpisów:", error);
            loadingEntriesMsg.innerHTML = `<p style="color: red;">Nie udało się załadować wpisów. Błąd: ${error.message}</p>`;
        });
    }

    book.addEventListener('click', (e) => {
        if (e.target.closest('a') || e.target.closest('button')) return;
        const rect = book.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        if (clickX > rect.width / 2) {
            if (currentPage < pages.length - 1) {
                currentPage++;
                updateBook();
            }
        } else {
            if (currentPage > 0) {
                currentPage--;
                updateBook();
            }
        }
    });

    function showPhotoPreview(file) {
        selectedPhotoFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            photoPreview.src = e.target.result;
            photoPreviewContainer.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }

    function removePhoto() {
        selectedPhotoFile = null;
        guestPhotoInput.value = '';
        photoPreviewContainer.style.display = 'none';
        photoPreview.src = '#';
    }

    function stopCamera() {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            cameraStream = null;
        }
    }

    selectPhotoButton.addEventListener('click', () => {
        guestPhotoInput.click();
    });

    guestPhotoInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            showPhotoPreview(e.target.files[0]);
        }
    });

    removePhotoButton.addEventListener('click', removePhoto);

    takePhotoButton.addEventListener('click', async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showModalMessage("Twoja przeglądarka nie wspiera dostępu do aparatu.", "Błąd");
            return;
        }
        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
            cameraFeed.srcObject = cameraStream;
            cameraModal.show();
        } catch (err) {
            console.error("Błąd dostępu do aparatu:", err);
            showModalMessage("Nie udało się uzyskać dostępu do aparatu. Sprawdź uprawnienia w przeglądarce.", "Błąd");
        }
    });

    capturePhotoButton.addEventListener('click', () => {
        cameraCanvas.width = cameraFeed.videoWidth;
        cameraCanvas.height = cameraFeed.videoHeight;
        const context = cameraCanvas.getContext('2d');
        context.drawImage(cameraFeed, 0, 0, cameraCanvas.width, cameraCanvas.height);
        
        cameraCanvas.toBlob((blob) => {
            const capturedFile = new File([blob], "captured.jpg", { type: "image/jpeg" });
            showPhotoPreview(capturedFile);
        }, 'image/jpeg');

        cameraModal.hide();
    });

    cameraModalEl.addEventListener('hidden.bs.modal', stopCamera);

    if (guestbookForm) {
        guestbookForm.addEventListener('submit', addEntryToGuestbook);
    }
});