# Iron Volley (Android / Kotlin)

Turowa gra artyleryjska 2D w orientacji **poziomej (landscape)**, inspirowana klasykiem *Pocket Tanks* z 2001 roku — napisana w czystym **Kotlinie + Android SDK** (zero zewnętrznych bibliotek, błyskawiczna kompilacja).

## Jak zbudować plik `.apk`

### Opcja 1: Automatycznie przez GitHub Actions (bez Android Studio)
1. Rozpakuj archiwum i wgraj zawartość katalogu `IronVolley` do nowego repozytorium na GitHubie (gałąź `main`).
2. W repozytorium przejdź do zakładki **Actions** — workflow `Build Iron Volley APK` uruchomi się automatycznie (możesz też kliknąć **Run workflow**).
3. Po ok. 1 minucie pobierz gotowy plik instalacyjny z sekcji **Artifacts → IronVolley-debug-apk** (`app-debug.apk`).

### Opcja 2: Android Studio
1. Otwórz folder `IronVolley` w Android Studio.
2. Poczekaj na synchronizację Gradle (SDK 34, JDK 17) i kliknij **Run**.

## Najważniejsze funkcje
- **Orientacja pozioma** (`sensorLandscape`) + pełny ekran z obsługą wycięć (notch).
- **Tryb gry:** 0–4 graczy lokalnie (hot-seat na jednym telefonie) + 0–5 botów AI (łącznie 2–6 czołgów, także tryb demo AI vs AI).
- **3 poziomy trudności AI:** *Łatwy*, *Normalny*, *Snajper* (solver balistyczny uwzględniający wiatr, grawitację, przeszkody i zbieranie skrzyń).
- **4 rozmiary map:** *Mała* (1400×720), *Średnia* (2000×800), *Duża* (2800×900), *Gigantyczna* (3600×1000).
- **4 biomy graficzne + Losowy:** *Nocna Dolina*, *Kanion*, *Arktyka* (zorza + śnieg), *Kaldera* (lawa + iskry) z paralaksą chmur, gór i nieba.
- **Zniszczalny teren:** mapa pikseli ARGB + maska kolizji, osmolone kratery, wypalanie pionowe, zasypywanie ziemią, zamrażanie terenu i fizyka spadających czołgów.
- **Zrzuty ze spadochronem:** co 2 / 3 / 4 rundy spadają kołyszące się skrzynie (*Amunicja*, *Naprawa +35 HP*, *Elitarna*). Można je zebrać podjeżdżając **lub zestrzeliwując w locie**!
- **2 tryby arsenału:**
  - *Klasyczny (domyślny):* start z 2 podstawowymi nieskończonymi broniami + reszta ze zrzutów.
  - *Wszystkie 30:* pełen arsenał od pierwszej tury do testów i czystego chaosu.
- **Syntezator dźwięków PCM (`SoundEngine.kt`):** strzały, wybuchy, lasery, pioruny, odbicia i zbiory paczek generowane w locie (zero brakujących plików audio).

## Lista 30 broni
1. **Pocisk Standard** (`∞`) — klasyczny strzał, średni krater
2. **Moździerz Lekki** (`∞`) — mniejszy wpływ wiatru, precyzyjny
3. **Kasetówka** — dzieli się na 5 bomb w szczycie lotu
4. **Potrójna Salwa** — 3 pociski naraz lekkim wachlarzem
5. **Matrioszka** — dwuetapowy rozpad na mini-granaty
6. **Grad Odłamków** — deszcz 9 stalowych igieł
7. **Fajerwerk** — 8 kolorowych wybuchów w locie
8. **Dywan Bombowy** — zrzuca serię 6 bomb pionowo w dół
9. **Mega Pocisk** — ciężki ładunek, duży krater
10. **Mini Nuke** — grzyb atomowy i potężne zniszczenia
11. **Termobaryk** — duża fala gorąca i odrzut czołgów
12. **Wstrząs Sejsmiczny** — rani i podrzuca czołgi w dużym promieniu
13. **Czarna Dziura** — zasysa czołgi, pochłania teren i imploduje
14. **Skacząca Piłka** — odbija się 4 razy i wybucha na 5. kontakcie
15. **Kula Tocząca** — stacza się po zboczach w stronę wroga
16. **Kret / Wiertło** — przewierca górę i detonuje głęboko pod ziemią
17. **Przeskakiwacz** — 3 skoki, za każdym wybucha
18. **Bumerang** — zawraca w locie, sięga za klify
19. **Wiązka Orbitalna** — pionowy laser wypalający studnię z nieba
20. **Piorun Tesli** — wyładowanie skaczące między czołgami
21. **Nalot Meteorów** — wzywa 4 płonące meteory z orbity
22. **Kula Plazmy** — leci niemal prosto, ignoruje wiatr
23. **Kwasowy Pocisk** — rozbryzguje 5 kropli wyżerających doły
24. **Napalm** — rozlewa płonącą maź po zboczu
25. **Działo Lodowe** — zamraża grunt i odbiera połowę ruchu wrogowi
26. **Bomba Ziemna** — usypuje górę ziemi (osłona lub zasypanie wroga!)
27. **Rakieta Samonaprowadzająca** — namierza najbliższego wroga w locie
28. **Gejzer Lawy** — wybija z ziemi 7 płonących skał
29. **Teleport** — przenosi Twój czołg dokładnie w miejsce trafienia
30. **Granat Chaosu** — seria 1–3 losowych eksplozji + rozprysk kasetowy

## Sterowanie
- **◀ / ▶ (RUCH):** płynna jazda po terenie w ramach zasięgu tury.
- **AMUNICJA:** otwiera przewijany panel wszystkich 30 broni z ikonami i opisami.
- **KĄT / SIŁA:** przeciąganie suwaków lub precyzyjne przyciski `-` / `+`.
- **OGIEŃ!:** jeden strzał na turę.
- **Przeciąganie palcem po niebie:** przesuwanie kamery na dużych mapach.
- **Przyciski u góry:** `MAP`/`1:1` (widok całej mapy), `1x`/`2x` (prędkość botów), `SFX`/`OFF` (dźwięk), `≡` (menu).
