# Weer-limiet

Een mod voor Claude die de achtergrond verandert in een weerscène die laat zien hoeveel van je Claude-gebruikslimiet er nog over is. Bij veel ruimte schijnt de zon. Hoe minder er over is, hoe donkerder en natter het weer, tot onweer als de limiet bijna op is.

| Over | Weer |
| --- | --- |
| 100–80% | Strakblauwe lucht, volle zon |
| 80–60% | Zon met een paar wolkjes |
| 60–40% | Bewolkt, grijzig licht |
| 40–20% | Donkere wolken, motregen |
| 20–0% | Onweer met af en toe bliksem, bijna nachtdonker |

Het weer verandert geleidelijk, per procent. De wolken en regen bewegen rustig en de chat blijft altijd goed leesbaar. Een klein label toont het actuele percentage.

## Installeren

In de desktop-app: klik op **Plugins** in de linkerbalk (of op **+** naast het invoerveld, dan **Plugins**), kies **Add marketplace** met `rezwanrassulyar-cyber/weer-limiet`, en daarna **Add plugin** bij *weer-limiet*.

In een terminal-sessie van Claude Code:

```
/plugin install weer-limiet --marketplace rezwanrassulyar-cyber/weer-limiet
```

Vanuit een shell:

```bash
claude plugin install weer-limiet --marketplace rezwanrassulyar-cyber/weer-limiet
```

Kies bij de vraag om een scope voor **user**, dan laadt de mod in elke nieuwe sessie.

## Gebruik

- `/weer`: hoeveel er over is, in welk venster en wanneer het reset
- `/weer label uit` / `/weer label aan`: percentage-label verbergen of tonen
- `/weer test 30`: een stand bekijken; `/weer auto`: terug naar het echte gebruik

## Goed om te weten

- **Geen extra kosten of verbruik.** De mod leest alleen de percentages die Claude bij elk antwoord al meekrijgt en stelt Claude zelf geen vragen.
- **Welk percentage telt:** Claude heeft een limiet per 5 uur en per week; het weer volgt de limiet met het minste over. Elke gebruiker ziet zijn eigen limiet.
- **Alleen met een abonnement** (Pro of Max) komen deze cijfers mee.
- De achtergrond tekent in de desktop-app en op mobiel; de terminal toont geen achtergrond.
