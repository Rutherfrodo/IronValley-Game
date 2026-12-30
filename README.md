# Iron Volley (React / TypeScript)

Turowa gra artyleryjska 2D w przeglądarce, przepisana z Android/Kotlin na **React + Vite + TypeScript + HTML5 Canvas + Web Audio API**.

## Najważniejsze funkcje
- **Tryb gry:** 0–4 graczy lokalnie (hot-seat) + 0–5 botów AI (łącznie 2–6 czołgów, także demo AI vs AI).
- **3 poziomy trudności AI:** *Łatwy*, *Normalny*, *Snajper* (solver balistyczny uwzględniający wiatr, grawitację, przeszkody i skrzynie).
- **4 rozmiary map:** *Mała* (1400×720), *Średnia* (2000×800), *Duża* (2800×900), *Gigantyczna* (3600×1000).
- **4 biomy + Losowy:** *Nocna Dolina*, *Kanion*, *Arktyka*, *Kaldera* z paralaksą wzgórz, chmurami, śniegiem/iskrami reagującymi na wiatr.
- **Zniszczalny teren:** mapa pikseli + maska kolizji, osmolone kratery, wypalanie pionowe, budowanie ziemi, zamrażanie i fizyka spadających czołgów.
- **Zrzuty ze spadochronem:** co 2 / 3 / 4 rundy spadają skrzynie (*Amunicja*, *Naprawa +35 HP*, *Elitarna*). Nie blokują rozpoczęcia kolejnej tury — opadają w tle.
- **30 broni** i 2 tryby arsenału (*2 start + zrzuty* oraz *Wszystkie 30*).
- **Bojowa muzyka i dopracowane SFX (Web Audio API):** proceduralna ścieżka bojowa z przyciskiem `♫` / `♪×` oraz warstwowe efekty dźwiękowe (wybuchy, laser, piorun, mróz, rozpad kasetowy, odbicie, teleport, fanfara zwycięstwa). Oryginalny plik dźwiękowy wystrzału (`public/tank_fire.wav`) pozostał nienaruszony.

## Sterowanie
- **Mysz / dotyk:** pionowe suwaki `KĄT` i `SIŁA`, przyciski `◀ / ▶`, `AMUNICJA`, `OGIEŃ!`, przeciąganie linii celowania prosto z czołgu, kółko myszy w panelu broni.
- **Klawiatura:** `A/D` lub `←/→` (ruch), `W/S` lub `↑/↓` (kąt), `Q/E` lub `-/+` (siła), `Spacja`/`Enter` (strzał), `M` (widok całej mapy), `Esc` (zamknij arsenał).
- **Pasek górny:** `🎯`/`✋` (celowanie/przesuwanie mapy), `MAP`/`1:1`, `1x`/`2x` (prędkość botów), `♫`/`♪×` (muzyka), `SFX`/`OFF` (dźwięk), `≡` (menu).

## Uruchomienie lokalne
```bash
npm install
npm run dev
```
