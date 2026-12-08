<a id="readme-top"></a>

<br />
<div align="center">
  <a href="https://github.com/LukasVitek67/czek-ai-alpha">
    <img src="build/icon.png" alt="Ikona czek-ai" width="88" height="88">
  </a>

<h3 align="center">czek-ai</h3>

  <p align="center">
    Desktopový kódovací agent nad free modely. OpenCode píše kód, OmniRoute vybírá model, tahle appka oboje nainstaluje a spustí.
    <br />
    <a href="https://github.com/LukasVitek67/czek-ai-alpha/releases/latest"><strong>Stáhnout »</strong></a>
    <br />
    <br />
    <a href="docs/SCORECARD.md">Stav projektu</a>
    &middot;
    <a href="docs/TECHNICKY-PREHLED.md">Technický přehled</a>
    &middot;
    <a href="https://github.com/LukasVitek67/czek-ai-alpha/issues/new?template=chyba.md">Nahlásit chybu</a>
  </p>
</div>

> [!WARNING]
> **Alpha. Není hotová a bude se měnit.**
> Může padat, po změně u poskytovatele přestat odpovídat, nebo smazat rozpracovanou práci ve složce, kterou agentovi dáš. Rozhraní i uložená nastavení se mohou změnit bez převodu starých dat. Na úkol, o který nechceš přijít, si nejdřív udělej zálohu. Free limity se mění ze dne na den.

## O projektu

czek-ai vznikla pro třídu, která přišla o placené AI nástroje. Cíl je prostý. Každý spolužák má mít agenta, který umí pracovat na kódu, a celá třída ho může společně upravovat.

Appka je obal. Agent je [OpenCode](https://opencode.ai). Výběr modelu dělá [OmniRoute](https://github.com/diegosouzapw/OmniRoute). Pořadí modelů v tierech Max, High a dalších bere czek-ai z měření na úlohách, ne z názvu modelu. Když vedoucí model mlčí, další v závodě nastoupí hned. Modely s vyčerpaným limitem jdou z čela pryč dřív, než na ně agent narazí. Pojistky proti smyčkám sedí v pluginu `src/guard/`.

Veřejný souhrn volání je na [czek-ai-tierlist.vercel.app](https://czek-ai-tierlist.vercel.app). Appka tam posílá jen název modelu, počty povedených a nepovedených volání a dobu odpovědi. Vypínač je v menu czek-ai, položka Posílat anonymní statistiky modelů.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

### Postaveno na

[![Electron][Electron]][Electron-url]
[![Node.js][Node.js]][Node-url]
[![JavaScript][JavaScript]][JavaScript-url]

K tomu, mimo tenhle repozitář:

- [OpenCode](https://opencode.ai), agent
- [OmniRoute](https://github.com/diegosouzapw/OmniRoute), směrování modelů
- [electron-builder](https://www.electron.build/), sestavení instalátoru

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Instalace

Jedna volba podle toho, na čem sedíš. Zabalená appka si při prvním startu sama stáhne Node.js, OpenCode a OmniRoute do svého profilu. Bez práv správce. Na disku to bere zhruba 2,6 GB a několik minut. Další starty jsou rychlé. Průběh je v úvodním okně, během toho stahování appku nezavírej.

| Systém        | Co spustit                                                                                            | Ověření                               |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Windows 10/11 | instalátor z [Releases][release-url]                                                                  | cílová platforma, měřená              |
| Linux x64     | balíček z [v0.15.47-alpha](https://github.com/LukasVitek67/czek-ai-alpha/releases/tag/v0.15.47-alpha) | čisté Ubuntu, málo reálného používání |
| macOS         | jen ze zdrojů, příkaz `npm run dist:mac`                                                              | na skutečném Macu neověřené           |
| Vývoj         | `npm ci` a `npm start`                                                                                | Windows, Linux i macOS                |

### Windows

Z [nejnovějšího release][release-url], teď 0.15.53:

- `czek-ai-0.15.53-setup.exe` nainstaluje appku jednou, bez práv správce. Start potom trvá kolem 2 s.
- `czek-ai-0.15.53-portable.exe` se při každém spuštění znovu rozbaluje. Start trvá desítky sekund.

Soubor není podepsaný. SmartScreen ukáže varování. Další informace, pak Přesto spustit.

Bash a git si appka stáhne sama. Node.js a OmniRoute taky.

### Linux

Nejnovější release 0.15.53 má jen Windows. Linuxové balíčky jsou u [v0.15.47-alpha](https://github.com/LukasVitek67/czek-ai-alpha/releases/tag/v0.15.47-alpha).

- Ubuntu a Debian. `sudo apt install ./czek-ai-0.15.47-linux-amd64.deb`, pak czek-ai v menu aplikací.
- Bez instalace. Rozbal `czek-ai-0.15.47-linux-x64.tar.gz` a spusť `./czek-ai`.
- AppImage. `chmod +x czek-ai-0.15.47-linux-x86_64.AppImage` a spusť. Od 0.15.44 nepotřebuje `libfuse2`.

Bash a git bere ze systému. Node.js, OpenCode a OmniRoute stáhne do profilu.

### macOS

Sestavení musí běžet na Macu. DMG z Linuxu ani z Windows electron-builder nesloží.

```sh
npm ci
npm start
npm run dist:mac
```

`npm run dist:mac` složí `dist/czek-ai-<verze>-mac-arm64.dmg`, stejný soubor pro x64, a k tomu zip. DMG je podepsaný ad-hoc. Gatekeeper pořád chce ve Finderu pravý klik, Otevřít. Git bere ze systému. Když chybí, úvodní okno napíše, ať se spustí `xcode-select --install`, nebo `brew install git`, a agent se nespustí. Když vydání má zip a SHA-256, appka po potvrzení vymění běžící .app. Bez staženého souboru karta otevře stránku vydání. Node.js a OmniRoute jdou do `~/Library/Application Support/czek-ai`. Nástroj look umí snímek okna. První snímek potřebuje oprávnění Záznam obrazovky.

Když to na tvém Macu spadne, napiš [issue][issues-url]. Verze macOS, arm64 nebo x64, a log z `~/Library/Application Support/czek-ai/logs/`.

### Ze zdrojů

Potřebuješ [Node.js](https://nodejs.org) 22 nebo novější a [Git](https://git-scm.com).

```sh
git clone https://github.com/LukasVitek67/czek-ai-alpha.git
cd czek-ai-alpha
npm ci
npm start
```

Sestavení:

```sh
npm run dist:setup   # Windows, instalátor
npm run dist         # Windows, portable exe
npm run dist:linux   # AppImage, tar.gz, deb
npm run dist:mac     # DMG a zip, jen na Macu
```

### Složka pro třídu

Třicet studentů na jedné síti by jinak stáhlo OmniRoute každý zvlášť. Učitel jednou připraví sdílenou složku a studenti jedou z ní, i bez internetu.

```sh
czek-ai --priprav-tridu
```

Na Windows je vedle exe soubor `share/Pripravit-tridu.cmd`. Hotová složka `czek-ai-cache` má kolem 3 GB. Studenti spouští exe nebo setup položený vedle ní. Podrobnosti jsou v [share/PRECTI.txt](share/PRECTI.txt).

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Klíče

Každý si zakládá vlastní free klíče. Služby bez klíče mají limit na IP a ve škole ho sdílí celá třída. Bez vlastních klíčů agent skoro hned narazí.

Při prvním startu se otevře Průvodce klíči. Stejné okno je v menu czek-ai. Provede tě účty NVIDIA, OpenRouter, Gemini, Z.ai, GitHub, Mistral a OpenCode Zen. Každý klíč hned ověří. Na konci je tlačítko Vyzkoušet, že appka funguje. Stačí tři klíče. Rozumná trojice je NVIDIA, OpenRouter a Z.ai. Gemini je až od 18 let. Mistral chce telefon.

Klíč vlož bez slova Bearer, bez uvozovek a bez `NAZEV=`. Cizí klíč podle začátku průvodce uloží ke správné službě. Odkaz a e-mail odmítne.

Klíče zůstávají šifrovaně na tvém počítači. Do repozitáře, issue, screenshotu ani chatu nepatří. Když klíč unikne, zruš ho u poskytovatele a založ nový. Smazání commitu nestačí.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Použití

1. Vyber složku projektu. Jeden projekt, jedna složka.
2. V nabídce modelů nech `auto/coding`. OmniRoute bere model, který zrovna odpovídá, a při limitu přepne.
3. Zadávej menší, konkrétní úkol. Free modely jsou slabší než placené.

Když dojdou limity, appka napíše českou hlášku a odkáže na průvodce.

Delší popis funkcí je v [docs/TECHNICKY-PREHLED.md](docs/TECHNICKY-PREHLED.md). Čísla z měření jsou v [docs/SCORECARD.md](docs/SCORECARD.md).

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Stav

Čísla platí jen s důkazem v [docs/SCORECARD.md](docs/SCORECARD.md). Cíl je 10/10. Poslední přepsaná tabulka ve scorecardu je update 18 a pozdější měření, která skóre nezvedla, jsou pod ní.

| Oblast                      | Skóre | Co drží bod dolů                                               |
| --------------------------- | ----- | -------------------------------------------------------------- |
| Agent dokončí úlohu         | 9/10  | dlouhá relace na Windows 37/38, na Linuxu 4 z 5 běhů bez chyby |
| Rychlost                    | 9/10  | první start na Windows do plného výběru modelů 238 s           |
| Spolehlivost nové instalace | 9/10  | chybí učebna, 30 studentů na jedné IP                          |
| Mrtvé a visící modely       | 10/10 | hlídat i ve třídě                                              |
| Aktuálnost modelů           | 8/10  | neměřené modely se pořád řadí podle názvu                      |
| Nasazení pro třídu          | 7/10  | školní síť, antivir a 7 minut na OmniRoute                     |
| Bez registrace              | 7/10  | průvodce se skutečným spolužákem od nuly                       |

Windows je platforma, na kterou appka míří. Linux má sestavené balíčky a zkoušku na čistém Ubuntu. macOS je experiment.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Známé problémy

- První start na čistém počítači trvá minuty. OmniRoute je velká.
- Nabídka free modelů se u poskytovatelů mění. Měření se proto opakuje.
- Část hlášek je jen česky.
- Konzole OpenCode občas vypíše error i u kroku, který doběhl.
- Windows exe není podepsaná. macOS DMG je podepsaný ad-hoc. Gatekeeper stejně chce pravý klik, Otevřít.
- Release 0.15.53 nemá linuxové balíčky. Linux zůstává na 0.15.47.
- macOS není ověřený na skutečném Macu. Aktualizace výměnou souboru tam není.
- Ve škole bez vlastních klíčů agent narazí na společný limit IP.

Nové chyby piš do [issues][issues-url]. Šablona je [chyba](https://github.com/LukasVitek67/czek-ai-alpha/issues/new?template=chyba.md). Verze je v menu czek-ai, O aplikaci. Klíč do issue nepatří.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Co ještě chybí

- [ ] Dlouhá relace bez chyby i na Windows a ve víc bězích
- [ ] Rychlejší první start na Windows
- [ ] Zkouška ve třídě, víc počítačů na jedné IP a průvodce od nuly
- [ ] Skutečný školní počítač. SmartScreen, antivir, proxy
- [ ] Menší balík OmniRoute
- [ ] macOS puštěný na skutečném Macu
- [ ] Pořadí neměřených modelů bez heuristiky podle názvu

Celý seznam mezer je sloupec Co chybí do 10 ve [scorecardu](docs/SCORECARD.md). Nápady jsou v [issues][issues-url].

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Jak se zapojit

Opravit text, nahlásit pád, nebo appku zkusit na svém počítači, pomáhá stejně jako větší změna kódu. Postup, testy a kontrola klíčů před commitem jsou v [CONTRIBUTING.md](CONTRIBUTING.md). Pravidla pro AI asistenty jsou v [CLAUDE.md](CLAUDE.md).

1. Fork a větev, třeba `git checkout -b oprava-neco`.
2. `npm ci`, úprava, testy, kterých se změna týká.
3. Commit, push, pull request. Napiš, co a proč. Když tvrdíš zrychlení, přilož čísla před a po.

Za text, který napíše asistent, zodpovídáš ty.

<a href="https://github.com/LukasVitek67/czek-ai-alpha/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=LukasVitek67/czek-ai-alpha" alt="Přispěvatelé czek-ai" />
</a>

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Licence

[MIT](LICENSE). Copyright 2026 Lukáš Vítek a přispěvatelé czek-ai.

Skills ve složce `skills/` mají vlastní licence. OpenCode a OmniRoute se stahují z jejich zdrojů a platí pro ně jejich licence.

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Kontakt

Lukáš Vítek, [github.com/LukasVitek67](https://github.com/LukasVitek67).

Chyby a nápady patří do [issues][issues-url]. Repo je veřejné právě kvůli tomu.

Projekt: [github.com/LukasVitek67/czek-ai-alpha](https://github.com/LukasVitek67/czek-ai-alpha)

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

## Poděkování

- [OpenCode](https://opencode.ai)
- [OmniRoute](https://github.com/diegosouzapw/OmniRoute)
- Třída, která appku zkouší a doplňuje

<p align="right">(<a href="#readme-top">nahoru</a>)</p>

[issues-url]: https://github.com/LukasVitek67/czek-ai-alpha/issues
[release-url]: https://github.com/LukasVitek67/czek-ai-alpha/releases/latest
[Electron]: https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white
[Electron-url]: https://www.electronjs.org/
[Node.js]: https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[Node-url]: https://nodejs.org/
[JavaScript]: https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[JavaScript-url]: https://developer.mozilla.org/docs/Web/JavaScript
