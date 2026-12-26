<a id="readme-top"></a>

<br />
<div align="center">
  <a href="https://github.com/LukasVitek67/czek-ai-alpha">
    <img src="build/icon.png" alt="Ikona czek-ai" width="88" height="88">
  </a>

<h1 align="center">czek-ai · ALPHA</h1>

  <p align="center">
    Desktopový agent, který s pomocí bezplatných modelů upravuje kód a spouští testy přímo ve tvém projektu.
    <br />
    <a href="#instalace"><strong>Stažení a instalace »</strong></a>
    <br />
    <br />
    <a href="#použití">První úkol</a>
    &middot;
    <a href="docs/SCORECARD.md">Stav projektu</a>
    &middot;
    <a href="docs/TECHNICKY-PREHLED.md">Technický přehled</a>
    &middot;
    <a href="https://github.com/LukasVitek67/czek-ai-alpha/issues/new?template=chyba.md">Nahlásit chybu</a>
  </p>
</div>

> [!WARNING]
> **Před prvním úkolem si projekt zálohuj.** Agent může ve vybrané složce měnit i mazat soubory.
> Alpha může spadnout. Rozhraní i formát uložených dat se mohou změnit bez převodu starších nastavení.

<details>
  <summary>Obsah</summary>

- [O projektu](#o-projektu)
- [Instalace](#instalace) · [Ze zdrojů](#ze-zdrojů) · [Složka pro třídu](#složka-pro-třídu)
- [Klíče](#klíče) · [Použití](#použití)
- [Stav](#stav) · [Známé problémy](#známé-problémy) · [Co ještě chybí](#co-ještě-chybí)
- [Jak se zapojit](#jak-se-zapojit) · [Licence](#licence) · [Kontakt](#kontakt) · [Poděkování](#poděkování)

</details>

## O projektu

Když jsme ve třídě přišli o placené AI nástroje, chtěli jsme dál pracovat s agentem, který dokáže upravit celý projekt. Proto vznikla czek-ai. Spolužáci i učitel ji můžou společně vylepšovat.

czek-ai nainstaluje a nastaví [OpenCode](https://opencode.ai) a [OmniRoute](https://github.com/diegosouzapw/OmniRoute). OpenCode čte a upravuje soubory, OmniRoute směruje požadavky k modelům. Při řazení modelů do skupin jako Max a High používá czek-ai výsledky měření na skutečných úlohách.

Když model přestane odpovídat nebo vyčerpá limit, může jeho krok převzít další model. Kontrola dostupnosti průběžně odsouvá nespolehlivé modely. [Plugin pro OpenCode](src/guard/) hlídá, jestli agent neopakuje stejný neúspěšný krok.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

### Postaveno na

[![Electron][Electron]][Electron-url]
[![Node.js][Node.js]][Node-url]
[![JavaScript][JavaScript]][JavaScript-url]

Instalátory a přenosné balíčky vytváří [electron-builder](https://www.electron.build/).

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Instalace

| Systém              | Kde začít                                     | Co jsme ověřili                                   |
| ------------------- | --------------------------------------------- | ------------------------------------------------- |
| Windows 10/11 x64   | [Instalátor nebo přenosná verze][release-url] | Instalaci a práci agenta na Windows 11            |
| Linux x64           | [Balíčky v0.15.47-alpha][linux-url]           | Instalaci a první spuštění na čistém Ubuntu 26.04 |
| macOS Apple Silicon | [Sestavení ze zdrojů](#ze-zdrojů)             | Spuštění ze zdrojů a místní DMG a ZIP pro arm64   |

Při prvním spuštění si aplikace stáhne chybějící nástroje do uživatelského profilu. Instalace OmniRoute může trvat několik minut. Okno agenta se může otevřít ještě před dokončením instalace a kontroly modelů.

### Windows

V [Releases][release-url] vyber soubor s koncovkou **`-setup.exe`**. Instalátor nepotřebuje práva správce. Pokud chceš aplikaci spustit bez instalace, stáhni `-portable.exe`. Přenosná verze se při každém spuštění znovu rozbaluje.

Windows může u nepodepsaného souboru zobrazit varování SmartScreen. Než spuštění potvrdíš, ověř, že soubor pochází z vydání projektu. Git Bash si aplikace stáhne sama.

### Linux

Potřebuješ systémový Bash a Git. Z [vydání pro Linux][linux-url] si vyber jeden balíček.

- **Ubuntu a Debian** · Ve složce se staženým souborem spusť `sudo apt install ./czek-ai-0.15.47-linux-amd64.deb`. Pak najdeš czek-ai v nabídce aplikací.
- **Archiv** · Rozbal soubor `.tar.gz` a v rozbalené složce spusť `./czek-ai`.
- **AppImage** · Spusť `chmod +x czek-ai-0.15.47-linux-x86_64.AppImage` a pak `./czek-ai-0.15.47-linux-x86_64.AppImage`.

### macOS Apple Silicon

Na Macu postupuj podle [návodu ze zdrojů](#ze-zdrojů). Aplikace používá systémový Git, OpenCode 1.19.5 a podle potřeby přenosný Node.js. Příkaz `npm run dist:mac` vytvoří ve složce `dist/` balíčky pro arm64.

Balíčky mají ad-hoc podpis a chybí jim notarizace. Při místní kontrole je `spctl` odmítl. Zatím jsme neověřili první otevření přes Finder a Gatekeeper, přístup ke Klíčence, oprávnění k záznamu obrazovky ani odpověď skutečného modelu na obrázek.

<details>
  <summary>Místní sestavení 0.15.141 a měření na Apple Silicon</summary>

Ověřený místní build 0.15.141 obsahuje `czek-ai-0.15.141-mac-arm64.dmg` a `czek-ai-0.15.141-mac-arm64.zip`. ZIP má SHA-256
`f09981f74422979c0927206ce3f5c99e46574efb1f20c9ccc04d76d0a1fca61d`.

Při [měření ze zdrojů](docs/SCORECARD.md) trval první start 5,1 s a první odeslání 6,8 s. Medián tří dalších startů byl 4,8 s. Instalace OmniRoute a kontrola dostupnosti modelů probíhaly zvlášť.

</details>

### Ze zdrojů

Potřebuješ [Node.js](https://nodejs.org) 22 nebo novější a [Git](https://git-scm.com).

```sh
git clone https://github.com/LukasVitek67/czek-ai-alpha.git
cd czek-ai-alpha
npm ci
npm start
```

Pro sestavení vyber příkaz podle svého systému.

```sh
npm run dist:setup   # Windows, instalátor
npm run dist         # Windows, portable exe
npm run dist:linux   # AppImage, tar.gz, deb
npm run dist:mac     # DMG a ZIP, macOS Apple Silicon
npm run dist:mac:x64 # DMG a ZIP, Intel Mac
npm run dist:mac:universal # univerzální DMG a ZIP (arm64 + x64)
```

Výchozí macOS sestavení je Apple Silicon (`dist:mac:arm64`). Vydání určené pro běžné použití musí být podepsané
Developer ID a notářsky ověřené Applem; lokální sestavení bez certifikátu slouží jen k vývoji a může zobrazit
varování Gatekeeperu. Pro release nastav `CSC_NAME` na Developer ID Application certifikát a použij přihlašovací
údaje Apple notářství podle dokumentace electron-builderu. Po vydání ověř `codesign --verify --deep --strict`,
`spctl --assess --type execute` a spuštění z Finderu v čistém profilu.

### Složka pro třídu

Na Windows může učitel stáhnout nástroje jednou pro celou třídu. Spusť [Pripravit-tridu.cmd](share/Pripravit-tridu.cmd) nebo použij příkaz

```powershell
.\czek-ai.exe --priprav-tridu
```

Složku `czek-ai-cache` přilož k aplikaci nebo instalátoru. Studenti pak můžou instalovat i bez internetu. Pro dotazy na vzdálené modely připojení potřebují. Podrobnosti najdeš v [návodu pro třídu](share/PRECTI.txt).

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Klíče

Ve škole často celá třída sdílí jednu IP adresu a s ní i limit služeb bez přihlášení. **Založ si proto vlastní klíče.**

Při prvním spuštění bez klíčů se otevře Průvodce klíči. Najdeš ho také v menu czek-ai. Nabízí Gemini (od 18 let), OpenRouter, NVIDIA, Z.ai a OpenCode Zen. Každý vložený klíč ověří. Pro případ, že jedné službě dojde limit, průvodce doporučuje tři různé poskytovatele.

> [!IMPORTANT]
> Klíče nikdy nevkládej do repozitáře, hlášení chyby, snímku obrazovky ani chatu. Pokud klíč unikne, hned ho u poskytovatele zruš a vytvoř nový. Smazání commitu nestačí.

Aplikace ukládá klíče na tvém počítači a k šifrování používá systémové úložiště. Když není dostupné, mohou klíče zůstat v souboru `settings.json` **nešifrované**. Tento soubor nesdílej.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Použití

1. V průvodci klikni na **Vyzkoušet, že appka funguje**. Aplikace odešle zkušební dotaz a ukáže výsledek.
2. Otevři složku projektu, kterému důvěřuješ. Pro první úkol nech vybranou skupinu **Max**.
3. V projektu s testy zkus zadat následující úkol.

> Najdi, jak se v tomhle projektu spouštějí testy. Napiš mi příkaz a ukaž, ve kterém souboru jsi ho našel. Nic neměň.

V odpovědi hledej konkrétní příkaz a cestu k souboru. Když dojdou limity, aplikace tě odkáže na Průvodce klíči.

### Veřejné statistiky

Ve výchozím nastavení posílá czek-ai na [veřejný tierlist](https://czek-ai-tierlist.vercel.app) náhodné ID instalace, verzi aplikace a souhrny podle modelu včetně počtu úspěchů, chyb a doby odezvy. Dotazy, odpovědi ani klíče do statistik nezahrnuje. Sdílení vypneš v menu czek-ai volbou **Posílat anonymní statistiky modelů (veřejný tierlist)**.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Stav

Hodnocení vychází z [měření v přehledu projektu](docs/SCORECARD.md). Podrobnosti o jednotlivých funkcích najdeš v [seznamu funkcí a testů](docs/FUNKCE.md) a v [popisu práce agenta](docs/agent/00-prehled.md).

| Oblast                      | Skóre | Co zbývá ověřit nebo zlepšit                                   |
| --------------------------- | ----- | -------------------------------------------------------------- |
| Agent dokončí úlohu         | 9/10  | dlouhá relace na Windows 37/38, na Linuxu 4 z 5 běhů bez chyby |
| Rychlost                    | 9/10  | první start na Windows do plného výběru modelů 238 s           |
| Spolehlivost nové instalace | 9/10  | chybí učebna, 30 studentů na jedné IP                          |
| Mrtvé a visící modely       | 10/10 | hlídat i ve třídě                                              |
| Aktuálnost modelů           | 8/10  | neměřené modely se pořád řadí podle názvu                      |
| Nasazení pro třídu          | 7/10  | školní síť, antivir a délka instalace OmniRoute                |
| Bez registrace              | 7/10  | průvodce se skutečným spolužákem od nuly                       |

Windows je hlavní cílová platforma. S Linuxem máme zatím málo zkušeností z běžného provozu. Výsledky z Apple Silicon uvádíme zvlášť, protože chybí párové srovnání s Windows.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Známé problémy

- První start na čistém počítači trvá minuty. OmniRoute je velká.
- Nabídka free modelů se u poskytovatelů mění. Měření se proto opakuje.
- Část hlášek je jen česky.
- Konzole OpenCode občas vypíše error i u kroku, který doběhl.
- Ve škole se mohou služby bez vlastních klíčů rychle vyčerpat.

Nové chyby piš do [issues][issues-url]. Šablona je [chyba](https://github.com/LukasVitek67/czek-ai-alpha/issues/new?template=chyba.md). Verze je v menu czek-ai, O aplikaci. Klíč do issue nepatří.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Co ještě chybí

- [ ] Dlouhá relace bez chyby i na Windows a ve víc bězích
- [ ] Rychlejší první start na Windows
- [ ] Zkouška ve třídě, víc počítačů na jedné IP a průvodce od nuly
- [ ] Skutečný školní počítač. SmartScreen, antivir, proxy
- [ ] Menší balík OmniRoute
- [ ] Pořadí neměřených modelů bez heuristiky podle názvu

Celý seznam mezer je sloupec Co chybí do 10 ve [scorecardu](docs/SCORECARD.md). Nápady jsou v [issues][issues-url].

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Jak se zapojit

Opravit text, nahlásit pád, nebo appku zkusit na svém počítači, pomáhá stejně jako větší změna kódu. Postup, testy a kontrola klíčů před commitem jsou v [CONTRIBUTING.md](CONTRIBUTING.md). Pravidla pro AI asistenty jsou v [CLAUDE.md](CLAUDE.md).

1. Vytvoř si fork a založ větev, třeba `git checkout -b oprava-neco`.
2. Spusť `npm ci`, uprav projekt a spusť související testy.
3. Pošli změnu jako pull request. Popiš, co jsi změnil a proč. Když tvrdíš zrychlení, přilož čísla před a po.

Za text, který napíše asistent, zodpovídáš ty.

<a href="https://github.com/LukasVitek67/czek-ai-alpha/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=LukasVitek67/czek-ai-alpha" alt="Přispěvatelé czek-ai" />
</a>

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Licence

[MIT](LICENSE). Copyright 2026 Lukáš Vítek a přispěvatelé czek-ai.

Skills ve složce `skills/` mají vlastní licence. OpenCode a OmniRoute se stahují z jejich zdrojů a platí pro ně jejich licence. Přehled dalších převzatých postupů a licencí najdeš v [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

[linux-url]: https://github.com/LukasVitek67/czek-ai-alpha/releases/tag/v0.15.47-alpha
[issues-url]: https://github.com/LukasVitek67/czek-ai-alpha/issues
[release-url]: https://github.com/LukasVitek67/czek-ai-alpha/releases/latest
[Electron]: https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white
[Electron-url]: https://www.electronjs.org/
[Node.js]: https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[Node-url]: https://nodejs.org/
[JavaScript]: https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[JavaScript-url]: https://developer.mozilla.org/docs/Web/JavaScript
