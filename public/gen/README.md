# Tabulky generátorů (postavy, předměty, sídla a rychlé tabulky)

Veškerý obsah generátorů na stránce **Generátory** (postavy, krčmy, krámy, klepy, kořist, setkání, počasí, zakázky, popisy míst)
je v JSON souborech v této složce. Kód v `lib/gen/` obsahuje jen logiku – texty se upravují tady.

- `bohemia/` – Čechy 14. století, **česky**.
- `fantasy/` – obecná fantasy, **anglicky**.

Obsah tabulek je vždy v jazyce prostředí (Čechy česky, Fantasy anglicky) bez ohledu na jazyk aplikace;
překládají se jen popisky uživatelského rozhraní.

## Rychlý postup

1. Otevři příslušný soubor (seznam níže) a přidej položku do pole `"items"`.
2. Spusť `npm run check:gen` – zkontroluje JSON, tvar položek, zástupné symboly i kostky
   a vypíše přesně soubor a číslo položky, pokud je něco špatně. **Spusť ho vždy před pushnutím.**
   (Kontrola běží i automaticky před `npm run build`, chybná data build zastaví.)
3. `git commit` a `git push` – zhruba **do minuty po pushnutí** je změna na webu.
   Tabulky se načítají při otevření stránky Generátory (bez cache), stačí stránku obnovit.

Aplikace je k chybám tolerantní: prázdné a poškozené položky přeskočí (s varováním v konzoli prohlížeče),
neznámé klíče ignoruje a prázdná tabulka vrátí „—“. Pokud se soubor nepodaří načíst nebo není platný JSON,
stránka ukáže, **který soubor** selhal. Na `check:gen` ale nezapomínej – chyby najde dřív.

## Formát souboru

Každý soubor vypadá takto:

```json
{
  "$doc": "Krátký popis tabulky a jejích polí.",
  "items": [ ... ]
}
```

Klíče začínající `$` nebo `_` jsou komentáře (např. `"$note": "..."` uvnitř položky) a aplikace je ignoruje.
Formát položek určuje `schema` v `index.json`:

### `strings` – seznam textů

```json
"items": [
  "Jizva přes levé obočí, nejspíš od cepu.",
  { "text": "Pihovatý obličej a vlasy barvy zralé pšenice.", "weight": 3 }
]
```

Položka je buď text, nebo objekt s `text` a nepovinnou `weight` (váha: 3 = třikrát častěji, 0 = vypnuto).

### `lists` – pojmenované seznamy

```json
"items": [
  { "key": "m", "values": ["Ješek", "Mikuláš", "Hašek"] },
  { "key": "f", "values": ["Anežka", "Dorota"] }
]
```

Kód si seznam bere podle `key` (např. mužská / ženská jména, id krajiny, `<id místa>.see`).
Klíče, které kód nezná, se nepoužijí – nový klíč má smysl jen tam, kde to popisuje `$doc`
(např. nová krajina v `encounter-doing.json` musí mít stejné id jako v `encounter-terrains.json`).

### `records` – objekty s danými poli

```json
"items": [
  {
    "text": "Na Kutné Hoře prý narazili na žílu tak bohatou, že havíři nosí stříbro domů v čepicích.",
    "truth": "napůl",
    "note": "žíla je bohatá, ale perkmistr hlídá každý kousek"
  }
]
```

Která pole položka má, říká `fields` v `index.json` (a `$doc` souboru). Typy polí:

| Typ | Význam |
|---|---|
| `string` | text |
| `number` | číslo (bez uvozovek) |
| `dice` | vzorec kostek jako text, např. `"2d4+1"` |
| `string[]` | seznam textů `["a", "b"]` |
| `enum:a\|b` | jedna z uvedených hodnot (např. `"truth": "pravda"`) |
| `enum[]:a\|b` | seznam hodnot z výčtu |
| `object`, `ages`, `object[]` | vnořený objekt (věková rozmezí, členové skupiny …) |

Otazník (`string?`) znamená nepovinné pole. Všechny `records` tabulky (kromě těch, které `weight` mají jako vlastní pole,
např. `npc/origins.json`) navíc přijímají nepovinné `"weight"` jako u `strings`.

## Texty: zástupné symboly a rod

| Zápis | Význam | Příklad |
|---|---|---|
| `{name}` | celé jméno postavy (vždy 1. pád, jako podmět) | „{name} hledá svědky.“ |
| `{first}` | křestní jméno | |
| `{occupation}` | povolání postavy | |
| `{they}` `{them}` `{their}` `{theirs}` `{themself}` | anglická zájmena podle rodu (fantasy), i s velkým písmenem `{They}` | „{They} keep {their} word.“ |
| `{klíč}` | náhodná hodnota z `npc/fillers.json` daného prostředí | `{town}`, `{townLoc}`, `{rival}`, `{item}` … |
| `{mužský\|ženský}` | tvar podle pohlaví postavy | „{byl\|byla}“, „{starý\|stará}“, „{mu\|jí}“ |
| `{he\|she\|they}` | fantasy: třetí tvar pro neutrální rod | |
| `M:` / `F:` na začátku | položka jen pro muže / ženy (předpona se nezobrazí) | „M: Zastřižený plnovous …“ |

Příklady:

```text
{name} {zaslechl|zaslechla} v krčmě, že havíři chystají vzpouru proti perkmistrovi.
{name} potřebuje svědky u soudu: {rival} tvrdí, že {mu|jí} dluží peníze, a lže.
F: Vlasy schované pod bílým šátkem, zpod něhož trčí rezavý pramen.
```

U výplní (`fillers.json`) musí sedět pád: např. `town` = 1. pád („Kutná Hora“), `townLoc` = 6. pád s předložkou
(„v Kutné Hoře“) – viz `$doc` v `bohemia/npc/fillers.json`. Nový klíč výplně stačí přidat do `fillers.json`
a pak ho lze použít v libovolném textu prostředí.

Kostky v textu („2d6“, „1d20+4“, „3d8 + 2“) se v aplikaci samy změní na klikací hod. `check:gen` ověří, že jsou platné
(1–200 kostek, 2–1000 stěn).

## Nová tabulka (nový soubor)

1. Vytvoř JSON soubor (název jen ASCII, např. `tables/tavern-games.json`) s `$doc` a `items`.
2. Zapiš ho do `index.json` daného prostředí:

   ```json
   { "id": "tables.tavernGames", "file": "tables/tavern-games.json", "schema": "strings" }
   ```

   U `records` přidej `"fields": { "text": "string", "price": "number?" }`; pokud texty používají vlastní
   zástupný symbol, který dosazuje kód, uveď ho v `"placeholders": ["gold"]`.
3. Aby se tabulka v generátoru objevila, musí ji kód použít (`d.s("tables.tavernGames")` v
   `lib/gen/<prostředí>/tables.ts`) – to už je úprava kódu. Samotné přidání **položek** do existujících tabulek
   kód nepotřebuje.
4. `npm run check:gen`, commit, push.

Soubor, který v `index.json` není, se nenačte (`check:gen` na to upozorní).

## Seznam tabulek – Čechy 14. století (`bohemia/`)

| Soubor | Formát | Položek | K čemu slouží |
|---|---|---:|---|
| `npc/origins.json` | records | 10 | Stavy / původ postav. |
| `npc/occupation-categories.json` | records | 8 | Kategorie povolání (id se používá v occupations.json → cat). |
| `npc/occupations.json` | records | 138 | Povolání. |
| `npc/appearance.json` | strings | 53 | Vzhled postavy. |
| `npc/voice.json` | strings | 31 | Hlas a způsob řeči. |
| `npc/mannerisms.json` | strings | 49 | Zvyky a manýry. |
| `npc/interactions.json` | records | 30 | Jak jedná s lidmi. |
| `npc/talents.json` | strings | 49 | Nadání a dovednosti. |
| `npc/ideals.json` | records | 39 | Ideály. |
| `npc/bonds.json` | strings | 35 | Pouta (k čemu nebo komu je postava vázaná). |
| `npc/flaws.json` | strings | 34 | Slabosti a vady. |
| `npc/secrets.json` | strings | 35 | Tajemství (jen pro PJ). |
| `npc/goals.json` | strings | 34 | Cíle a touhy. |
| `npc/hooks.json` | strings | 36 | Háčky pro družinu. |
| `npc/fillers.json` | lists | 102 | Náhodné výplně pro {klíč} v textech (key = název klíče). |
| `names/first-names.json` | lists | 154 | Křestní jména (m = mužská, f = ženská; jen jména užívaná v Čechách do 14. stol.). |
| `names/surnames.json` | records | 78 | Příjmení a přízviska (m = mužský, f = ženský tvar). |
| `names/origin-predicates.json` | lists | 93 | Přídomky podle původu. |
| `names/noble-adjectives.json` | records | 16 | Přídavná jména pro šlechtické přídomky ve 2. |
| `names/nobility.json` | lists | 48 | Šlechtické přídomky. |
| `names/germans.json` | lists | 52 | Němečtí měšťané. |
| `names/jews.json` | lists | 45 | Židovská jména. |
| `names/foreigners.json` | lists | 52 | Cizinci. |
| `names/nicknames.json` | lists | 60 | Přezdívky. |
| `names/sign-adjectives.json` | records | 12 | Přídavná jména pro domovní znamení ve 2. |
| `names/taverns.json` | lists | 62 | Názvy krčem. |
| `names/shops.json` | records | 10 | Názvy krámů podle druhu (kind = id z tables/shop-kinds.json). |
| `names/villages.json` | lists | 79 | Vesnice. |
| `names/towns.json` | lists | 72 | Města. |
| `tables/origin-singular.json` | records | 10 | Jak se stav píše u jedné osoby (m/f), např. |
| `tables/tavern-types.json` | strings | 10 | Druh krčmy. |
| `tables/tavern-atmosphere.json` | strings | 14 | Atmosféra v krčmě. |
| `tables/tavern-food.json` | records | 14 | Jídla v krčmě. |
| `tables/tavern-drinks.json` | records | 11 | Pití v krčmě. |
| `tables/tavern-patrons.json` | strings | 22 | Co dělají hosté (připojí se ke jménu hosta). |
| `tables/shop-kinds.json` | records | 10 | Druhy krámů. |
| `tables/shop-items.json` | records | 110 | Zboží krámů. |
| `tables/shop-guild-notes.json` | strings | 10 | Poznámka o cechu. |
| `tables/shop-quirks.json` | strings | 16 | Zvláštnost krámu. |
| `tables/rumors.json` | records | 50 | Klepy a pověsti. |
| `tables/trinkets.json` | strings | 68 | Drobnosti a nálezy. |
| `tables/loot-valuables.json` | records | 36 | Cennosti. |
| `tables/loot-wonders.json` | strings | 8 | Vzácné „zázračné“ nálezy (pověry, slabý nebo žádný účinek). |
| `tables/loot-bands.json` | records | 4 | Úrovně kořisti (výběr v menu). |
| `tables/loot-coins.json` | records | 10 | Mince podle úrovně (band = id z loot-bands.json). |
| `tables/encounter-terrains.json` | records | 8 | Krajiny pro setkání (výběr v menu). |
| `tables/encounter-groups.json` | records | 92 | Skupiny pro setkání. |
| `tables/encounter-doing.json` | lists | 40 | Co skupina dělá – specificky pro krajinu (key = id krajiny). |
| `tables/encounter-doing-generic.json` | strings | 20 | Co skupina dělá – obecné, pro všechny krajiny. |
| `tables/encounter-twists.json` | strings | 22 | Zvrat setkání. |
| `tables/weather-seasons.json` | records | 4 | Roční období (výběr v menu). |
| `tables/weather.json` | records | 36 | Počasí podle období (season = id období). |
| `tables/weather-wind.json` | lists | 20 | Vítr podle období (key = id období). |
| `tables/weather-sayings.json` | lists | 16 | Pranostiky podle období (key = id období). |
| `tables/quest-patrons.json` | records | 16 | Zadavatelé zakázek. |
| `tables/quest-tasks.json` | records | 17 | Úkoly. |
| `tables/quest-complications.json` | strings | 16 | Komplikace zakázky. |
| `tables/quest-rewards.json` | strings | 16 | Odměny. |
| `tables/room-kinds.json` | records | 5 | Druhy míst pro popis (výběr v menu). |
| `tables/room-details.json` | lists | 114 | Detaily míst. |
| `items/categories.json` | records | 9 | Kategorie předmětů (id, label, weight). |
| `items/types.json` | records | 63 | Typy předmětů: name, g = rod (m/f/n), cat, price v groších, materials, stats (herní hodnoty), weight v kg, tags. |
| `items/materials.json` | records | 24 | Materiály: adj ve třech rodech `{ocelový\|ocelová\|ocelové}`, priceMult. |
| `items/qualities.json` | records | 5 | Zpracování: adj do názvu, priceMult, weight, tone (good/bad/neutral). |
| `items/properties.json` | records | 33 | Zvláštní vlastnosti bez magie (krvácení, vyvážení, vzhled pro Přesvědčování / Zastrašování…). tone, priceMult, cats/tags/qualities = kde se smí objevit. |
| `items/looks.json` | records | 30 | Vzhled a detaily (cats = kategorie). |
| `items/histories.json` | records | 20 | Původ předmětu; rodové tvary `{|a|o}` podle rodu předmětu. |
| `towns/sizes.json` | records | 5 | Velikosti sídel: pop, houses, šance na hradby / hrad / klášter / řeku, places = kolik míst, village, mining. |
| `towns/lords.json` | records | 9 | Vrchnost; `{lord}` `{lady}` `{knight}` `{abbot}` se nahradí jménem. sizes = jen pro tyto velikosti. |
| `towns/character.json` | records | 10 | Ráz sídla. |
| `towns/economy.json` | records | 9 | Obživa. |
| `towns/places.json` | records | 25 | Místa očíslovaná na mapce: kind, label, where (kde na mapce), texts, name (tavern / shop:<druh>), weight ≥ 50 = vždy, unique. |
| `towns/people.json` | records | 18 | Významní lidé: role `muž/žena`, origin (původ pro jméno), gender. |
| `towns/problems.json` | strings | 18 | Potíže a háčky pro družinu. |

## Seznam tabulek – Fantasy (`fantasy/`)

| Soubor | Formát | Položek | K čemu slouží |
|---|---|---:|---|
| `npc/origins.json` | records | 11 | Rasy (původ). ages = věková rozmezí, weight = četnost, abilityBonus, speed, creatureType, features, senses, languages. |
| `npc/occupation-categories.json` | records | 8 | Kategorie povolání (id se používá v occupations.json → cat). |
| `npc/occupations.json` | records | 120 | Povolání. cat = kategorie, roles = herní role (první je nejčastější), gender/origins = omezení. |
| `npc/appearance.json` | strings | 49 | Vzhled. |
| `npc/voice.json` | strings | 30 | Hlas a řeč. |
| `npc/mannerisms.json` | strings | 46 | Zvyky a manýry. |
| `npc/interactions.json` | records | 30 | Jak jedná s lidmi: trait + tip pro PJ. |
| `npc/talents.json` | strings | 47 | Nadání. |
| `npc/ideals.json` | records | 38 | Ideály s lean (good/evil/lawful/chaotic/neutral/any). |
| `npc/bonds.json` | strings | 34 | Pouta. |
| `npc/flaws.json` | strings | 34 | Slabosti. |
| `npc/secrets.json` | strings | 34 | Tajemství (jen pro PJ). |
| `npc/goals.json` | strings | 34 | Cíle. |
| `npc/hooks.json` | strings | 34 | Háčky pro družinu. |
| `npc/fillers.json` | lists | 77 | Výplně pro {klíč} v textech (place, faction, item, rival, relative, creature, deity). |
| `names/human.json` | lists | 460 | Lidská jména po kulturách (klíče <kultura>.first.m\|f\|n, <kultura>.last, <kultura>.syl.*). |
| `names/elf.json` | lists | 117 | Jména rasy elf (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/dwarf.json` | lists | 103 | Jména rasy dwarf (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/halfling.json` | lists | 66 | Jména rasy halfling (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/gnome.json` | lists | 95 | Jména rasy gnome (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/orc.json` | lists | 83 | Jména rasy orc (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/tiefling.json` | lists | 68 | Jména rasy tiefling (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/dragonborn.json` | lists | 66 | Jména rasy dragonborn (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/goliath.json` | lists | 58 | Jména rasy goliath (first.m/f/n = jména, syl.* = slabiky, další klíče viz $doc). |
| `names/places.json` | lists | 183 | Slova pro názvy hostinců, měst a lodí. |
| `names/shops.json` | records | 10 | Slova pro názvy obchodů podle druhu (kind = id z tables/shop-kinds.json). |
| `tables/rumors.json` | records | 48 | Klepy, truth = true / false / half-true. |
| `tables/trinkets.json` | strings | 66 | Drobnosti. |
| `tables/tavern-atmosphere.json` | strings | 14 | Atmosféra hostince. |
| `tables/tavern-dishes.json` | records | 12 | Jídla s cenou (text + price). |
| `tables/tavern-drinks.json` | records | 10 | Pití s cenou (text + price). |
| `tables/tavern-patrons.json` | strings | 20 | Hosté. |
| `tables/tavern-lodging.json` | strings | 4 | Cena noclehu. |
| `tables/shop-kinds.json` | records | 10 | Druhy obchodů (id, label, ownerJob). Nový druh potřebuje i zboží a slova pro název. |
| `tables/shop-wares.json` | records | 118 | Zboží podle druhu (kind), cena je součástí textu. |
| `tables/shop-quirks.json` | strings | 16 | Zvláštnosti obchodů. |
| `tables/loot-bands.json` | records | 4 | Úrovně kořisti (menu), magicChance = šance na kouzelný předmět 0–1. |
| `tables/loot-coins.json` | records | 12 | Mince podle úrovně: count × d sides × mult, unit. |
| `tables/loot-gems.json` | records | 26 | Drahokamy podle hodnoty (value v gp). |
| `tables/loot-art.json` | records | 20 | Umělecké předměty podle hodnoty. |
| `tables/loot-gem-tiers.json` | records | 8 | Které hodnoty drahokamů a kolik kusů (min–max) pro úroveň. |
| `tables/loot-art-tiers.json` | records | 7 | Které hodnoty uměleckých předmětů pro úroveň. |
| `tables/loot-magic-items.json` | records | 30 | Kouzelné předměty podle úrovně (band). |
| `tables/loot-containers.json` | strings | 8 | V čem je poklad uložen. |
| `tables/encounter-terrains.json` | records | 10 | Krajiny (menu). |
| `tables/encounter-groups.json` | lists | 120 | Skupiny tvorů podle krajiny (key = id krajiny), začínají kostkami: „2d4 wolves (CR 1/4)“. |
| `tables/encounter-activities.json` | strings | 22 | Co tvorové dělají. |
| `tables/encounter-twists.json` | strings | 22 | Zvraty setkání. |
| `tables/weather-seasons.json` | records | 4 | Roční období (menu). |
| `tables/weather.json` | records | 36 | Počasí podle období (season, text, note = herní dopad). |
| `tables/weather-temps.json` | lists | 16 | Teploty podle období (key = id období). |
| `tables/weather-winds.json` | strings | 5 | Vítr. |
| `tables/weather-tomorrow.json` | strings | 4 | Předpověď na zítřek. |
| `tables/quest-patrons.json` | strings | 16 | Zadavatelé úkolů. |
| `tables/quest-tasks.json` | strings | 16 | Úkoly. |
| `tables/quest-complications.json` | strings | 16 | Komplikace. |
| `tables/quest-rewards.json` | strings | 16 | Odměny; {gold} = hozená částka zlaťáků. |
| `tables/quest-names.json` | lists | 24 | Názvy výprav „The {a} {b}“. |
| `tables/room-kinds.json` | records | 5 | Druhy místností (menu). |
| `tables/room-sounds.json` | strings | 12 | Zvuky. |
| `tables/room-smells.json` | strings | 12 | Pachy. |
| `tables/room-details.json` | lists | 84 | Detaily místností: key = „<id místnosti>.sights\|features\|hazards“. |
| `items/categories.json` | records | 9 | Item categories. |
| `items/types.json` | records | 42 | Item types: price in gp, weight in lb, stats, tags. |
| `items/materials.json` | records | 18 | Materials (adj, priceMult). |
| `items/qualities.json` | records | 5 | Craftsmanship. |
| `items/properties.json` | records | 22 | Special properties incl. magic (tone „magic“). |
| `items/looks.json` | records | 20 | Looks. |
| `items/histories.json` | records | 16 | Item stories. |
| `towns/sizes.json` | records | 4 | Settlement sizes (see Bohemia). |
| `towns/lords.json` | records | 6 | Who rules it. |
| `towns/character.json` | records | 6 | Atmosphere. |
| `towns/economy.json` | records | 6 | Livelihood. |
| `towns/places.json` | records | 15 | Numbered places on the sketch map. |
| `towns/people.json` | records | 8 | Notable people. |
| `towns/problems.json` | strings | 10 | Trouble / hooks. |

Počty položek odpovídají stavu při vytvoření tohoto souboru; aktuální přehled vypíše `npm run check:gen`.
