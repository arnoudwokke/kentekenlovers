# Kentekenlovers

Stats en kaarten van de gespotte kentekencodes van Soof, Arnoud, Sarah en Nicole (plus Alec als gast bij de landen): landen, Duitsland, Polen, Roemenië, Bulgarije en Tsjechië.

De site is één statische pagina, zonder build-stap:

- `index.html`: de pagina (D3 via cdnjs voor de kaarten)
- `data.enc.json`: een opgeslagen versie van alle codes plus de link naar de gepubliceerde Google Sheet, versleuteld met het antwoord op de inlogvraag (AES-GCM, PBKDF2). De pagina ontsleutelt hem in de browser na het inloggen.
- `geo.json`: vereenvoudigde kaartdata (Natural Earth, deutschlandGeoJSON, polska-geojson, click_that_hood, Bulgaria-geocoding)

Lokaal bekijken: `python3 -m http.server` in deze map en open http://localhost:8000.

## Live data

Na het inloggen haalt de pagina de tabbladen van de gepubliceerde Google Sheet op als CSV (Bestand → Delen → Publiceren op internet) en bouwt daaruit de statistieken. Wijzigingen in de sheet zijn dus binnen een paar minuten op de site te zien (Google ververst de gepubliceerde versie met wat vertraging). Lukt het ophalen niet, dan valt de site terug op de opgeslagen versie; rechtsboven staat welke versie je ziet.

De kolomnamen in de sheet (zoals `Letter op kenteken`, `Teamwork`, `Soof`, `Bundesland`) moeten blijven zoals ze zijn; nieuwe rijen worden vanzelf meegenomen.

## Opgeslagen versie bijwerken

De data komt uit een PDF-export van de Google Sheet. De scripts in `tools/` lezen de vinkjes uit de PDF (via `pdftotext -bbox` en de pixelkleur van elk vakje) en bouwen `data.json` en `geo.json`. De paden in de scripts wijzen nog naar een tijdelijke werkmap; pas die aan voordat je ze opnieuw draait.

Na het opnieuw bouwen van `data.json`: versleutel hem met `python3 tools/encrypt.py pad/naar/data.json data.enc.json` (het script vraagt het wachtwoord) en commit alleen `data.enc.json`, niet `data.json`.

## Zoeken, afvinklijst en inspreken

Het tabblad Zoeken zoekt een code of plaatsnaam in alle landen tegelijk, per persoon. Gevonden kentekens kun je bewaren in de lijst "Nog af te vinken"; die staat op het apparaat zelf (localStorage) en laat zien wanneer een kenteken inmiddels in de sheet staat. Met de microfoon spreek je een code in: Nederlandse letternamen ("dee dee"), het NATO-alfabet ("delta delta") of een plaatsnaam. In de browser gebruikt dat de Web Speech API (Chrome), in de Android-app de spraakherkenning van Android.

## Android-app

De map `android/` bevat een kleine app die de site in een WebView opent, met eigen spraakherkenning en delen. Bij elke wijziging in `android/` bouwt GitHub Actions een APK en zet die bij de release [`app`](../../releases/tag/app). Er komen twee apps uit: `Kentekenlovers.apk` (de hele site) en `Kentekenspotter.apk`, die alleen het grote spotscherm opent (`?mode=spot`): kies wie er spot en eventueel het land, typ of roep een kenteken, en een nieuw kenteken gaat automatisch naar "Nog af te vinken". De iconen maak je opnieuw met `python3 tools/makeicons.py`. Download de APK op je telefoon en sta installeren uit onbekende bron toe. De ondertekensleutel staat bewust in de repo zodat nieuwe versies over de oude heen installeren.

## Pebble-app

De map `pebble/` bevat een Pebble-app (Kentekenspotter) voor horloges met microfoon. De app luistert meteen bij het openen, het telefoondeel (`src/pkjs`) haalt de gepubliceerde sheet op en het horloge toont groot of je het kenteken al hebt. Nieuwe kentekens komen op een eigen lijstje op het horloge (onderste knop), los van de lijst in de Android-app. Instellen gaat via `pebble.html`: daar log je in, kies je wie er spot en eventueel een land; de pagina haalt de sheet op en geeft hem mee aan het horloge. De Pebble-app praat zelf niet met Google. Daarnaast maakt de workflow `pebble-data.yml` elke 10 minuten een versleutelde kopie van de sheet op branch `data` (`tools/pebblesync.py`), die de app op de achtergrond ophaalt. Daarvoor moet het repo-geheim `KL_WACHTWOORD` het inlogantwoord bevatten. GitHub Actions bouwt `Kentekenspotter.pbw` en zet die bij de release `app`.
