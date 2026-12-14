# Na szlaku

Prywatny planer wypraw bikepackingowych i dojazdów pociągiem. Aplikacja zawiera feed planów, mapę Leaflet, linki do tras Komoot, wycenę z ulgami kolejowymi, wspólny ekwipunek oraz panel administracyjny. Backend działa na Cloudflare Pages Functions, D1 i R2; mapy korzystają z darmowych kafelków CARTO.

## Uruchomienie lokalne

```sh
npm install
npx wrangler d1 migrations apply nasza-objazdowka --local
npx wrangler d1 execute nasza-objazdowka --local --file=seed.sql
npm run preview
```

`.dev.vars` jest ignorowany przez git i przeznaczony wyłącznie do lokalnych sekretów. Ustaw tam `ADMIN_PIN` i `SESSION_SECRET`; sekret sesji powinien mieć co najmniej 32 losowe bajty poza lokalnym developmentem. `npm run dev` uruchamia sam Vite, bez Pages Functions i bindingów.

## Konfiguracja Cloudflare

1. Utwórz D1 i R2:

   ```sh
   npx wrangler d1 create nasza-objazdowka
   npx wrangler r2 bucket create nasza-objazdowka-zdjecia
   ```

2. Wstaw `database_id` do `wrangler.toml`, zachowując bindingi `DB` i `BUCKET`.
3. Zastosuj migracje i przykładowy wyjazd:

   ```sh
   npx wrangler d1 migrations apply nasza-objazdowka --remote
   npx wrangler d1 execute nasza-objazdowka --remote --file=seed.sql
   ```

4. W Cloudflare Pages ustaw build `npm run build`, katalog `dist`, binding D1 `DB`, binding R2 `BUCKET` oraz sekrety `ADMIN_PIN` i `SESSION_SECRET`. Nie umieszczaj sekretów w kodzie ani w ustawieniach Vite.
5. Wdróż przez połączone repozytorium lub `npm run deploy`.

## `/travel` jako podścieżka

Domyślnie Vite buduje aplikację dla domeny głównej. Dla wdrożenia pod `/travel` ustaw `VITE_BASE_PATH=/travel/` podczas budowania, np. `VITE_BASE_PATH=/travel/ npm run build`. Router, zasoby statyczne, uploady i API uwzględniają ten prefiks; `_redirects` kieruje podścieżkę do aplikacji, a Pages Function pod `functions/travel/api/` obsługuje API.

Pages middleware uzupełnia metadane OpenGraph dla `/wycieczka/:slug` oraz `/travel/wycieczka/:slug`. Zdjęcia z R2 są serwowane przez API z długim cache. Zewnętrzny kurs walut nie jest pobierany; wycena w EUR używa orientacyjnego przelicznika po stronie aplikacji.
