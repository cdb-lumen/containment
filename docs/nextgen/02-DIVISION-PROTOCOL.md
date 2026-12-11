# Division Protocol — the boon system

The run's reward system. It replaces rig selection and the flat boon draft with one structure taken
from the best of the genre: Hades supplies the backbone (sources with one identity each, boons that
own input slots, rarity that scales numbers, levelling, two-source and capstone boons, choosing the
next reward at the door), Slay the Spire the pity counter and the right to pass, Enter the Gungeon
and Balatro the habit of showing what a pick will open, Risk of Rain 2 a build that stays on screen
(the capstone strip). "How it compares" at the end says where it leads and where it still trails.

Code: `src/game/roguelike/divisions.ts` (rules and data), `cacheDraft.ts` (what a reward offers),
`boonStats.ts` and `src/game/abilities/abilityStats.ts` (scalable numbers), `expedition.ts` (flow).

## The marine starts with almost nothing

No rig selection. A run starts with the rifle and one built-in dash, **Thruster Evade** (`evade`,
belongs to no Division). Everything else is drafted, slot by slot. Kits are mixed: Seismic Slam
on Q, Tesla Pylon on F and Whiteout on V is a legal build.

## Divisions

Four core Divisions reuse the rig ids; a fifth is slotless support.

| Id | Division | Colour | Status | Speaker |
| --- | --- | --- | --- | --- |
| `breacher` | Ordnance | `#ffb454` | Launch | Chief Okoro |
| `cryo` | Cryogenics | `#7fd6ff` | Chill / Freeze | Dr. Lindqvist |
| `pyro` | Thermal | `#ff7a2e` | Burn | Engineer Reyes |
| `arc` | Power Grid | `#b79cff` | Shock | RELAY |
| `logistics` | Logistics | neutral | none | Quartermaster Hale |

Hostile red-orange `#ff5a36` and acid green `#9dff5a` stay reserved for enemies. Gold `#ffd27a` is
the Experimental rarity colour and marks rare rewards only.

## Boon classes

| Class | What it is | Requirement |
| --- | --- | --- |
| Core | Fills one of five slots: weapon (LMB), dash (SHIFT), tactical (Q), power (F), overdrive (V). Four weapon infusions (one at a time) and the sixteen abilities. | An empty slot, an upgrade to the neutral dash, or a swap that leaves previously met requirements intact. Requirements are checked against the completed replacement kit, without counting the boon being checked. A swap arrives one rarity tier higher, and from sector 11 it also pays the Install bonus (a refit). |
| Amplifier | Passive that builds on a Division's status. | That Division's status source (any of its Cores). |
| Augment | Changes one ability. | That ability equipped. |
| Support | Logistics passive: survival, economy, mobility. | Mostly none. |
| Cross-link | Combines two Divisions. All ten pairs have two links each. | First of a core pair: a Core and a second boon from each Division; depth 4 or later. Second ("Resonant"): the same, plus Resonance active in both Divisions; depth 7 or later (sector 8). Logistics Cross-link: a Core and a second boon from the core Division, and one Logistics card; depth 4 or later. Second Logistics link: a Core and active Resonance in the core Division, one actual Logistics card, and the recipe status and slot if listed; sector 8 or later. |
| Singular | One capstone per Division. | Five boons from that Division, two of them Cores; depth 8 or later. |

Three boons from one Division switch on its **Resonance** bonus.

### Stations and two-source links

Gunnery is a ship station, not a Division. Cache faces lead with the gun or
fitted move and what the shot does. Focus a card and press I for exact ranges,
numbers and fallback order. Taking its signal reserves the named card in the
next Gunnery Cache alongside two shared choices. Spotter Sight is available from sector 3.
Switch guns and land a direct hit on a surviving enemy to mark it for three seconds. Another
direct hit staggers a susceptible mark once. Resistant marks use a diamond and report
why they did not stagger. A spent bracket dims unless a held link can still use the mark.

Ice Stitch and Switchyard highlight the mark only when the equipped shot can reach
it. Pilot Light highlights receivers only when the shot contacts them first. These
hints read the equipped gun's next spread and never settle payments. A narrow, dim line
means line up or wait. A thicker, brighter cue means the equipped gun can fire now.
A dim cue after changing guns may need a fresh mark. Carry Through only draws its rear
hex when the next round can reach it. A blocked Riposte reply keeps its window and
shows a dim triangle until the next round can reach the attacker. If
instructions coincide, a ready cue takes priority. At equal readiness, Ice Stitch
takes priority over Switchyard at the mark and Switchyard takes priority over a Pilot
Light path along the same endpoints.

A later Gunnery Cache reserves one eligible, unowned link. New expeditions issue station
edition 9, which rotates ready links by sector and lets a pinned recipe take priority (see
"Pursue a station recipe" below); saves from earlier editions keep their own dealer
order. The signal names the exact link and it stays reserved across Continue and rerolls. Partner Division Caches
can roll a link in their usual Cross-link slot. A Logistics Cache can draw Return Round
when no existing Logistics maneuver qualifies. All five links require Spotter Sight and
neither the tool nor the links count toward Division Resonance.

Flight Deck joins Gunnery in edition 7 with one pair. Return Pad is offered
from sector 3 with an equipped dash, including Evade. A qualifying dash leaves
a pad of radius 32 at departure for three seconds. Walk back onto it after a dash
of at least 60 units to stagger up to two visible pursuers within 80 units for 0.45 s. From sector 5, a Flight Deck Cache can reserve Cold Crossing
if the build has Return Pad and a Cryogenics chill producer. Chill pursuers,
dash past them, then walk back onto the pad. A dim strip traces the dash when
a chilled pursuer is in the lane. A bright strip prompts the final step, and only
when a pursuer is forecast to be both still chilled and still inside the lane at
the moment the foot reaches the pad. The cue reads each body's present motion;
the step itself pays from where bodies actually stand.
Cold Crossing freezes up to two targets for 1.1 s in the 80-unit-wide lane
(capped at 260 units long). Resistant foes stagger for 0.45 s instead. Each pad pays once.

Edition 7 keeps edition 6's ready-stock rotation, pin priority and contested
Logistics slot. Edition 8 keeps edition 7's cards and numbers and adds the named
follow-up below. Edition 9 keeps those cards and numbers, offers a station tool
however late it is and puts a repeated Core in the Starting Cache.
Signals record the exact edition and reserved card for Continue.
Editions 1 through 8 keep their original spreads and signals. The remaining Flight Deck
links and all Fieldworks links are dormant in new expeditions. Transactions
without an edition keep the pre-station spread. The opt-in draft fixture can
stage a reserved edition with `forceStationLive: true`. Room handlers live in
`src/game/roguelike/stations/`. No transient station sites are saved.

#### Named follow-ups (from edition 8)

A player who takes a station tool gets one named chance to take the next step
toward its link, and a pinned recipe is named when its next step is on offer.
The signal that carries it says what it completes ("Finish your Return Pad: Cold
Crossing", "Next step for your Spotter Sight: Pilot Light", "Start your pinned
Switchyard") and says what the Cache holds. A held tool's step also says
"Offered once." The other signal stays as an ordinary alternative, so the player
can always walk past it.

| Stage | When it is due | What the signal does | What the Cache holds |
| --- | --- | --- | --- |
| `link` | The tool is held and a link is ready | Takes the second signal slot | The link, plus two shared choices |
| `part` | The tool is held and the partner's part is missing | Takes the second signal slot for the partner Division, naming the card it holds and what that card replaces | A card that supplies the part first, marked "For <link>" or "Trade for <link>", then that Division's usual cards |
| `tool` | The pinned recipe's tool is not held | Names the pinned station's signal when one appears on its own | The tool, plus two shared choices |

Rules:

- A held tool's `part` or `link` step arrives at the next signal step that can
  carry it. Healing, supply and Guardian rooms have no station signal, so it
  waits. It also waits rather than push out a Liaison's promised Division, the
  other station's signal or the last Division on offer. If a signal already on
  offer holds the step, it is named where it is.
- A pin alone never changes which signals appear.
- Each stage is offered once per expedition, taken or not. A held tool asks once
  about its station; a pin asks once about its recipe. A declined link can still
  arrive through the ordinary random signals and partner Caches.
- A pinned recipe is considered first, then held tools without a link, newest
  first. Without a pin, a `part` follow-up picks the link whose partner Division
  the build already holds most cards of.
- A follow-up's source is never also offered as a hazard signal.
- A follow-up is only named while the Caches left can finish its link: one for a
  missing tool, one for a missing part and one for the link.

##### The named part is an informed trade

A supplier that replaces nothing is always preferred. When only a swap can
supply the part, the player is told before committing:

- the signal names the card and the slot it takes ("This Cache holds Cryogenic:
  the Cryogenics chill your Return Pad needs. It replaces your Incendiary weapon
  (LMB)."), or says "It replaces nothing you hold.";
- the Cache banner reads "Trade Incendiary (LMB) for Cryogenic: chill for Cold
  Crossing." with the outgoing and incoming actions side by side;
- the marked card is labelled "Trade for Cold Crossing" and shows the same two
  halves above its resonance and recipe changes.

The card the signal names is computed from the dealer's own pool and seed
(`reservedPart`), so it is the card the Cache deals. The other two cards and
Salvage remain, so the trade is never forced.

##### Late tools (edition 9)

Edition 8 stopped offering a station tool once its recipes could not be
finished. Both tools work on their own from the first use, so edition 9 offers
them however late and withholds only the promise: the card and signal read
"Works on its own. Too few Caches left for a recipe.", with no checklist,
pairing hint or named follow-up, and the pursuit panel says a pinned recipe is
out of time. A late tool takes the shared station slot only when neither station
has anything else for it, and it yields to a recipe step that is due, so it never
costs a card that can still finish a recipe.

##### What a pin does

A pin marks a recipe and adds no signal. The pursuit panel says so and says where
the tool comes from ("A pin marks this recipe but adds no signal. Return Pad
comes from Flight Deck signals, which appear by chance from sector 3.").

Chance is why most deliberate pursuits miss. Of six Cold Crossing pursuits
measured in round 35, five were never shown Flight Deck. Across their 81 signal
steps without the pad, 29 lost the shared station slot on the roll, 23 were
Guardian rooms, 12 came before sector 3, 9 had no Division first signal, 4 were
under the late rule, 3 gave the slot to Gunnery and 1 showed it.

Round 36 measured a once-per-run turn for each station, pinned or not, and did
not ship it. With turns from sectors 7 and 10 all six pursuits reached Cold
Crossing, but forced-B completions fell from 30 of 30 to 26 and damage at the
sector 9 Guardian rose from 31 to 52. With turns from sectors 10 and 14, sectors
1 to 9 played as before, but damage per room after them rose by 11 to 25% and
two cohorts each lost a run. A station card costs a Division pick, and a
guaranteed signal makes every run that takes it pay that.

Round 35 measured three ways of letting a pin add or move station signals, and
dropped them all. Adding the tool at the first signal handed it out in nearly
every run and crowded out early Division picks. Turning the other station's
signal into the pinned one removed that station from pinned runs. A guarantee
from sector 10 still gave the pinned tool to every run and cut the other
station's tool owners by more than half.

| Link | Partner | First sector | Additional requirement and payoff |
| --- | --- | ---: | --- |
| Ice Stitch | Cryogenics | 5 | Shoot a sight mark chilled by Cryogenics. Plain chill does not qualify. Ice returns toward the gun, hitting up to three other enemies for 30 damage and one chill stack each. |
| Bank Warrant | Ordnance | 7 | Fit Bank Shot as Wall Bank. A paid ricochet into the mark deals 24 more damage and throws it along the wall toward a neighbor, or staggers a resistant mark. |
| Pilot Light | Thermal | 5 | With a Thermal burn on the mark, shoot a different, unlit enemy within 170 of it. The new target ignites and up to two enemies between them take 24. |
| Switchyard | Power Grid | 6 | Shoot a Grid-shocked mark from at least 110 away. A bolt on either side can deal 28 and shock one enemy within 145 of the mark. |
| Return Round | Logistics | 6 | Pay Piercing Rounds on the mark. Original pierces through it, Carry Through kills and pierces it, and Cross Bore drills it. The round travels back up to 6.25 m, dealing 26 damage and staggering each living enemy in its path. If the path is empty, it rebounds into the last enemy the shot passed through that still lives. If the lane is empty and no outbound contact survives, it leaves only a faint tracer. |

Each Gunnery link has its own 1.5-second cooldown. Loadout shows the required parts and the
HUD names what landed.

Every damaging direct weapon contact reaches Spotter Sight and the links through one
dispatch in `DepthGame.stationContact`, with status witnesses read before the hit lands.
That includes a rocket's confirmed direct primary; splash bystanders never mark or pay.
Pilot Light settles only on the discharge's direct primary. A piercing follow-up or a
shotgun pellet hitting a different enemy cannot ignite it. Return Round's Original
form counts a contact that Piercing Rounds
supplied past the weapon's own reach even when the target's last health caps the damage;
contacts the weapon could already reach (plasma's native pierce) still need the bonus
damage. Too heavy to throw, a Bank Warrant mark takes the card's 0.65 s stagger through
the native resisted-control status and the HUD says "Staggered heavy target". A receipt
keeps where each recipient stood when paid, so a branch that kills still draws to it,
and Return Round draws its tracer up to the end of the 6.25 m lane. Only actual
recipients get an impact and count toward the receipt. The receipt distinguishes a
return through other enemies from a rebound into the mark or rear target. An empty
trace still finishes its 0.22 s presentation at room clear without paying. The first
payment repeats the fitted shot instruction from the card. All three forms use the
pistol, rifle or plasma gun. The Ice Stitch strip and
Pilot Light's connection bypass the status-burst budget, which used to drop the strip
behind its own chill receipts. Pilot Light draws as fire: a warm link with flame bursts
along it, never the Grid arc.

`DepthGame.gunneryView` is a read-only view of the live mark (id, remaining time) and of
any setup the marine's next direct shot could use. `src/render/markers/StationMarkers.ts`
follows the marked actor with four Gunnery #b8c5cc sight corners, clears them on
replacement, expiry or death, and breathes them on a smooth curve in the last 0.9 s. It
briefly shows a usable setup in the partner's colour: the Ice Stitch strip back toward
the gun when the chilled mark has other enemies in it, Switchyard's two branch
recipients when the shocked mark is far enough away, and up to two unlit Pilot Light
targets near the burning mark. A dim setup shows for 1.8 s, fades, and re-arms
after 0.6 s away. A line-up brightens and stays visible while the gun is ready
and the mark and status are projected to last through contact. Switchyard times
the contact against the moving mark, so a mark walking away must still be shocked
on the tick the round reaches it. Each of its two bolts is lit by its own
recipient's projected position: a flank that is leaving stays dim while the other
stays bright. Switchyard also stays dim if an unobstructed round already in flight
is expected to pay first.

Three things already visible at the trigger pull keep a shot dim. A warned hatch
arrival that will appear in the path of a single round before it gets through
(including where bodies on that hatch will shove it). A Seismic Slam already
winding up, which will kill a flank, or throw the mark far enough that its shock
runs out before contact. A round already in the air that will spend a pending gun
swap on another enemy and move the mark. Ice Stitch also stays dim when the moving
mark will be off the shot line at contact, and it counts a body that has yet to
walk into the return lane only if it will be at least 6 units inside. Pilot Light
also stays dim when another body, squarely on the line where it stands now, would
take the round before it reaches the receiver. A graze, or a body the receiver will
walk in front of, does not count.

Pilot Light checks moving receivers and dims a shot when an airborne round
can still spend the same mark first, even at another receiver. A scheduled Pyro
zone or cinder pulse on the contact tick resolves before the projectile, so a
receiver it will light does not reserve the mark. A lethal Pilot shot, including a pistol execution
during a stagger that outlasts the flight, stays dim unless the line has another
enemy to scorch. Payable Pilot targets take the two display slots before futile
targets. Ice Stitch checks the projected return lane and still brightens a
lethal shot after a swap, since that shot cannot replace the mark. These are
short-horizon estimates, not promises about changing enemy paths or future
input. They never decide a hit. Bank Warrant (wall
geometry) and Return Round (front/rear alignment) have no cue yet.

### Resonant Cross-links

Each pair of Divisions has a second Cross-link, fired by a different action from the first, so a
two-Division build has two named destinations and a reason to finish both Resonances. They are
class `crosslink` with `resonant: true` in `BOON_META`; the gate is `RESONANT_CROSSLINK_MIN_DEPTH`
and `unmetRequirement` names the missing Resonance ("Needs Thermal Resonance (2/3 Thermal
boons)"). Like every capstone they are always Standard, capped by `BUILD_LIMITS`, and never spend
a cooldown or count a trigger without affecting an enemy.

| Pair | First Cross-link | Resonant Cross-link | What the player does |
| --- | --- | --- | --- |
| Cryogenics × Thermal | Thermal Shock: a hit on an enemy that is both chilled and burning bursts into steam | **Flashover**: a frozen enemy that dies ignites up to 4 enemies within 110 units for 22 | Freeze the middle of a pack, then kill it |
| Cryogenics × Power Grid | Superconductor: shock on a chilled enemy leaps on | **Cold Circuit**: chilling a shocked enemy freezes it at once for 1.2 s and deals 20 | Shock first, then chill |
| Cryogenics × Ordnance | Brittle Impact: a chilled enemy shatters when it slams | **Avalanche**: launching a chilled enemy sends an ice wave 260 units down the line for 34 and 2 chill | Line the pack up behind the target |
| Thermal × Power Grid | Plasma Arc: shock on a burning enemy bursts | **Live Fuse**: igniting a shocked enemy spreads fire to up to 4 other shocked enemies within 220 units for 16 | Shock the pack, then light one |
| Thermal × Ordnance | Meteor Slam: a burning enemy erupts when it slams | **Comet Trail**: launching a burning enemy leaves three cinder pools along 240 units | Launch through the pack, not at the wall |
| Power Grid × Ordnance | Ground Fault: a wall slam sends lightning | **Short Circuit**: a launched enemy that hits another shocks up to 3 within 90 units for 0.8 s and 24 | Launch enemies into each other |

Flashover needs a real freeze source (Cryo Nova, Whiteout or the Cryogenic infusion); Shattershot
alone cannot fire it, so it does not qualify. A freeze spent by the attack that kills (a
Shattershot, Icebreaker or Thermal Shock hit that kills, or the next pellet of the same blast)
still counts as a frozen death; a kill by any other attack does not, even one landing in the
same instant. Cold Circuit staggers an enemy that
resists control instead of freezing it and still deals its damage, so its mark and its count
read "Cold snap". Avalanche's wave is a box 260 units long and 92 wide.

### Logistics Cross-links

The first Logistics Cross-link for each core Division uses the same maneuver, which the
player performs on purpose: **prime an enemy with the Division's status, then dash through it.**
The dash already makes the marine unhittable, so the move is aggressive rather than safe, and
each payoff clears space around where the marine lands.

| Pair | Logistics Cross-link | What the player does |
| --- | --- | --- |
| Cryogenics × Logistics | **Icebreaker**: dashing through a chilled enemy freezes it for 1.2 s; dashing through a frozen one shatters it for 70 | Freeze with the dash, come back and break it |
| Thermal × Logistics | **Backdraft**: dashing through a burning enemy deals 40 to it, then 24 and ignition to up to 4 others within 110 units, and knocks them back | Light one, dash through the middle of the pack |
| Power Grid × Logistics | **Jumper Cable**: dashing through a shocked enemy carries its charge; where the dash ends, lightning hits up to 3 enemies within 170 units for 28 and shocks them for 0.8 s | Shock at range, land the dash where the next pack stands |
| Ordnance × Logistics | **Body Check**: dashing through a recovering or stunned enemy launches it along the dash and deals 20 | Dodge an attack through the attacker |

They are class `crosslink` with partner `logistics` (`LOGISTICS_LINK_THRESHOLD = 1`). Each first link has a
per-enemy cooldown of 1.5 s and no global cooldown: the dash's charges are the limit. Icebreaker
keeps separate clocks for its two steps, so a second dash charge (Reserve Thruster, Blitz Reset)
can shatter what the first one froze, and its card says so ("The freeze and the shatter each have
their own 1.5 second cooldown per enemy"). Shattershot's card names each of its triggers with
its own condition: a hit at three chill stacks, a wall slam on a chilled enemy, a dash through a
chilled or frozen one. A dash
through an unprimed enemy does nothing and spends nothing. Jumper Cable discharges once per dash
however many shocked enemies were passed. Body Check cannot launch a Guardian or an immovable
enemy; it staggers them, and its mark says so (an ordinary enemy that is already flying faster keeps
its launch and the mark reads "Launched"). Each dash maneuver is registered as a source of
the statuses it applies (`STATUS_SOURCES`: Icebreaker freezes and shatters, Backdraft burns and
launches, Jumper Cable shocks, Body Check launches), so a build whose only freeze is Icebreaker
qualifies for Zero Kelvin.
`MutationRuntime.dashThrough` reads the enemy's ice and fire once, on entry, and every card
answers to that reading: none can take the state from under another, and none loses its payoff
because an earlier one killed the enemy. Through a frozen enemy Icebreaker strikes for its 70
first and Shattershot's shatter and splash follow even if that strike killed it (two crawlers 30
units apart take 188 together, where the build before this fix dealt 70), whoever made the ice: a
freeze from Icebreaker itself carries no chill stacks and still shatters, so chill once, dash out
and back, and Shattershot pays on both crossings. Through a chilled enemy Shattershot shatters
first and Icebreaker freezes whoever is left standing (`ElementalRuntime.icebreak`). Combustion
comes last and pays on the fire the dash met, also when Icebreaker, Shattershot or Backdraft has
just killed the enemy. A shatter spends the freeze just before its own damage lands; a kill by
that attack is still a frozen kill, so Shard Harvest, Whiteout and Flashover pay on it whether a
bullet on a frozen enemy, Icebreaker or Shattershot did the killing. The marker is kept per
enemy and carries the attack that spent the freeze (`ElementalRuntime.justThawed(id, chain)`: the
weapon shot id for a pellet, the event chain for a dash or a secondary hit), and both kill hooks
ask for the same attack. It lasts 250 ms (`THAW_GRACE_MS`, the spread of one blast's pellets) and
ends when the enemy dies or the encounter resets, so a pellet of the same blast that lands a tick
later, or after the blast shattered a second enemy in between, still makes a frozen kill (both
cases lost the shard before). A separate hit that finishes the enemy earns nothing: before this rule a
pistol shot on an enemy Icebreaker had just shattered paid a neighbour 157 (a 50-point shard, an
85-point Whiteout burst and 22 Flashover); it now pays 0, the shatter's own kill still pays each
once, and a second pellet of the blast whose first pellet shattered still pays the shard. A dash's
own contact hit lands as part of the same attack as its dash-through effects on that enemy
(`MutationRuntime.dashContact`), so Ram finishing an enemy its own Shattershot just thawed is a
frozen kill: Ram through a frozen 100-health crawler with a neighbour 60 units away paid the
neighbour 36 and no shard before, and now 86 (the 50-point shard included). A Logistics Cross-link is drawn from its core Division's Cache like
that Division's other Cross-links, and a Logistics Cache always shows one eligible recipe (it
is the only way a Logistics signal can pay a new maneuver).

## Handling variants

Five Logistics Support cards use the same Fit step on newly rolled spreads.

| Card | Form A | Form B |
| --- | --- | --- |
| Breach Harvest | Breach Entry | Field Salvage |
| Phase Drain | Double Draw | Return Tap |
| Counterstrike | Riposte | Quickstep |
| Shock Absorber | Front Vent | Shock Carrier |
| Piercing Rounds | Carry Through | Cross Bore |

A new Support pick commits one form. Fit and Module details project numbers at the fitted rank. A Module targeting a held Support card can keep or switch its form, including adopting a form from Original. If the level targets another card, the Module names the newest usable held form card in that Division, then falls back to the newest overall. With no held subject, legal Support exchange candidates follow the Amplifiers in table order, with the target Division still preferred.

Missing form entries keep Original behavior. A per-spread Support cutover preserves earlier rolls and pending decisions. The next newly generated roll can offer Support Fit and refit even in a restored campaign. From depth 13 onward a new Support form card counts as one play-changing offer. A committed Module counts as a change only on switch, adoption or exchange.

Every live Amplifier (fifteen cards: five Ordnance, three Cryogenics, four Thermal, three Power Grid) is taken in one of two
forms. Each form asks the marine to use a button they already have differently: where to aim, how far to stand, when to finish
an enemy, where to dash or which gun to swap to. Both forms keep the card's Division, status requirement, rarity, level,
recipes and damage key; only the rule that pays changes. Names and card lines live in
`src/game/roguelike/handlingVariants.ts` (`HANDLING`), next to the numbers each form uses, so the card, the simulation and the
bot read the same reach and timing.

| Card | Form A | Form B |
| --- | --- | --- |
| Chain Reaction | **Straight Through**: Launch the front enemy down a row to drive the next one forward. | **Side Kick**: Launch one enemy into another to kick it toward a foe beside the impact. |
| Seismic Impact | **Wall Sweep**: Slam an enemy beside a wall to hit foes along that wall. | **Return Wave**: Slam an enemy into the far wall to send a wave back into the room. |
| Bull Rush | **Lead Shot**: Dash toward a target and fire ahead as you land. | **Parting Shot**: Dash away, turn and shoot back down your escape route. |
| Bank Shot | **Wall Bank**: Shoot a wall beside an enemy to bounce a round into it. | **Edge Bounce**: Shoot the outside enemy in a pack to bounce a round inward. |
| Gravity Grenade | **Center Pull**: Throw into the middle of a pack to pull enemies together before the blast. | **Lane Pull**: Throw past the front enemy to drag the file into the blast. |
| Shattershot | **Focus Break**: Keep shooting one chilled enemy until its ice breaks. | **Body Break**: Dash through a chilled enemy or slam it into a wall to burst the ice. |
| Ice Lance | **Broad Fan**: Shoot a chilled enemy at the edge of a crowd to fan ice through its neighbors. | **Long Needle**: Shoot through a chilled enemy lined up with distant foes. |
| Glacial Wake | **Rear Guard**: Dash away from pursuers to leave a frost patch in their path. | **Forward Camp**: Dash across an entrance to chill the ground where you land. |
| Kindling | **Slow Burn**: Light a tough enemy and keep it alive beside fresh targets. | **Torch Pass**: Finish a burning enemy inside a pack to pass the flame on. |
| Combustion | **Contact Burn**: Dash through a burning enemy to burst the pack around you. | **Distant Spark**: Back away from a burning enemy and shoot it to set it off. |
| Volatile Remains | **Short Fuse**: Kill the lead enemy just before its followers reach the body. | **Dash Fuse**: Kill an enemy near a group, then dash past its body to set it off. |
| Fragmentation | **Through Spray**: Finish the front enemy to spray fragments down the line behind it. | **Side Spray**: Finish the middle enemy to throw fragments out to both sides. |
| Ball Lightning | **Shot Relay**: Place an orb between two enemies, then shoot through it to burst it. | **Dash Relay**: Place an orb near your dash route and cross it to burst it. |
| Slipstream Mine | **Bait Mine**: Dash away from a pursuer and lead it over your starting point. | **Gate Mine**: Dash across an entrance to leave a mine where you land. |
| Crossfire | **Double Tap**: Hit a tough enemy, swap guns and hit that same enemy again. | **Split Pair**: Hit one enemy, swap guns and shoot a different enemy beside it. |

**Picking a form.** A Cache still deals three cards. Picking a handling card (click, 1 to 3, or Tab and Enter) opens a short step
"Fit <card>" with the two forms as buttons (`[data-handling="a"]`, `[data-handling="b"]`), each with its name and line; 1 and 2
choose, I shows the exact numbers, Escape goes back to the cards. The collapsed card face names both actions in one line
(`HANDLING[id].choose`). Nothing is claimed or paid until a form is chosen. If the Cache has a signal or wager step, the held card
keeps its form through that step and through Continue.

**Saves.** `BuildState.handlingVariants` maps an owned handling card to `'a'` or `'b'`. A missing map, or a missing entry for an
owned handling card, means the card was taken before forms existed: it keeps its original rule exactly, and no form is filled in on
load. A map that is not a plain record, names a card the build does not own, or holds any other value is corrupt and the save is
rejected. A claim for a newly dealt handling card without a form is refused.

**Draft.** From sector 14 (depth 13) a new Amplifier counts as a card that changes play for the late hold, after the existing
choices (fitted augments, Logistics moves and the rest of the wider pool). A Module counts too when it offers a real switch,
adoption from Original or exchange (see Module refit). Spreads saved before each change regenerate exactly as they were dealt.

**Combat.** The paid notice keeps the card's shape and adds the form's name ("Ice Lance · Long Needle" in the Loadout). The bot
takes a form with `chooseHandlingForm` (scripts/nextgen/playtest/handlingTactics.mjs; `--forms=a|b` forces one) and plays each
form's tactic from its Division file under `scripts/nextgen/playtest/handling/`.

**Module refit.** A Module still pays its level, and it also asks about a form:

- Module whose target is a held handling card: the level goes to it, and the player picks its form at the new rank, "Keep <current
  form>" or "Switch to <other form>". A card held from before forms shows both forms as a change from Original plus "Keep
  Original" when the level improves that rule. A fitted card already at its effective stat caps only offers the switch.
- Module whose target is something else while the build holds a handling card: the level goes to
  the target, and the Module names one held handling card (newest from the target's Division, else newest overall) to keep or
  switch. Example face: "Level Cryo Nova · Keep or switch Ice Lance".
- Module while the build holds no handling card: take the level, or spend the whole Module on one named handling card (Standard, level 1)
  in form A or B. No level goes to the target on an exchange. Without a legal candidate it stays a plain level.
- Keeping the current form still spends the Module (the level is the gain) and counts as a numerical pick. A switch replaces the
  form; ranks, recipes and Resonance do not change. The HUD says "<card> switched to <form>", and the next paid notice names
  the new form.

The Module step reuses the form step (`[data-reward-step="handling"]`, buttons `data-handling="a" | "b" | "original" | "level"`,
`[data-handling-back]`). The bot keeps or switches by a coin per seed, card and Module depth (`chooseModuleDecision`), so
about half of its refits switch; `--forms` still forces a form.

**Support forms.** The five passive Logistics Support cards (Breach Harvest, Phase Drain, Counterstrike, Shock Absorber,
Piercing Rounds) are taken in form A or B the same way, through the Fit step and Module refit (`SUPPORT_FORM_IDS` in
`handlingVariants.ts`, rules in `SupportHandling.ts`, bot tactics in `handling/logistics.mjs`). The other four Logistics cards keep
their single rule. Numbers that only steer the bot (such as `fileReach`) live in `HANDLING` but never show on a card.

## Rarity and Overclock

Every scalable boon and ability is drafted at a rarity: Standard ×1.0, Enhanced ×1.3, Prototype
×1.6, Experimental ×2.0. An Overclock Module raises one owned boon a level (up to 4): +0.35, +0.6,
+0.8. `potency = rarity multiplier + level bonus` multiplies the stats marked `scales` in the stat
tables. Cooldowns, counts and radii never scale. A damage cap scales only where the table marks it
(Wall Slam, Chain Reaction); caps that protect the frame budget are fixed. Capstones are always
Standard.

A stat may be marked `scales` only when the simulation reads it through the table. A number that
is still a literal in the runtime stays fixed, so a card never promises a bonus the game ignores.

A draft room adds one point of `luck` (up to 8) if none of its spreads showed a Prototype or better.
Seeing a Prototype or better on any roll resets luck when the room’s reward is claimed. Salvaging
the Cache settles luck the same way.

An Overclock Module only offers a boon whose next level changes at least one number after caps. A
boon already at its cap (Experimental Static Step's stun, for example) is never a target, and the
Module signal needs three targets that gain. The card leads with the number that moves.

## Run flow

1. **Starting Cache**: one Tactical ability from each of three Divisions. With a Liaison (see
   "Between runs") that Division's Tactical is always one of the three and is listed first. A
   carried Core Repeat adds its Core's Division on the first roll, after the Liaison's, so the
   Core is on offer beside two other choices. A reroll deals normally.
2. A draft room pays one **reward source**: a Division Cache (cards from that Division), a
   Logistics drop (three support boons) or an Overclock Module (level one of three owned boons).
   A Division signal is a promise: it is offered only while that Division can put at least two of
   its own cards in one Cache (`signalMinCards`), unless fewer than two sources can. A card topped
   up from another source is labelled "Also on offer", and a Cache with fewer than two own cards is
   headed "Shared Cache".
3. An **Install bonus** immediately deals a fresh Cache of the same source when a pick
   fills empty Power or Overdrive, or upgrades the neutral dash to a Division dash.
   It triggers once per room. Starting Cache picks, weapon infusions and Overclock cards do not
   trigger it. Bonus cards and rerolls survive checkpoint reloads.
   **Refit**: from sector 11 (`refitMinDepth`) a Core swap pays the same bonus, and its bonus Cache
   reserves its first card for an augment of an equipped ability that has none, so a finished kit
   can still learn a new button. A card that shows a bonus always pays it: if the swap spends the
   source, the bonus Cache fills from the fallback pools. A refit back to an ability the run has
   already swapped out is legal but pays no bonus (`RunState.swapped`), and its card says so, so
   trading two abilities back and forth is not a source of cards.
4. **Salvage**: on any Cache with cards, except the Starting Cache and a bonus Cache, the player may
   take no card and 35 credits instead (`CACHE_SALVAGE.pass`; an empty Cache still pays 60). Passing
   ends the reward like a pick: the next signal is still chosen and luck settles.
5. After the final pick the player chooses the source of the next draft room from two **signals**.
   The choice is passed with the claim: `chooseOffer(key, signal)`. There is no extra run phase.
   A station follow-up can take the second signal (see "Named follow-ups" above).
   A signal names the capstone it can pay and what that capstone does, and shows Resonance progress
   beside the bonus it unlocks. While the Tactical is Flashfire and nothing in the build burns,
   Thermal is always one of the two signals, even at low stock. One of the two signals is a
   Division while any Division is left; after that Logistics and an Overclock Module may be the
   pair. With no source left the reward commits without a signal. With a Liaison, its Division is
   one of the two signals at every step until that Division's Resonance is active, as long as it
   can still fill a Cache; the Flashfire rule above keeps its place and the Liaison takes the
   other, except that at a Guardian a signal that can pay a capstone is never pushed out. An Overclock signal names the
   Module it leads with and its real gain ("Seismic Slam · Shockwave damage 90 → 121.5"); that card
   is the first card of the Module Cache on its first roll (`overclockPreview`).
6. **Hazard signal** (optional): under the two signals, a Division signal may be taken with a
   hazard. Each hazard signal has a cost and a reward drawn separately, for 36 possible pairs.
   Both are stated before the choice beside the suit's health and armor:

   | Kind | Cost in the next room | Reward in that room's Cache |
   | --- | --- | --- |
   | `hits` | Enemies hit 35% harder (`incomingDamage`) | Every card with a rarity arrives one tier higher, up to Experimental. Cross-links, Singulars and other cards without a rarity are unchanged, and the panel says so |
   | `jam` | Your abilities recharge 40% slower (`rechargeRate`: every ability cooldown, the dash included; Overdrive charge from combat is not changed) | Pick two cards: the pick deals a fresh Cache of the same source through the bonus-Cache rules. Never more than one extra Cache, so a card that would also earn an Install or Refit bonus shows no bonus chip there; salvaging ends the Cache with no second pick |
   | `brood` | Enemies have 30% more health (`enemyHealth`) | The Cache's first card is a missing piece of the build, named on the signal when it is known: an eligible capstone of that Division, else an augment for an equipped ability that has none, else a Core for an empty slot |
   | `lockout` | Your Tactical (Q) cannot be used for the first 30 seconds of the fight (`lockMs`); with no Tactical, your Power (F). The slot reads "Locked" and its key does nothing: no cooldown or charge is spent. The room tag counts the lock down and then reads "unlocked". A locked slot is not ready: `usableAbilities` reports it so, and neither the death record nor the bots treat it as an unused answer | A free Overclock Module level: the pick deals a Module Cache as the one bonus Cache (no Install or refit bonus on top, none after a salvage). The signal states the fallback with it: "A free Module level after your pick, or one rarity higher if nothing can level" |
   | `swift` | Enemies move 25% faster (`enemySpeed`: movement only) | The Cache restores 30 health when it is first dealt; what would overflow full health restores armor ("The Cache restores 30 health, then armor"; the Cache banner reports "restored N health and armor") |
   | `misfire` | Your weapon deals 45% less damage (`weaponDamage`: damage source `weapon` only; abilities, boons and statuses are unchanged). A hit banked by an enemy's protected arrival swing is scaled when it lands and released unscaled, so the reduction applies once | The Cache pays 90 credits when it is first dealt |

   The numbers live in `DRAFT_TUNING.hazard` and every percentage in the text is computed from
   them. The run seed and next sector shuffle costs and rewards separately. Each core
   Division owns a different slot in each shuffle, and a restricted slot has a reserved
   spare. The wager depends on the Division and its eligibility after the pick, never
   on which other signal is offered or which one appears first. Two hazard signals
   always differ in both cost and reward. The only restricted cost is `lockout`, which
   requires a Tactical or Power after the pick. The `brood` reward requires a missing piece for
   that Division after the pick, and the `lockout` reward requires a boon that can level. If a
   `brood` Cache has no missing piece left when it is dealt, or a `lockout` Cache holds a card whose pick would leave no boon to level
   (`lockoutModuleAvailable`), it pays the `hits` reward instead, so a wager always pays. The
   `swift` and `misfire` payouts are made once and recorded on the run (`hazardPayout`), so a
   reload or a reroll cannot pay again. The piece takes
   the place of a capstone the Cache already drew, or else of its last card that does not change
   a button, so a late Cache keeps the card it holds. In the story
   structure the first hazard room is sector 5 (`HAZARD_MIN_DEPTH`). A hazard is never offered for
   the Starting Cache, a Guardian room (including the two that pay an ordinary Cache), Logistics,
   a Module, or a Division at low stock after the pick. The room shows its cost in the panel
   ("Hazard · abilities recharge 40% slower") alongside the expected reward. The "Hazard Cache" banner reports the cost and actual reward
   ("pick two: your pick deals a fresh Cache", "holds Thermal Shock"). Rerolls and source fallbacks
   keep the reward; a bonus Cache is never a hazard Cache; salvaging a hazard Cache is allowed.
7. A `rare-upgrade` reward (sectors 6 and 16 of the story structure) is a Guardian Cache with at
   least one Prototype or better. It shows a capstone when that Division has one eligible. Whenever
   any Division has an eligible capstone, at least one of the two Guardian signals is for a Division
   that has one.
8. The last supply stop (sector 19, the room before the finale) sells one **final fitting** beside
   its usual stock: one named change to an ability, for the price of an augment upgrade there
   (280 CR), at most once. It is a transformative augment for an equipped ability when one is
   legal. A build that has none left is offered what a late Cache would hold for it: an augment
   for an equipped ability that has none, then a second augment for one that has, then one of the
   three Logistics moves. The card names the boon, the key it changes and what changes, is the
   same after a reload, and reads "Installed" once bought. A first transformative augment bought
   here gets the same drill as any other first augment. The drill is chosen from what the build
   holds, kit and weapon Core (`rigDrillPlan`): Ember Relay on an Afterburn-only kit says SHIFT,
   Shard Harvest on Cryogenic rounds says LMB, and a drill that can only be done with the
   Overdrive lends a full meter and takes it back afterwards, as Meltdown Core's always did.
   When the drill ends, only the ability it practised is reset, so a Whiteout the player cast
   for themselves during a weapon drill keeps running. The stop used to pay only supplies, so
   the finale was fought with the kit of three rooms earlier.

The first card is for a truly empty slot when the Division can fill one. Empty ability slots are
weighted above the weapon infusion, and replacing the neutral dash competes in the normal fill.
The draft then rolls for an eligible capstone (Singular 30%, Cross-link 42% per Cache). Normally
there are at most two Cores, including at most one swap. A third Core can appear in a thin pool
only while a slot is empty. Rerolls prefer cards not yet seen. The same seed, build and context
give the same cards.

Some cards are reserved for a reason the player can read:

- While the Tactical is Flashfire and nothing in the build burns, a Thermal Cache holds one card
  that supplies burn, and Flashfire's own card says what it does today ("Shoves enemies that are
  not burning for 18. Ignite one first to detonate it for 95.").
- From sector 11, an ordinary Division Cache has a 60% chance (`lateAugmentChance`) to hold
  the last card for an augment of an equipped ability that has none. From sector 14
  (`lateMoveMinDepth`) that hold is certain: first an augment for an ability with none, then a
  second augment for an equipped ability, then a Logistics move (Crash Landing, Blitz Reset
  or Gravity Anchor). An earlier card only counts toward the hold if it comes from the best
  group that still has a card.
- From sector 14, a Division, Guardian, bonus or Logistics Cache with no move looks for one.
  That can also be a new Core, a weapon augment or a capstone. It takes the last available
  passive slot without cutting promised signal stock, a burn supplier, a wager reward or the
  Guardian's premium card. A card from another Division is labelled "Also on offer".
- A Module still levels cards the player owns. From sector 14 it keeps the named level and
  prefers to include at least one level for a Core, augment or Logistics move when one can
  still gain. Capstones cannot be levelled.

## Between runs: Division Liaisons

The one thing a player earns across runs and then uses is steering, not power.

- **Unlock.** A Division's Liaison is recruited when the field record holds 8 different cards of
  that Division (`LIAISON_THRESHOLD`, `liaisonProgress` in `src/ui/fieldRecord.ts`). An ability
  counts for its Division, a boon for its Division, a Cross-link for both of its Divisions;
  Logistics counts for none. Progress is derived from the record every time, so nothing new is
  stored, older records unlock at once, and a lost run still moves the count.
- **Choice.** After the first finished expedition the Mission Profile screen shows a "Division
  Liaison" group under the difficulty cards (`[data-liaison="none|breacher|cryo|pyro|arc"]`).
  A locked Liaison shows "n / 8 Cryogenics cards taken" and a bar in the Division's colour. The
  group's one line of explanation: "Optional. A liaison steers your Caches toward one Division. It
  adds no stats; your first Resonance just comes sooner." The last choice is a UI preference
  (`containment.liaison.v1`), used only while that Liaison is unlocked. "New expedition" on the
  results screen starts with the same choice. A new player never sees the group.
- **Effect.** The run stores the choice (`RunState.liaison`, drafted version-3 runs only). The
  Starting Cache always deals that Division's Tactical, and its signal stays on offer until its
  Resonance is active. It steps aside when the Division cannot fill a Cache, and a Guardian's
  capstone signal comes first; the screen covers both with "is offered whenever it can be".
  Nothing else changes: no stats, no rarity, no extra cards. It is not free of effect on power: a
  steered run switches its first Resonance on earlier (see Tuning). A save may carry a Liaison
  only on a drafted kit. Without a Liaison every draft is exactly what it was before the feature
  existed.
- **Shown.** The Starting Cache card carries "Liaison: always offered" and the steered signal
  "Liaison: on offer until Resonance". The debrief announces a new Liaison ("New liaison:
  Cryogenics Lab. Your Starting Cache can now always offer Cryo Nova.") or the nearest one's
  progress, and its main button becomes "Try the Cryogenics liaison", which opens the Mission
  Profile with that Liaison already chosen. The next-expedition goal and that button always name
  the same Liaison (`debriefLiaison`): one for a Division the goal is short of ("Your Thermal
  liaison puts Flashfire in your Starting Cache and keeps Thermal signals on offer until its
  Resonance."; the player still picks it, and the steering stops at Resonance); failing that, one for the
  recipe's other Division, with the text saying which half it covers ("Take Thermal signals early: that
  is the half this run was missing. Your Cryogenics liaison covers the Cryogenics half.", or for a capstone that was ready but
  never drawn "Your Cryogenics liaison puts Cryo Nova in your Starting Cache: pick it to rebuild
  the Cryogenics half." A Singular has one Division, so its line says "this recipe", not a half); a Liaison recruited by this run steers the goal to a capstone it serves when one is
  within reach, and is preferred among equals. With no usable Liaison the goal says "Take Thermal
  signals early." and the button names none; a legacy rig preset restarts without a Liaison, so
  its goal gives no Liaison advice either. A recommended Liaison that was not recruited this
  run is offered as "Start with the Thermal liaison", after a victory as "Play again with the
  Thermal liaison"; when the run already used it the button keeps its plain label and the Mission
  Profile opens unchanged. The title totals count Liaisons.

## Base combat rule: wall slam

Any launched enemy that reaches a wall takes `min(30, 8% of impact speed)` damage and a 0.3-second
stagger (`WALL_SLAM` in `builds.ts`). No boon is needed, so every launch (Seismic Slam, Ram, a
shotgun shove) rewards aiming at a wall. Ordnance boons build on it: the Wall Slam infusion raises
the cap and the stagger, Ground Fault and Demolition Protocol fire from it. All four Ordnance
abilities launch: Bulwark hits the enemies its barricade rises under for 65 (scaled) and throws
them 420 along the cast direction before it blocks, so it counts as a launch source for
Amplifiers and capstones like the other three (`STATUS_SOURCES`).

## Feedback in combat and after it

- The first time each owned capstone fires in a run the HUD shows one callout (`#capstone-callout`)
  with its name and cause in its Division colours, with the `capstone-reveal` cue. Later triggers
  pulse the capstone's chip instead. The simulation emits `protocol-trigger` presentation events;
  nothing in the simulation depends on them. Restored counters stop a reload replaying a callout.
- `#capstone-strip` in the room panel always shows one chip per owned capstone and the Resonances
  that are online.
- `#work-strip` under it shows the ordinary cards at work in the room being fought
  (`src/ui/hud/WorkStrip.ts`). Each owned card that is not a capstone and has dealt damage or
  restored the suit this room gets a chip of its initials in its Division's colour, in the order
  the cards first paid, at most five. Beside the chips one short readout names a card and what
  it has paid since its name appeared ("Crossfire 36", "Phase Drain +5 armor"): while a card
  keeps the line its number counts up, and it starts again when another card takes the line or
  the line fades. A chip glows while its card is paying, through the same `--pulse` value the
  capstone chips use (a smooth rise and decay from the HUD tick: a burn holds a steady glow and
  never strobes). The readout belongs to the text it shows: it stays one second from the moment
  that text was published and then fades over half a second, and credit to another card never
  brings an old label back. A name on screen is read before another card may replace it (one
  second). After that the card owed most takes the line, except that a card which has kept
  paying under a bigger one for three seconds gets a turn first, longest wait first: a card
  paying 1 beside one paying 100 used to go unnamed for over a minute and is now named about
  every four seconds. Amounts a card earned while waiting are added up for its turn and dropped
  once the card has been quiet for 1.5 s. Only whole points are shown and the fraction is
  carried over, so a trickle publishes nothing until it adds up to one and never reads as more
  than it paid. The five-chip cap removes the chip credited longest ago, then the one that
  earned least this room; it never removes the card the readout names, a card still owed its
  first readout goes last, and a card the readout names always has its chip.
  **The first payoff of a card picked this run is marked twice.** Where it lands: the first
  time such a card damages an enemy, four corner brackets around the card's silhouette (see
  below) and "New: Crossfire" in the card's Division colour mark the point of impact for about a
  second and a half; a card that pays by restoring the suit is marked at the marine. The simulation announces each card's first credit
  of a room on its own (`card-paid`, sent when `RunStats` opens the card's room tally, with the
  hit enemy's position or the marine's), ahead of the damage-number budget that merges and drops
  hit reports, so the mark keeps the card and the point of its first payment however busy the
  fight. Four cards with nothing to tally send the same notice when they do their job: Reserve
  Thruster when a dash spends the charge it adds and Blitz Reset when a Tactical refunds a dash
  charge (both at the marine), Gravity Anchor where its pull actually moved at least one enemy (an
  enemy it cannot move, such as one still arriving, gets the shock but no notice), and Shock
  Absorber at the marine when its armor break chilled and pushed at least one. The cards a run
  holds when it is started or resumed are recorded by the game at that moment
  (`DepthGame.sessionCards`), so a card picked before the HUD's first tick is still new. The HUD
  draws each card's mark once per run
  (`CapstoneFeedback.card`) from six marks of its own, so capstone triggers cannot take one, and a
  card counts as marked only from the first frame its name is on screen: until then a request
  waits for a free mark (none is dropped when more than six arrive together), waits through a
  pause, and a later payment of the same card moves it. A first payoff that lands off screen, or
  in a room that ends before it is drawn, is named at the marine instead (in the next room for
  the latter); marks test the real edge of the view, so an impact 24 pixels from the edge is
  marked where it landed. The full hold starts on the first frame on screen; from then on the mark
  runs its course whether or not the camera still shows its point, so names panned out of view
  cannot keep all six marks busy; a mark whose point leaves the view during its hold moves to the
  marine once and then rides with the live marine for the rest of its hold, so the camera cannot
  leave the name behind, and a mark cut off during its hold by the end of the room is named on the
  marine in the next one with the time it had left. The big shape inside the brackets plays its
  own short motion (0.4 s) from the first frame on screen, while the name shows at full opacity
  at once. A name already drawn
  stays drawn until its point is 12 pixels past the edge, so a sub-pixel camera drift cannot
  flicker it. Every name on screen, capstone
  or card, takes a row of its own in screen space, oldest first (a first payoff counts from when
  it arrived, not from when a mark was free), rechecked as the camera moves: a name keeps its row
  while it still fits, with a pixel of slack so a sub-pixel drift does not move it, otherwise it
  takes the first free row below its place, or above it near the bottom of the view, searching
  the whole height of the view, then the places right above and below each name in the way, so
  names that land together do not cover one another or leave the screen (in the last review's
  960 by 540 case, eleven names in one column, every first name now finds a clear place and the
  repeat that pushed one onto another is dropped instead). A payoff in the same moment the marine
  dies is not marked in the fight, since the HUD stops with play: a new card whose first payoff
  was still waiting, never drawn, or cut off in its hold when the run ended is named in the
  debrief under "What did the work" ("First worked as the run ended: Crossfire"), including a
  card with no tally such as Shock Absorber. The mark and the line are acknowledged separately: a card owes
  its mark until the mark has been on screen, whether or not the line has named it yet.
  **Every card has a silhouette.** Shape identifies an ordinary card within its Division colour.
  Power Grid uses a bolt, orb, pylon, tether, twin towers, cross, pull and burst. Ordnance uses a shove,
  chain, crack, slug, ricochet, pull, plow, fissure, ripples and shield. Cryogenics uses frost,
  shards, a lance, wake, paired crystals, road, pull and wall. Thermal uses a flame, kindling,
  burst, skull, shards, relay arrow, reactor, fan and three drops. Logistics uses a rising plus,
  siphon, counter arrow, burst, reticle, dash, landing arrow, refresh arrow and pull. Legacy
  poison cards retain their cluster of dots. The shape moves once inside the first-payoff brackets. Every first-payoff name also
  carries its card's shape, small and still, before the text. When two new cards pay off on the
  same enemy (within 36 px), the later mark draws no brackets or big shape of its own, so the
  stack reads as one set of brackets with the older card's shape and one name row per card, each
  with its own small shape ("New: Crossfire" with its cross, "New: Slipstream Mine" with its star). The stack holds until
  the points are 44 px apart, so a small drift cannot flicker it. Only a mark that draws its own
  brackets and is still at least half opaque owns a stack: when the older mark fades, the newer
  one takes the brackets, and in a chain of impacts a stacked mark never owns the next one, so
  brackets appear at least every other mark.
  **A card the player already knows is named again where it works.** Once a card has been marked,
  or if the run held it when it was started or resumed, a later payment shows its silhouette at
  the point (the hit enemy, the pull's centre, or the marine for a restore) and the card's name
  close under it in its Division colour, without brackets, for one second; the shape moves once
  and settles. The game sends a repeat notice for a card at most once every four seconds of play
  (its first payment of a room always goes); the HUD shows at most three such names at once,
  starts a new one at most every half second, skips a card whose name is already on screen, and
  drops a repeat it cannot show at once rather than queueing it. Repeats that arrive together
  take turns: the card named longest ago goes first, so in a probe with eight cards paying every
  frame the three repeats in twelve seconds named Lightning Rod, Fault Line and Scorched Fan
  rather than Lightning Rod three times. Repeats are optional: first-payoff and capstone names
  are placed first, a repeat that cannot be placed clear of them, or whose shape or name would
  sit on another name or mark, is not shown. Clearance uses each shape's painted size, measured
  per family in Chromium (`GLYPH_EXTENT`; a wide crack reserves more room than a narrow bolt):
  the shape must stay 3 px outside the bracket square of a first-payoff mark that owns its
  brackets (31 px from its point, growing to half again as the mark appears), 3 px clear of
  another repeat's shape, and 40 px plus its extra size clear of a capstone's point. A stacked
  mark draws only its name, so only its name row is reserved. Repeats paint beneath every other
  name, a repeat that leaves the view ends there, and the cooldown starts afresh with a new or
  resumed run. Taking turns only counts a repeat that is seen: the card named longest ago whose
  shape would sit clear of what is on screen goes first, and a repeat dropped before it paints at
  a visible opacity gives back both its card's turn and the shared half-second.
  Repeats follow the combat text preference: off, or Reduced, hides them. Over the five
  assisted bot campaigns below, the last independent review replayed the camera through the real
  mark and repeat pools and saw 620 repeat names over 4,398 seconds of play (about 8.5 a minute;
  41 of them on screen for less than a quarter second), from 1,449 notices of which 1,003 were for
  familiar cards. That replay predates the turn and exclusion rules above. An earlier headless
  count without the camera gave 775, led by the cards that work most often (Lightning Rod 242,
  Crossfire 66, Scorched Fan 59, Shard Harvest 57, Slipstream Mine and Fault Line 54 each). These
  are harness counts, not a player's attention. On the
  strip: the readout takes a row of its own, reads "New:
  Crash Landing 32" in the card's Division colour, cuts in ahead of any card the player already
  knows, keeps counting on the same line and holds three seconds: it is the answer to the
  choice just made, shown at the moment the card first does something. A first payoff is never
  dropped: when two new cards pay together the second waits out the first one's three seconds
  and then gets its own, and a new card whose first payment is under one point waits until it
  has paid one. What a new card earned that no line has read yet, fractions included, carries
  into the next room, and the strip reads the room's last credit before its tallies reset, so a
  payment in the final moments is read at the start of the next fight and two payments of 0.51
  in two rooms read "New: Bank Shot 1". A card is new until it has had that readout, however
  many rooms that takes. The
  cards a run holds when it starts or is resumed are known and a card picked afterwards is new,
  and a new or resumed run drops everything the strip held for the last one (cards, chips and
  unread amounts), so an earlier run's payment can never be read out as a new one's,
  including one picked at the Cache a resumed run opens on (the known set is read when the
  run's combat state is created, not at the first fight). The strip and the mark read what the
  simulation already reports, the strip at most ten times a second, and decide nothing in play;
  the strip appears with the first credit of a room (or a first line carried from the room
  before) and clears when the room ends. Chip labels count this room only, in whole points
  ("less than 1 damage this room" below one).
- A hit that exists only because an augment is fitted is credited to the augment, inside the
  ability's total: Crash Landing's landing burst, Shock Bulwark's shockwave, Afterquake's second
  quake, Fault Line's fissure, Ice Road's lane, Meltdown Core's detonation, Scorched Fan's
  burning pool and Ember Relay's spark, like Shard Harvest's shards before them (`CARD_SOURCE`
  in `RunStats.ts`). Before this, a Crash Landing
  whose burst was the only damage of a dash showed "Thruster Evade 32" in every readout and left
  the strip dark. An augment that changes how its ability's own hit behaves (Live Wire's tether,
  Twin Glacier's second wall) stays with the ability.
- Ordinary cards get their full credit at the pauses. The simulation tallies the
  damage of every card for the room and for the run (`RunStats.damageByCard`,
  `roomDamageByCard`; keys `weapon`, `ability:<id>`, `boon:<id>`, `status:burn`, `status:cinder`
  and three fallback keys for damage with no owner, such as an unowned wall impact; the per-source
  totals are unchanged). A card whose damage travels as another source is still credited to the
  card: Shard Harvest's shards hit as the ability that froze the enemy and are counted in the
  ability total, under `boon:shard-harvest` (`cardSource`). Shattershot's dash-through is credited
  to Shattershot. The Cache's room-clear strip names the room's top contributors
  with whole-percent shares ("Top damage: Weapons 42% · Seismic Slam 38% · Crossfire 9% · Phase
  Drain restored 18 armor"; nothing under 5%, nothing after a room with no damage). "Weapons" is
  one entry against many cards and led four strips in five, so the third place is kept for the
  best card the player picked (a `boon:` key with at least 1% of the room's damage) when none is
  already shown, and the strip says so: the two real leaders, then "Your card: Wall Slam 1%". A
  card that is in the real top three carries no mark. A card that pays in armor or health instead of damage is named after the damage:
  the simulation tallies what Phase Drain, Counterstrike and Breach Harvest actually restored
  (`RunStats.suitByCard`, `roomSuitByCard`; `getSuitCredit`). The debrief's "Damage dealt &
  expedition build" line names the run's top three without being opened, and opens to "What did
  the work": the top eight with a bar in each card's Division colour, the amount and the share,
  then "Restored by your cards" (also for a run that restored and dealt no damage). The pause Loadout shows a share beside each owned card and
  ability that has dealt damage, and "+N" beside a card that restored the suit.
  Read through `getDamageCredit(game, 'room' | 'run')` and `getSuitCredit` in `gameAdapter`.
- The Loadout maps all 30 live recipes, nearest first. Each one is ranked by what the build still
  needs, counted in picks: the distinct cards still to take (`capstoneShortfall`). A Core is also
  a boon of its Division, so one Core and one boon short is one pick; a missing status source is
  a pick; and deficits that a single card the player could be offered now fills together count
  once (one Thermal Shock gives both Divisions their third boon, so Flashover is one pick away,
  not two). The count is a promise about real Caches, so it is proven against every legal single
  acquisition (`availablePicks`): "1 pick away" needs a pick that completes the recipe, "2 picks
  away" needs a pick that leaves it one proven pick away, and every longer distance is an
  estimate and says so ("about 4 picks away"). When no legal pick brings a recipe nearer, the
  line reads "blocked" and its detail says why, usually "Blocked: cards you hold depend on every Core fitted"
  (the draft refuses a Core swap that would break a held card, so a build can close a Division to
  itself); blocked recipes sort after every reachable one. Checked against a breadth-first search
  of the real rules over 176 states of 30 recorded runs, all 1,325 labels the proof covers (234
  ready, 300 one pick away, 791 two picks away) were right and none of 24 blocked recipes could
  be reached in two picks; before the proof the same search found one run advertising
  "Demolition Protocol · 1 pick away" for three Caches in a row with no Core it could swap.
  Longer distances used to be stated as exact too: an outside search of those 468 labels found
  53 with no route that short and one with a shorter route, which is why they now read "about".
  A sector still to reach counts for less than a pick. In a narrow window a row shortens the
  recipe's name before its distance.
  Two owned capstones and the nearest unowned recipes take five cards: name, the pair of
  Divisions, the action in one sentence ("Dash through an enemy that just missed you to launch
  it"), then only what is missing, one line each ("1 Ordnance Core", "A Logistics card", "Reach
  sector 5"), or "An Ordnance or Logistics Cache can draw it" when nothing is, because a supply
  or medical stop deals no cards. A card with more than three missing lines ends in "and 2 more",
  a disclosure that opens the rest over the panel. A ready Singular names both of its routes ("A
  Cryogenics Cache can draw it. A Cryogenics Guardian Cache always shows it, ahead of any
  Cross-link."): the Guardian Cache of its own Division always holds it, in whatever position the
  deal gives it, and another Division's never does. An owned card
  shows what it did this run from the trigger counters, worded for what the counter counts ("27
  fire pillars called", "12 icy dash contacts": an Icebreaker contact may freeze or shatter); the
  debrief shows the same line for each owned capstone.
  Every other recipe is one line in a four-column list ("Thermal Shock · 3 picks away", "Zero
  Kelvin · from sector 9", an owned one with its count): a native disclosure the keyboard can
  open, to the pair, the action, everything still missing and the Cache that can draw it. The
  detail floats upward over the cards, so opening it never makes the pause panel scroll. A dash
  maneuver is a recipe like any other, with its own card or line; nothing is nested under
  another card. The map with a kit, five owned boons and Resonance online fits the pause panel
  at 1080p with room to spare; the previous ten-card map with full checklists overflowed it by
  76 px with the same build.
- Capstone triggers are marked where they happen (`#capstone-bursts`), rate-limited as below so a
  chain reads as one beat: a short tag ("Fire
  pillar", "Freeze wave", "Charge planted") and a Division-coloured silhouette (twenty-four
  shapes, a few shared by cards whose colours and world effects differ; a capstone with two outcomes names the one that happened, from a note the simulation
  sends with the trigger: Icebreaker reads "Frozen" or "Shattered", and Icebreaker or Body Check
  on an enemy too heavy to freeze or launch reads "Staggered"; the four Logistics Cross-links use a hexagon split by a diagonal gap, a crescent, two
  dots joined by an arc and an arrowhead pressed against a bar. Frost Pocket shows "Cold landing" with two blue ice teeth on a white footplate. Flash Vent shows "Vented" with three orange strokes from a white cartridge mouth. Return Stroke shows "Return bolt" as a violet bolt with a white tail notch; Ice Stitch ("Iced behind shot") and Return Round ("Returned through" or "Rebounded into") reuse that bolt in their partner colour, Cryogenics blue or Logistics white, with a Gunnery grey notch, and Deck Vise shows "Vise closed" as amber jaws around a white pin; the six Resonant Cross-links use a flame ring, nested hexagons, three chevrons, three
  small flames, a slanted streak and crossed bolts, each on a dark plate), so the
  shape alone says which capstone fired: Thermal Shock a pale steam cloud with a warm core,
  Superconductor a slanted bolt, Brittle Impact shards flying apart, Plasma Arc an orb with a bright
  core, Meteor Slam an eruption fan, Ground Fault two flat ripples on the floor, Demolition Protocol
  a dashed ring closing in, Zero Kelvin a wave spreading out, Firestorm a tapered flame and Storm
  Network a diamond with a node at each corner. The orb and the diamond sit on a dark backing so
  they survive bright chain lightning. Six pooled marks, at most one per capstone every 0.3 s,
  driven only by eased progress and fade values, presentation only. A capstone that fires faster
  than that shows one mark for the burst, not one per trigger. A capstone's first mark of a run
  appears at full size and holds for 0.35 s (`FIRST_HOLD`) before the usual fade, so the shape,
  the tag and the enemy are seen together once. That first mark also carries the card's name
  when it differs from the tag ("Live Fuse · fire spread", "Cold Circuit · cold snap"), which
  ties the card the player picked to the enemy it hit; later marks show the tag alone. The tag
  stays on screen: near the bottom edge it rides up over the shape and near a side it slides
  inward. Under reduced motion the silhouette is drawn at
  its final size and does not grow.
- The room-clear line names the capstone that fired most in that room and how often
  ("Firestorm ×6"), so the build's work is counted where the player is already looking.
- **Field record** (`src/ui/fieldRecord.ts`, localStorage key `containment.fieldRecord.v1`): what
  the player has discovered (boons, abilities, capstones), ended expeditions, the deepest sector
  and the most times each capstone fired in one run. It is UI state: it grants no power and the
  simulation never reads it. Discoveries save when a card is claimed; totals when a run ends, once.
  The results screen leads with one plan for the next run: a capstone the player has never held
  comes first, then the one the build came nearest to, with what it still needed ("Thermal Shock
  needed 1 Thermal Core and a way to burn enemies"; a Core also counts as a boon of its Division, so
  it is counted once). A capstone that was ready but never drawn names what can draw it: a
  Singular its Division's signal into a Guardian room, a Cross-link either Division's Cache, with
  the note that a Guardian Cache of either Division always shows one ready capstone, its Singular
  before a Cross-link. A run too short to come near any capstone still gets one step ("First step toward Plasma
  Arc: 1 more Thermal boon"). New records and discoveries follow. After a loss the goal sits above
  the restart buttons, inside the decision, and the two restarts say what they do: "New
  expedition" starts at once on the same difficulty and Liaison; the other opens the Mission
  Profile first and is labelled "Change difficulty" on a first run, "Change difficulty or liaison"
  once the record has a run, and "Try the Cryogenics liaison" (as the main button) when this run
  recruited one. After the first ended run the title shows the totals and a Cache marks cards
  never taken before with "New".
- The Starting Cache explains the two words a first-time player has not met: Core and Opens. Its
  cards show two headline stats instead of four and the key as an instruction ("Press Q in a
  fight"), so the first choice reads in one pass. A conditional ability leads with what the button
  does on its first press: unlit Flashfire shows "shove now 18" before "after ignition 95", and
  Cryo Nova shows its damage beside "freezes for 0.6 s".
- A card for a workshop-upgraded augment quotes the number the game uses: the upgrade's effect on
  its stat row lives in `AUGMENT_UPGRADE_EFFECTS` (`augmentCatalog.ts`) and the card applies it at
  the current and the next level (Ice Road 8 → 10.8 s, not 5 → 6.75 s). `AbilitySystem` still
  holds the same eight numbers as literals; change both together.
- Text follows the build where the build changes the effect. With Ice Road and Twin Glacier both
  fitted, Glacier lays two runways side by side and raises no wall, so on every surface (reward
  card, its inspect text and stat rows, the fitting, the supply stop, the Loadout and the
  debrief) Twin Glacier reads "Glacier lays two parallel ice runways" with "offset from aim
  1.88 m" (the runways' centres are twice that apart), and Ice Road reads "two traversable ice
  runways" (`boonSummary`, `boonDescription`). The offset is `TWIN_RUNWAY_OFFSET`, the constant
  placement uses. The supply stop's comparison for Ice Road draws two walls becoming two
  runways on such a build, and an owned Ice Road's tooltip quotes the build's own duration
  (8 s after the workshop upgrade, not the catalog's 5).
- The supply stop's "Upgrade <augment>" card states what the purchase changes on the build being
  played, with units: "Fissure lasts longer. Duration 3 s → 4.5 s", "Pylon speed 5.63 m/s →
  8.13 m/s", "Target cap 3 → 5". The figures come from the same table and the boon's current
  rarity and level.
- The signal step is headed "Choose the reward you earn after the next fight". A card that pays a
  bonus says "Install bonus: then pick from a fresh Cache" (or "Refit bonus: …"); a refit that
  pays none says "No extra pick: you swapped this out earlier". Resonance progress reads
  "Thermal cards held 2/3 · Resonance at 3: …".
- A card face never quotes a number in prose that a stat row scales. A card that takes something
  away says so on a separate cost line ("Replaces Glacier's wall and shatter").
- A card that replaces a held Core compares the two (`coreSwapModel` in `src/ui/boonBenefits.ts`):
  "In:" before its own action, "Out:" with the outgoing Core's name, key and action, what keeps
  working, each Resonance count that moves, with its effect when it turns on or off ("Power Grid
  Resonance turns off (3 → 2 of 3): Overdrive charges 15% faster"), and "Recipes:" (one line, the rest counted as "+N more") leading
  with a capstone the pick makes ready ("Deck Vise ready") or stops being ready ("Backdraft no
  longer ready"), otherwise the unowned capstone closest to completion whose checklist moves. The
  details panel (I) adds the outgoing Core's stats and every capstone recipe whose checklist moves,
  ready and no-longer-ready ones first, with each count or
  requirement that changes ("Power Grid Resonance 3 → 2 of 3", "Loses: A way to shock enemies"),
  also for recipes still missing another piece. The panel scrolls with the arrow keys, Page Up,
  Page Down, Home and End, and is not a Tab stop, so Tab always reaches every card, Salvage and
  Reroll.

## Contracts between modules


The second links unlock at sector 8 with the named Division's Core, its active Resonance,
one actual Logistics card, and the status source below. A Cross-link counts toward Resonance
but cannot supply the actual Logistics card. Either destination can be taken first.

| Second Logistics Cross-link | Recipe status | Action and limits |
| --- | --- | --- |
| Frost Pocket | A way to chill enemies | Dash at least 24 units and end beside chilled enemies. The two nearest visible, unfrozen centres within 105 units that the dash did not touch take 22 each. Survivors freeze for 1 s, or stagger for 0.35 s if resistant. One burst per 1.5 s, and one hit per enemy per 3 s. |
| Flash Vent | A way to burn enemies | Manually reload with rounds left and at most half a magazine. A visible burning centre in the 240 × 48 unit forward strip takes 36. Up to two visible centres in the next 180 × 72 unit strip take 26 each, and survivors burn at 4 damage per quarter second for 1 s before bonuses. One vent per 3 s, and one hit per enemy per 3 s. |
| Return Stroke | A way to shock enemies | Dash at least 60 units away from a shocked enemy within 95 at departure, without touching it, and end at least 40 units farther from its original centre. On landing, a bolt runs 460 units from the landing point back through that centre and hits the three nearest visible targets for 40 in its 64-wide lane, so kiting a line of enemies pays more than leaving one. If several shocked enemies were in range at departure, the nearest one the dash left behind is used. Survivors are shocked for 0.65 s (0.35 s if resistant). One bolt per 2.5 s, and one hit per enemy per 2.5 s. No extra key. |
| Deck Vise | Power equipped and a way to launch enemies | At the first accepted Power placement, consider the twelve nearest visible targets within 160. Pick the closest pair on opposite sides, at least 90° apart around the placement. Each takes 48 and survivors stagger for 0.7 s (0.35 s if resistant). One trigger per 3 s, and one hit per enemy per 4 s. |

Frost Pocket applies freeze at the actual dash stop, after Jumper Cable and before Crash Landing.
Flash Vent applies ordinary burn to surviving secondary targets, without consuming the seed's burn.
No second link pays a trigger or cooldown without dealing damage. Return Stroke started as
"dash away, then press Tactical within 2 s"; the bot paid that once in 47 held rooms and the
two-input timing was fiddly, so it now fires by itself when the withdrawing dash lands. It shows
a violet "Return bolt" with a white tail notch when paid. Its shock does not start shock chains. Deck Vise shows amber jaws around a white pin for a valid pair
on the F preview and marks the paid placement "Vise closed". Extra deployments, Glacier recall,
and blocked placements do not pay it.

### Game API (`DepthGame`)

- `rewardOffers: readonly DraftOffer[]` — the pending cards (empty outside a draft).
- `rewardSource: RewardSourceId | null` — where this draft came from.
- `signalOptions(key?)` — sources offered for the next draft room, given the card about to be
  taken. Empty when the next room pays no draft. Also valid on supply and medical rewards.
- `chooseOffer(key, signal?, hazard?, form?)`, `claimResources(purchase, signal?, hazard?)` — commit. On a
  Cache, `claimResources(null, signal)` is the salvage: it takes no card. A new Amplifier needs
  `form` (`'a'` or `'b'`, see "Handling variants"); without one the claim is refused and nothing is
  paid. Any other card refuses a form.
- `holdRewardChoice(key, form?)` — hold the card (and an Amplifier's form) while the signal or wager
  step is open, so Continue reopens the same step; `holdRewardChoice(null)` clears it.
  `pendingRewardForm` — the held form, or `null`.
- `moduleHandling(key)` — for a pending Module offer, `{amplifier, kind: 'refit' | 'exchange', current, levelsAmplifier}`, or
  `null` for a plain level. `chooseOffer(key, signal?, hazard?, decision?)` and `holdRewardChoice(key, decision?)` take a
  `ModuleDecision` (`'a' | 'b' | 'original' | 'level'`); a Module with handling refuses a claim without a legal decision.
  `pendingRewardDecision` — the held Module decision, or `null`.
- `hazardOptions(key?)` — the signals that may be taken with a hazard; `hazardKind(source, key?)`
  — the wager attached to one of them (`'hits' | 'jam' | 'brood' | 'lockout' | 'swift' |
  'misfire'`); `hazardPiece(source, key?)` —
  the card a `brood` wager would deliver. Callers still pass a boolean: `chooseOffer(key, signal,
  true)` takes the signal with the wager the game attached to it. `activeHazard` — the wager of the
  room being fought or of its open Cache, or `null`; `hazardActive` — the same as a boolean.
- `hazardLockAbility` — the ability a `lockout` room locks, or `null`; `hazardLockRemainingMs` —
  what is left of the lock; `hazardLock` — the ability while the lock holds. `usableAbilities` —
  the ability snapshot as the player can use it: a locked slot has `ready: false` whatever its
  charge. HUD readiness, the death record and both bots read this, not the raw snapshot.
- `stats.damageByCard`, `roomDamageByCard`, `suitByCard`, `roomSuitByCard` — the credit tallies
  (see "Feedback"); the UI reads them through `getDamageCredit` and `getSuitCredit`.
- `finalFitting` — `{ id, installed }` for the one boon the last supply stop can fit, or
  `undefined` anywhere else; buy it with `purchaseService('final-fitting', id)`.
- `salvageValue` — credits for declining the pending Cache now (35 with cards, 60 empty, 0 when it
  cannot be declined).
- `chooseMutation(id)` stays as an alias for old callers.

### Ability snapshot (`AbilitiesSnapshot`)

`slots[slot]` is `null` while the slot is empty. Each slot carries `division` (null for the neutral
dash). `rig` is the dominant Division for single-identity presentation only (armour accent,
backpack); nothing may use it to look up an ability.

### Reward screen DOM

| Hook | Meaning |
| --- | --- |
| `[data-reward-step="cards" \| "signal"]` on the screen root | Which step is showing. |
| `[data-reward-source="<source>"]` on the screen root | Source of this draft. |
| `button.choice-card[data-mutation="<offer key>"]` | A card. The value is the offer key: a boon id, `ability:<id>` or `overclock:<key>`. Also `data-class`, `data-division`, `data-tier`, `data-slot`. |
| `button[data-signal="<source>"]` | A signal for the next draft room. Choosing one commits the card. |
| `button[data-signal][data-hazard="<hits\|jam\|brood\|lockout\|swift\|misfire>"]` | The same signal taken with a hazard; the value is its cost. `data-reward` names its separately drawn reward. Always after the two plain signals in DOM order, so tools that click the first two get plain signals. |
| `button[data-signal-back]` | Return to the cards (or to the form step when the card is an Amplifier). |
| `[data-reward-step="handling"]`, `button[data-handling="a" \| "b" \| "original" \| "level"]` | The form step after picking a new Amplifier (one button per form, each with its name and card line), or the Module step (keep, switch, keep Original, or level versus exchange). `button[data-handling-back]` returns to the cards. The cards stay in the DOM, inert. |
| `button#salvage[data-salvage]` | Take no card and the salvage credits. Absent on the Starting Cache, a bonus Cache and an empty Cache (which keeps `#claim`). |
| `.division-offer-label` on a card | "Also on offer": the card is not from this Cache's source. |
| `button#purchase-final-fitting[data-purchase="final-fitting"][data-augment="<boon id>"]` | The final fitting at the last supply stop. Disabled once installed or when credits fall short. |

Keys: 1–3 pick a card, 1–2 pick a form or a signal, 3–4 pick a hazard signal, I shows details, Escape goes back (closing details
first), R rerolls and X salvages on the cards step (not during the form step). When there are fewer than two signals the card commits at once.

### Saves

First-payment history covers equipped Cores as `ability:<id>` beside boon and
station card ids, so a Core's lesson survives Continue and is not taught again.
A save written before this treats an equipped Core with credited damage as
already taught. `repeatCore` is optional, must be a draftable tactical Core the
build does not already equip, and is illegal on the rig select. `repeatRecipe`
is optional, must equal `run.recipePin`, must not be held already and cannot sit
beside `repeatCore`. Saves without either field carry no Repeat.

Edition 8 adds two optional fields. `RunState.followUps` records every named
follow-up already shown as `"<link>:<tool|part|link>": <sector>`, taken or not.
It is rejected when empty, on a run before version 3, with an unknown key or
stage, with two entries on one sector, or with a sector that is not an ordinary
Cache room the run has reached. `signal.part` marks a Division signal that
promised a link's missing part: it needs `signal.stationEdition` 8, the link's
partner as the source, no hazard, and a matching `followUps` entry. A save whose
signal predates edition 8 cannot carry either, and a build that already holds
the link cannot carry its `part`. A `part` or `link` record needs the link's tool
claimed in an earlier sector (a `tool` record needs no claim, so a declined tool
offer stays legal), and an active `signal.part` needs the tool held, the part still
missing and a card that can supply it. A save without these fields loads unchanged,
so an older expedition continued here can earn follow-ups from its next signal.

Edition 9 adds `RunState.openingCore`, the repeated Core the Starting Cache was
asked to hold. It is legal only on a version-3 run still at its Starting Cache
without a preset rig.

Editions 3 to 5 could reserve or award station cards that have no native payment
(Rebound among them). A reservation of one still loads; its Cache deals the
station's current stock, or another shared card, in that place, and a held choice
of it is reopened. A save that holds one keeps the card, its claim and its tallies
as earned history, grants one free reroll once, and records that in
`retiredCards` (only held cards that cannot pay are legal there). When the reroll
store is already full the reroll stays owed (`rerollOwed`, legal only beside
`retiredCards`) and is added after the next one is spent. The Cache banner follows
the footer: it offers the reroll only when the button works, and otherwise says
the reroll carries to another Cache or is still owed. No Cache issues such a card
again.

New trigger records have 24 keys. Exact 20-, 16- and 10-key records still load with missing
counters filled with zero, but they cannot own Cross-links that came after their catalog.
Partial or unknown key sets and negative or fractional counts are rejected.

A held pick remembers which version of the Cache offered it, so Continue restores its rank
and replacement terms along with the card. If that spread did not offer the card, the hold
is dropped. Going Back clears the hold. A new pick uses the current spread, even when a
wager in the same Cache was promised under an earlier catalog.

`BuildState.kit` and `ranks`, `RunState.signal`, `luck`, `swapped` and `liaison` are optional and
validated. `liaison` must be a core Division on a version-3 run; any other value rejects the save,
and a save without it loads as a run with no Liaison. The Liaison chosen on the Mission Profile is
a UI preference under its own key and is never read from a save.
`swapped` lists the Division abilities the run has swapped out of the kit (unique, never the
neutral dash, never empty); a save without it loads with every refit still paying its bonus.
`signal.hazard` is optional, must be `true` (the `hits` wager, and the only value older saves
hold), `'jam'`, `'brood'`, `'lockout'`, `'swift'` or `'misfire'`, and is legal only on a core
Division signal; any other value rejects the save. Optional `signal.reward` names the reward
using one of the six kind strings. If omitted, the cost's own reward pays, as in old saves.
A reward without a cost, an explicit reward equal to the cost, or a split wager that
the seed, sector and Division could not produce under any eligible build rejects the save.
New wagers carry `wagerRule: 1` on their signal. The source, cost and reward must match the
draw for the catalog that issued the wager. The saved catalog also keeps the named Brood
piece through Continue and rerolls. For older saves without that record, a 20-key tally
identifies the catalog from before the four second Logistics Cross-links. A marked route signal for the sector just cleared is rejected, since the writer
only carries marked signals into the next sector. Unmarked split wagers are checked against
the earlier draw rule, including either offer position. A save from before
the Guardian exclusion that holds `hazard: true` for a Guardian room with an ordinary Cache
still loads and plays that wager. A bonus Cache earned by a `jam` wager
is saved with `bonusDraftReason: 'jam'` (legal only together with `bonusDraft`, in a room where
that wager is legal; anything else rejects the save), so a reload deals the same second Cache
whatever the kit holds and never a third. A `lockout` wager's Module Cache is saved the same way
with `bonusDraftReason: 'lockout'` (its signal source must be the Module, the build must
still hold a boon that can level, and it must hold the Tactical or Power only if the cost was
`lockout`). A mixed Module Cache records its non-lockout cost in `bonusDraftCost`; absence retains
the legacy lock requirement. A recorded cost must be one that some core Division
could have paired with the Module reward for that seed and sector. The receipt carries
`wagerRule: 1` for the new draw rule, and unmarked receipts use the earlier rule. A `swift` or `misfire` Cache that has paid carries
`hazardPayout` (the suit points restored, at most 30, or exactly the 90 credits); a save that
owes a payout and lacks the field, or holds one it does not owe, is rejected, so a reload cannot
pay twice. A pending augment drill is carried through a bonus
Cache's second pick and runs once after it. The receipt must also still be in hand: a Swift receipt
larger than the suit's health and armor together is rejected, as is one the health-first rule
cannot explain (a suit below full health holding less health than the receipt), and a receipt
below the 30 on offer is only valid when health and armor are both at the build's caps (Swift
pays less only when the suit cannot hold more; a receipt of 0 on a full suit loads). A Misfire
receipt with fewer credits than it paid is rejected unless the rerolls of that Cache paid the
difference: a Misfire Cache records what its rerolls actually cost (`run.rerollSpend`, written as
0 for a reroll paid with a free token), and the wallet plus that spend must cover the receipt.
The recorded spend must be a sum the recorded rolls can have cost: free tokens go first, so it
is the price of the last rolls after a free prefix (after one roll at sector five it is 0 or
115, and a save claiming 90 or 114 is rejected). Tokens are bought only at service stops, never
between the rolls of a Cache, and storage holds three, so the free rolls the spend implies plus
the tokens still held cannot exceed three, nor the tokens the run could have obtained by then
(one per service stop already passed, plus the token-contract payouts possible by that sector,
the first after sector seven, counted only up to the contract settlements reached and one fewer
when the save records that the latest settlement failed). The contract record is checked on its
own as well, whatever the spend: lifetime awards cannot exceed the settlements completed by that
depth, a latest settlement recorded as failed lowers that maximum by one, and one recorded as a
success needs at least one award (saves without these fields load as before). A paid roll means no token was left (one free roll with three
tokens still held is rejected, and so is one free roll with two held at sector five, when only
sector four can have sold a token). A Cache rerolled before the field existed keeps the
older, more lenient reading, so old saves load.
The credit tallies are optional and cross-checked: the cards counted in a source cannot add up to
more than that source's total (a map may be short of it, as in a run saved before the maps
existed), a room's entries cannot exceed the run's (what a room names beyond the run's own entry
must fit, summed once per source, in the run's shared fallback entry), restore tallies accept
only the three cards that restore (Phase Drain, Counterstrike, Breach Harvest), and each map
holds at most 64 entries. A positive entry for a card needs that card in the build, except an
ability or one of the four weapon Cores, which a legal swap can replace while their credit
stays: a swap fills the slot it empties, so that credit needs the slot (the ability's slot, or
any weapon Core) still occupied. Shard Harvest credit booked under Cryo Nova by an older build
still loads. The three cards that only restore (Phase Drain, Counterstrike, Breach Harvest)
cannot hold damage credit, nor can Blitz Reset or Reserve Thruster, which change the dash and
deal no damage, nor the seven retained cards that only heal, armor, reload or speed an ability
(Field Medic, Frost Armor, Leech Rounds, Emergency Plating, Slide Loader, Tactical Salvage, Drive
Dynamo), nor six more that heal, restore armor, recover grenades, chill or change weapon timing
(Combat Medic, Siphon Shells, Salvage Engine, Cold Snap, Permafrost, Rapid Cycle), nor Gravity
Anchor (a pull and a shock) or Shock Absorber (a chill, freeze and push): what their
abilities and weapons deal stays under the source's own entry, which still loads. A positive trigger count needs the capstone in the build (cards are
never removed). A capstone needs the rooms its first legal Cache needs: five cleared rooms for a
Cross-link or a first Logistics maneuver, eight for a Resonant Cross-link or a second Logistics link, nine for a Singular, and one
more before it can hold damage credit or a trigger count (the room after that Cache is the
first it can fight in). A dash maneuver needs a Logistics card beside it, and a two-Division
Cross-link keeps the Cores its recipe asked for, because the draft refuses a swap that would
break a held card. A Thermal Shock taken before Division Protocol keeps its older route on a
build that shows how it got there: the old recipe ahead of it (Incendiary with Cold Snap, or with
Cryogenic on a build without a kit), or, once a Cache has swapped a recipe Core away, a full
four-ability kit without the neutral Evade, a weapon Core taken after Thermal Shock (every
weapon swap appends the Core it brings) and what the swap cannot have removed: Cold Snap ahead
of Thermal Shock (an ability install neither removes nor moves it), or, without Cold Snap, one
distinct weapon Core taken after Thermal Shock for each recipe Core (Incendiary, Cryogenic) no
longer held ahead of it, since each swap appends one replacement (Lightning Rod, Thermal Shock,
Wall Slam at two clears is rejected; the Cryogenic recipe started with two Cores and a swap trades
one for one). The order must also be one the swaps can produce: each Cache swap removes the
first held Core in replacement priority and appends the new one, so from either original
ordering of Cryogenic and Incendiary exactly eight of the 36 two-replacement orders are
reachable, and only those load (Thermal Shock, Wall Slam, Lightning Rod is rejected, since a swap
would have removed Wall Slam first; Lightning Rod then Wall Slam loads). That swap is legal from the
first reward, so a resumed
historical Breacher that trades Cryogenic for Wall Slam at sector three now saves the choice
(before, the save failed and Continue brought the old build back), while a full kit holding only
Cold Snap and Thermal Shock, a mixed kit with Evade, or a full kit holding only Thermal Shock
and Wall Slam is rejected. A build that holds any
Cross-link holds at least one Core.
These checks reject corrupt data and histories no run could have had. They do not prove a save's
history: a save edited into another legal state loads, as it does in any game that keeps its
saves on the player's machine.
A hazard signal must also point at a room whose reward is a Cache, from
sector 3 on, and never rides a bonus Cache; a save that breaks this loads with the signal dropped.
There is no mid-fight save: a hazard room resumes from the same route or reward checkpoint as any
other room, with the flag kept.
The field record is not part of a save: it lives under its own localStorage key and a malformed
record resets to empty. Every write starts from the stored record, so two tabs cannot erase each
other's expeditions; the expedition in progress stays with the tab playing it. A record deleted in
one tab is dropped in the others, and a Liaison choice changed in one tab is re-read in the others.
An unlock is announced by the expedition that found the card completing the count, so two tabs
never both announce it. Two tabs claiming a card in the same instant can still lose one discovery;
this is accepted, since one player uses one tab at a time. A build
with the old `rig` field loads as that rig's full kit. A bare historical Starting Cache
build restores the neutral dash and empty ability slots.

During an Install bonus, optional `RunState.installPrototypeSeen` records whether the first
Cache or any of its rerolls showed a Prototype or better. If absent, no prior sighting is
recorded. The room settles luck once when its reward closes. Optional `RunState.pendingChoice`
holds a reward's selected offer key (or `claim` for a salvaged or empty Cache) during signal selection.
Continue discards it if it no longer matches the restored spread and signal step.
Optional `RunState.pendingChoiceForm` (`'a'` or `'b'`) is the form held with a new Amplifier; a save
whose held form belongs to anything else is rejected, and a held Amplifier without one (an older
save) asks for the form again. `BuildState.handlingVariants` and the draft marker
`RunState.handlingDraftFromRoll` are described under "Handling variants"; a spread rolled before
the marker regenerates under the old late-hold rule.
Optional `RunState.pendingModuleDecision` (`'a'`, `'b'`, `'original'` or `'level'`) is the decision held with a Module
that offers a refit or an exchange; a decision the held Module cannot take is rejected. `RunState.moduleDraftFromRoll` marks
the first spread rolled under Module refit; earlier spreads regenerate with plain Module levels.
`pendingRigDrill` can be saved immediately after the augment purchase as well as at the route.
`service.purchases` may hold `'final-fitting'` once, only at the last supply stop of a version-3
run. Such a save is rejected unless the build's newest boon is exactly the fitting that stop
sells the build without it (`fittedLast`), still at Standard level one, so a receipt can never
stand for a different card, a card the kit cannot use or a levelled one. A workshop upgrade of
the fitted augment needs an `upgrade` receipt after the fitting's. A fitting that is the build's
first transformative augment must carry its own pending drill, and no other fitting may carry
one. Saves
from before the service load unchanged.
`claim` is also held at a medical or supply stop, so Continue reopens its signal step. A recorded
Overclock signal is still paid while anything can be levelled, even with fewer than three targets.
A saved bonus Cache survives a reload after a refit as well as after an Install.

## Tuning

`DRAFT_TUNING` in `cacheDraft.ts` holds every weight and chance. Reach measured on 400 seeded
drafts per policy (cards only, no combat; taken before the Resonant Cross-links and not re-run):

| Player | Cross-link | Singular |
| --- | --- | --- |
| Routes for capstones | 93.25% | 85.75% |
| Takes capstones, ignores signals | 92.50% | 38.50% |
| Picks at random | 55.75% | 8.50% |

Combat balance measured on 2026-12-10 with the headless bot (`competent` profile, 20 rooms, seeds
1729, 2718, 3141, 4242, 5151, 6262; the random cohort uses 24 other seeds) on the final rules:
cohorts `dp-r34-*` and `dp-lz25-*`, one build of the simulation, 228 runs, 209 complete. "Same
run" below means the same outcome, the same picks, signals and final build, and in every room the
same result, seconds, damage taken, total damage dealt and end health and armor; how damage
dealt splits between sources and cards is not compared, and wall time always differs. Round
twenty-three makes Return Stroke target the nearest shocked enemy the dash actually left behind,
and Deck Vise consider the 12 nearest enemies within 160 units and pair two at least 90 degrees
apart (previously 6 within 135 and 120 degrees). The bot counts Return Stroke's lane along the
actual bolt line. Save compatibility, the HUD repeat refund, the swap card's recipe order and
stat labels also changed without changing the simulation. The same seeds give identical runs
in 11 of 12 each for both random cohorts, 42 of 48 without a Liaison, 22 of 30 focused,
21 of 24 preset, 2 of 6 Body Check grants, 58 of 72 with a matching Liaison, 22 of 30 wager and
22 of 24 always-survey runs. The runs that differ hold Return Stroke or Deck Vise, or met them
in a draft. No outcome changed: 209 of 228 runs finish, including 26 of 30 wager runs and 22 of
24 always-survey runs. Round twenty-two added four second Logistics Cross-links from sector 8
and stopped counting a Module level as the play-changing card a late Cache must hold. Two runs
that failed before now finish, bringing completions to 209 of 228 from 207. Round twenty-one fixed
wager slots per Division and added the late hold, leaving every run that took no wager with its
outcome, while the wager cohort finished 25 of 30 against 29 of 30 and the always survey 22 of
24 against 18 of 24. Round twenty paired
any of six wager costs with any of six rewards. Every run that takes no wager stayed the same,
and the wager cohort changed, finishing 29 of 30 against 28 of 30 before. Round nineteen (silhouettes, mark fixes and save checks) left all 242 runs of
the named cohorts the same as round eighteen, and its two repeat cohorts matched each other. The last change to combat (Ram's own contact hit belongs to the dash-through attack that thawed the
enemy) altered 3 of the 234 runs, counting the six Body Check grants, against the cohorts before
it: each dashes with Ram and holds Shard Harvest, and all three still finish. The other 231 are
the same runs, so replacing the card named on the hit report with a separate first-payoff
notice and refusing damage credit to the seven utility cards changed none of those fields. The
change before it (a frozen kill stays with its attack for 250 ms, per enemy) altered 14 of 228
runs, every one a build holding a shatter and a card paid by frozen kills; thirteen still
finish, and one Cryogenics run with its Liaison that had finished now dies in sector 18, which is
why that round ended at 210 rather than 211.

| Cohort | Complete | Seconds per room | Damage taken per room |
| --- | --- | --- | --- |
| Drafted, prefers Ordnance | 6 / 6 | 43.9 | 32.4 |
| Drafted, prefers Cryogenics | 4 / 6 | 44.4 | 38.3 |
| Drafted, prefers Thermal | 6 / 6 | 40.6 | 30.5 |
| Drafted, prefers Power Grid | 6 / 6 | 44.1 | 33.4 |
| Drafted, no preference | 6 / 6 | 44.4 | 31.7 |
| Drafted, takes every hazard at 70% health or better | 26 / 30 | 40.3 to 45.7 | 30.2 to 38.4 |
| Full preset kit from room one (`--preset`) | 23 / 24 | 40.9 to 43.1 | 27.4 to 33.1 |
| Drafted, cards and signals at random | 20 / 24 | 46.2 | 41.1 |

Seconds and damage are pooled over every room a cohort fought, including the room a run died in.
The simulation repeats: the two repeat hazard cohorts (`dp-r34-same-1` and `dp-r34-same-2`) match in that sense,
and every field of their reports apart from wall time is equal.

A drafted run takes 2.9 bonus picks (Install and refit). Eighteen of 30 runs hold a
Tactical, a Power and an Overdrive after the first room (the Starting Cache plus Install bonuses),
25 after the second and all 30 after the third.
Weapons deal 32% of damage, abilities 30%, boons 33% and statuses 5% (pooled over rooms). Twenty-six of 30 drafted runs
reached a Singular (median sector 14) and all 30 a Cross-link of some kind (median sector 6). In
the cohort before the dash maneuvers fourteen took at least one refit bonus (17 picks). Before refits back to a swapped-out ability stopped paying, 12 of the 31 Cores
taken in rooms 14 to 19 were such reversals; with the rule the bots take 12 Cores in sectors 14
to 19, none of
them paid reversals. The reversal count and every other "before" figure in this section (the 2.0
capstones a run, the 137 completions, the 192-room `hits` sample, the old late-Cache counts, the
Bulwark deaths, the Live Fuse trial) come from earlier cohorts on earlier rules, and the 400-,
320- and 3,000-draft surveys were one-off scripts; only the final-rules reports are kept beside
the code, so those figures cannot be re-derived from them.
These are bot numbers: use them to compare Divisions and changes, not to predict a human's win
rate. With six seeds per Division, a difference of one completion or a few points of damage
between rows is not evidence of anything (rule of thumb from re-running cohorts, not a computed
interval).

Capstones: a drafted run ends holding 3.2 capstones (2.0 with the first six Cross-links and the
Singulars alone, 2.8 once the Resonant ones were added; 3.21 over all 228 runs), and 20 of 30 runs
hold a Resonant one, the first at a median of sector 10 (never before sector 9 in 150 runs). The
bots took every Resonant one they were offered (Cold Circuit 7, Short Circuit 5, Live Fuse 4,
Avalanche 3, Comet Trail 2, Flashover 2). On 144 paired runs, the same seeds before and after the
Resonant ones, completion is 134 against 137 and damage per room is unchanged in every Division
(Cryogenics 37.7 against 37.9). That is consistent with none of the six being a trap or mandatory
(runs without one finish 33 of 37) but cannot isolate any single card. Capstones fire unevenly.
Per room held, over the 228 runs: Storm Network 32.4, Firestorm 23.5, Thermal Shock 19.3, Short
Circuit 12.9, Cold Circuit 12.2, Demolition Protocol 11.4, Superconductor 10.7, Backdraft 9.0,
Icebreaker 8.9, Plasma Arc 8.0, Meteor Slam 8.0, Comet Trail 7.4, Zero Kelvin 5.6, Brittle Impact
5.5, Ground Fault 5.1, Avalanche 4.9, Jumper Cable 4.3, Frost Pocket 3.9, Flashover 2.3, Live
Fuse 2.2, Flash Vent 1.9, Return Stroke 1.7, Body Check 0.9 and Deck Vise 0.8. Deck Vise (0.8) and
Body Check (0.9) are the lowest and the ones to watch in play. Loosening Live Fuse so its targets need
not be shocked moved it only from 2.8 to 3.0 on ten runs and was not kept.
The six-seed table above shows Cryogenics at 4 of 6; over 36 runs each the four Divisions finish
33 to 34 (Cryogenics 33), which is consistent with all four being viable and does not explain the six-seed
result. Thermal is the quickest throughout, at about 39 to 41 s a room.

Dash maneuvers: the bot performs them on purpose (it dashes through a primed enemy when it holds
the card and a charge is free). In the 30 focused runs they are offered 17 times and taken 17
(Jumper Cable 12, Backdraft 3, Icebreaker 2, Body Check 0; over the 228 runs 38, 25, 20 and 16
runs take them). Per room held in the focused cohort Icebreaker triggers 9.1 times and is
credited 344 damage, Backdraft 8.2 and 470, Jumper Cable 4.4 and 238. Before the last fix pass the
same seeds and rooms were compared with the cohort before the maneuvers existed: damage taken was
41.0 against 33.3 over Icebreaker's 18 rooms (three runs, which cannot be told from noise), 21.8
against 21.8 over Backdraft's 27 and 28.0 against 26.9 over Jumper Cable's 92, so dashing into a
pack on purpose did not measurably cost the bot health. On the final code the owners take
39.4, 30.0 and 34.9 per room held. Any change to combat makes a run diverge from its earlier self, so these
move in both directions from round to round (Icebreaker's three owners took 36.6 one round
earlier) and none of the differences can be told from noise. In round twenty-one, all six Ordnance runs granted Body Check in sector 6 finished,
with 2.8 triggers per room held (0.1 to 4.9 by run); the grant runs took 25.3 damage per room
over all their rooms and 26.9 over the 84 rooms that hold the card, against 37.3 in the same 84
rooms of the same seeds without it. The composition fixes (every card answers to the entry reading, a
shatter's kill is a frozen kill) showed in the 48-run no-Liaison cohort of the round that made
them (its reports are no longer kept): Icebreaker was credited 7,030 damage over four owners
against 4,075 over three before them, its owners took 31.7 damage per room against 35.2 in the
same 21 rooms, and Shard Harvest's share of all damage rose from 1.4% to 1.5%. In the current
48-run cohort (`dp-lz25-none`) Icebreaker's four owners hold it for 28 rooms and are credited
7,714; in the focused cohort Shard Harvest takes 1.49% of all damage.
Three to five owners per cohort is a small sample; whether a person finds the maneuver worth
aiming for is a question for a playtest.

The second Logistics Cross-links unlock in sector 8. In 30 focused runs the bot was offered
and took Frost Pocket in three runs (sectors 14, 17 and 11, 18 rooms held, 4.1 triggers and 100
damage per room), Flash Vent in three (sectors 16, 10 and 17, 17 rooms, 2.0 and 94), and Return
Stroke in eight (sectors 13 to 16, 47 rooms, 1.7 and 121). In the wager cohort Return Stroke
triggers 1.9 times and deals 149 damage per room over 49 rooms held. It now deals more damage
per room than Frost Pocket and Flash Vent in the bot cohorts but less than Jumper Cable
(12 focused runs, 83 rooms, 4.4 triggers and 238 damage per room). Three to eight owners per
cohort is a small sample. The focused bot never saw Deck Vise, a rare offer because it needs
Ordnance Resonance and a Logistics card at once. Across all 228 runs, Frost Pocket has 24 owners
and 3.9 triggers per room, Flash Vent 29 and 1.9, Return Stroke 36 and 1.7, Deck Vise 8 and 0.8,
and Body Check 16 and 0.9. In six seeds with the link granted at sector 8, Return Stroke fires
1.26 bolts and deals 100 damage per room held, with Jumper Cable dealing 170 alongside it
(`r23d-grant-return`). Before the targeting fix and the bot's lane count it fired 0.64 and
dealt 44 (`r23c-grant-return`). Deck Vise closes 1.04 times and deals 89 damage per room held
(`r23d-grant-vise`), up from 0.83 and 70 with 6 targets within 135 units at 120 degrees
(`r23-grant-vise`). Return Stroke's first version needed a Tactical press within two seconds
of the withdrawing dash and paid 7 times in 72 held rooms (0.1 per room). Now it fires on
landing, sending its bolt 460 units back through the enemy it left. The bot scores every
legal withdrawal angle by the enemies the bolt would reach in sight of the landing; while it also
holds Jumper Cable it withdraws only for two or more, otherwise for one.

Late Caches: before the sector-14 rule, 20 of the 75 ordinary Division Caches in sectors 14 to 19
offered an augment or one of the three Logistics cards that change a button, and 7 of 30 runs took
one (8 picks). On the final rules, 93 of 107 ordinary Division Caches from sector 14 offer an augment or
move, and 19 of 30 runs take at least one (22 picks: 11 Logistics moves, 11 augments). The
Guardian Cache in sector 16 is now under the rule. Of all 129 late picks, 27 are Amplifiers,
19 Support, 30 Cross-links, 18 Singulars, 14 Cores, 15 augments and 6 Modules; 91 are a Core, an augment, a capstone or one of
the three Logistics moves. The rule guarantees the option, not that it is the best card. The
tail is still the weak stretch: in 14 of 28 full runs the player enters at least three more rooms
after the last such Cache pick, sector 18 yields 17 of them in 35 Caches, and the stop before the
finale used to pay only supplies (see the final fitting, below). The option is there: 33 of those
35 sector-18 Caches offer a card that changes a button, and the bot passes up 12 Logistics moves and
six Core swaps. Over sectors 14 to 18 the bot is offered 79 moves, 38 Cores, 30 Cross-links, 31 augments and 18 Singulars and
takes 14, 14, 30, 15 and 18: it takes every capstone and turns most moves down, which is the
bot's pick order, not a measure of what a person would take. In the wager cohort, 75 of 100
late ordinary picks changed play (68 of 95 before), and 1 of 26 completed runs entered at
least three more rooms after its last play-changing acquisition (1 of 25 before).

Final fitting: across 228 bot runs on the final rules (focused, hazard, preset, random and both
Liaison cohorts), 210 reach the last stop, 203 are offered a fitting and 151 buy it; the bot buys
the revive first and the fitting when it can still pay. 190 of the 203 offers are a Logistics
move (Blitz Reset 68, Crash Landing 66, Gravity Anchor 56) and 13 are augments, because by
sector 19 most builds have fitted every augment they can. With transformative augments alone in
the pool, 1 of 30 focused runs was offered one; that is why the stop shares the late hold's
groups. Counting a bought fitting, the full focused runs that enter three or more rooms after
their last button-changing acquisition fall from 14 of 28 to 4 of 28 (all cohorts in the earlier fitting comparison: 91 of 210
to 26 of 210). In the cohort where the service was introduced the purchase did not change the
bot's result: all 150 buyers finished the finale with it and without it, in 46.4 s against 46.1 s
for the same seeds before the service, taking 44.4 damage against 43.6. The bot pays for it out of
armor and grenades (focused buyers started the finale with 63 armor against 83) and does not use a
new move on purpose, so these runs show the purchase is a real trade against supplies and nothing
about whether a person enjoys a new move in the last fight.

Hazard: on the 30 drafted seeds a bot that takes every hazard it is offered while at 70% health or
better takes 156 (5.2 a run: 32 `hits`, 24 `jam`, 27 `lockout`, 21 `misfire`, 18 `swift` and 34
`brood`) and finishes 26 runs, against 28 for one that never does. Each wager room is compared
with the same seed and sector in the no-wager cohort. The wager runs also carry the rewards and
the state their earlier wagers left, which these matches cannot separate. Each row is a cost
taken with whichever reward was drawn, so it mixes rewards.

| Cost | Rooms matched | Damage taken | Seconds |
| --- | --- | --- | --- |
| `hits` | 32 | 53.7 against 40.6 | 47.7 against 45.9 |
| `jam` | 24 | 64.0 against 43.8 | 46.1 against 43.1 |
| `brood` | 32 | 47.3 against 33.5 | 54.4 against 48.2 |
| `lockout` | 27 | 48.2 against 50.2 | 55.3 against 51.4 |
| `swift` | 18 | 46.9 against 41.3 | 49.0 against 52.3 |
| `misfire` | 20 | 62.7 against 43.1 | 51.7 against 48.0 |

In its matched `misfire` rooms the bot took 19.6 more damage and 3.7 s longer. That does not show
what Misfire costs, since the rooms also differ in what wagers paid. The bot's weapon is 32.8%
of its damage, and what a player who leans on the weapon pays is not measured. In an earlier
pass, the bot used to read a locked ability as ready and waste presses on it. Once it read
`usableAbilities`, a 45-second lock cost 22.0 more damage and 4.3 s a room and both of the
cohort's deaths fell inside it, so the lock is now 30 seconds (6.5 more damage and 2.8 s when
measured then, against 2.0 less damage and 3.9 s longer in the current cohort). Four runs died and none stalled. Two ended with no wager active and two ended in rooms with a
`brood` cost. Two of the deaths, mixed and Thermal on seed 5151, are the same run because the mixed rig picked
Thermal. These failures cannot show a trap or rule one out. The `hits` multiplier
is applied (a 13.2 hit lands as 17.8). Credits paid out 29 times at 90 each, 31 restores gave
back 27.1 health and armor on average, and there were 44 bonus Module picks.
In the earlier three-wager cohort `hits` Caches averaged tier 1.7 against 0.5 to 0.8 in the other
two, all 61 `jam` Caches reached paid their second pick and all 29 `brood` Caches led with a
missing piece (16 Cross-links, 11 augments, 2 Singulars).

The 24-run mixed-rig `dp-r34-always` survey took a wager wherever one was offered. It saw 174
signals covering 35 distinct pairs and took 139 wagers covering 33 distinct pairs. The
health-gated cohort saw and took 34 distinct pairs. Neither cohort had an offer that shared a
cost or reward across its two hazard signals. In the always survey, costs taken were
`brood` 18, `hits` 23, `jam` 30, `lockout` 16, `misfire` 31 and `swift` 21. Rewards taken were
`brood` 14, `hits` 38, `jam` 20, `lockout` 15, `misfire` 26 and `swift` 26. Of 24 runs, 22
finished and 2 died.
None of these bot figures says what a wager costs a person.

Credit: 2.2% of the focused cohort's damage ends in a fallback key ("Other cards"). Replaying the
room strip rule over its 589 fought rooms, weapons lead 507 strips (86%), a card the player
picked is named on 498 (85%; a plain top three would name one on 298, 51%) and 132 (22%) name a
restore. An independent count over the 560 rooms that ended in a Cache found the kept place
displaced a larger third contributor on 203 of them, which is why the promoted card is marked
"Your card". Phase Drain restored 1,589 armor over the cohort, Counterstrike 732 and Breach
Harvest 879 health and armor, none of which any screen showed before. Shard Harvest is credited
1.49% of damage and Shattershot 0.4%; both used to be counted under the ability or card that set
them off. The eight augments credited for their own hits take 3.7% of the focused cohort's damage
from the abilities they ride on (Scorched Fan 1.00%, Fault Line 0.71%, Ice Road 0.70%, Afterquake
0.45%, Crash Landing 0.33%, Shock Bulwark 0.33%, Ember Relay 0.15%, Meltdown Core 0.08%) and
paid in 429 room entries (Scorched Fan 97, Fault Line 82, Ember Relay 82, Afterquake 73, Shock
Bulwark 37, Ice Road 31, Crash Landing 17, Meltdown Core 10). Crediting them moves damage
between keys and changes nothing in play: the 28 focused runs the frozen-kill change did not
touch were the same runs, in the sense above. With them, 506 of the 589 fought rooms (86%; 493 before the two fire
augments, 481 before any augment was credited) hold at least one ordinary card the in-fight
strip can name.
Driving the strip with real ticks over five bot campaigns (100 rooms, 4,285 seconds of combat),
a name appears in 85 of 100 rooms (79 before Scorched Fan and Ember Relay were credited), a chip
is visible for 83% of combat time and a readout is above half opacity for 35% (the same when the previous review measured it; 32% and
23% in the two rounds before that). The same five runs hold 31 first payoffs of a new card. Each got its
line on the strip, and the HUD received a first-payoff notice for each and asked for its mark
(26 where the hit landed, 5 at the marine), every name matching a line; before the notice was
separated from hit reports, the damage-number budget merged or dropped 4 of them on the way.
Four of the runs also mark Blitz Reset's first refunded charge and two mark Gravity Anchor's
first pull, neither of which has a line (37 marks in all). This counts
notices delivered to the HUD in a headless harness, not pixels on a screen. A review that
replayed the camera over these runs on an earlier build found one of the 31 marks
(Fragmentation, Thermal 5151) never on screen because it landed off screen, which is why an
off-screen first payoff is named at the marine; a later replay found a first name shown for
eight frames because the camera left its point during the hold, which is why such a mark now
moves to the marine once. The captures show how a mark is drawn. None of this says a player looks at it.

Bulwark: before 2026-12-09 Ordnance's Power only blocked. Over 112 distinct bot campaigns, runs
that ended with Bulwark in the Power slot died 7 of 25 times against 3 of 87 for the other three
Powers, all from contact damage in sectors 8 to 18, and a bot steered into pure Ordnance finished
12 of 18 runs. The barricade now erupts under enemies in its path: one hit (65, scaled) and a
launch along the cast direction that can end in a wall slam. On the same 18 seeds Ordnance then
finished 17 with or without its Liaison and rooms were no faster (43 to 44 s). On the final rules
it finishes 17 of 18 with or without its Liaison, and over 36 runs each the four Divisions
finish 33 to 34, so Ordnance is no longer the one that dies most.

Liaisons: on 18 seeds per Division (72 runs each way) a bot that takes its own Division's Liaison
finishes 68 runs and one that takes none finishes 66 (five runs turn from loss to win and three
the other way, too few to call a win-rate effect);
seconds per room are similar (42.5 against 42.4) and damage per room is 33.7 against 34.0. What
moves is steering: the run starts on the Division's Tactical 72 times of 72 (54 without), holds
three of the Division's cards by the end of sector 1 in 71 runs (37 without), and takes 11.7 of
that Division's cards against 10.4. So the Liaison adds no stats but does switch that Division's
Resonance on earlier (mean sector 1.0 against 2.5; three unsteered runs never reach it), and the
first Resonance of any Division half a room earlier (1.0 against 1.5). It also costs something:
the first capstone arrives in sector 7.5 on average against 6.8 (the dash maneuvers brought both
forward by about a sector), and 72 steered runs end on 37 distinct ability kits against 45. A finished unsteered run discovers 9 to 14 cards of its
most-collected Division and 0 to 10 of its second, and 69 of 72 unsteered runs would recruit a
Liaison from an empty record. Replaying those records in shuffled order, the first Liaison comes on a
median of run 1 and the fourth on run 5 (run 3 to 8 for most orders); a player who only ever
follows the Thermal preference does not recruit the fourth in 18 runs, while the other three
preferences do. In 69 of 72 debriefs the goal can name a usable Liaison: 8 point at a missing
Division, 43 secure the half the player already had, and 18 rebuild a recipe that was ready.

Signals: in 3,000 seeded drafts no signal that promised two own cards dealt fewer. In bot campaigns
9% of Division Caches (266 of 2,966 over the 228 runs) still hold at most one own card, nearly all late in a run when
the preferred Division is spent. The ordinary ones are announced as "Low stock" on the signal and
headed "Shared Cache"; Guardian Caches keep their own heading, and bonus Caches have no signal of
their own.

Re-measure with `npm run playtest:sim` after changing numbers.

## How it compares

Built from the genre research and outside reviews (2026-12-09).

**What the research found.** Asked which boon system is the best in the industry, the research
picks one benchmark: Hades, with Hades II as its refinement. That is the researchers' judgement,
not a measurement. Their reasons: a power-up comes from a source with one colour and one status,
five primary inputs each take a boon, rarity shows as a bigger number, two-source and
single-source capstones give a build a visible goal, and the door shows the next reward. The
research also credits other games with single mechanics it rates above Hades' own (Slay the
Spire's hidden pity and pick-rate balancing, Balatro's paid control over randomness, Risk of Rain
2's limits on chained effects and items shown on the character, Enter the Gungeon's and Vampire
Survivors' explicit recipes, Returnal's risk with terms stated up front); those are editorial
judgements too. Division Protocol is Hades' structure in this game's fiction plus those single
mechanics.

**Counted against the benchmark.** These rows are counts, not judgements. The Hades figures are
from the research's sources (the game's wikis and Supergiant's published interviews).

| Counted | Hades | Division Protocol |
| --- | --- | --- |
| Sources with their own colour and status | 8 Olympians, plus Hermes and Chaos | 4 Divisions, plus Logistics |
| Input slots a boon can own | 5 (Attack, Special, Cast, Dash, Call) | 5 (weapon, dash, Tactical, Power, Overdrive) |
| Rarity tiers that scale a boon's numbers | 4 | 4 |
| Levelling a boon during the run | Pom of Power, shrinking gains | Overclock Modules, no dead level |
| Draftable cards in the pool | Not counted by the research (it cites 194 boon icons, an art production figure) | 80 (64 boons and 16 Core abilities) |
| Two-source capstones | 28 Duos, one for each of 28 pairs of gods | 26 Cross-links across 16 pairs, including five Gunnery pairs and Flight Deck with Cryogenics |
| Single-source capstones | 11 Legendaries | 4 Singulars |
| Risk taken for a reward, terms stated | Chaos: dozens of curse and blessing pairs | 36 wagers: any of 6 costs with any of 6 rewards |
| Next reward shown before the fight | An icon on every door | One of two signals chosen after the pick, with stock, wager terms and any ready capstone named |
| Protection from dry streaks | Odds raised by permanent Mirror ranks and by a keepsake | Pity that raises the odds within the run and a Guardian Cache that always holds a Prototype or better |
| Items earned between runs that steer the next one | About two dozen keepsakes | 4 Liaisons |
| Power carried between runs | Mirror of Night | None, by decision (`00-VISION.md`) |

Division Protocol is level on the structure (sources, slots, tiers, levelling, preview), states
more before the fight than a door icon does, and is smaller than Hades in every content count
the research gives: 30 live capstones (26 links and four Singulars) against 39 and 4 between-run items against two dozen. Wagers
are drawn as a cost and a reward, so 36 pairs stand against Chaos' dozens. The research gives no count of Hades' draftable boons to set the 80 cards
against.

**Where it stands.** Independent designer reviews scored the build on an eight-criterion rubric
out of 40 and judged it against eleven principles Hades shows best. Nine successive reviews by
a reviewer who did not write the code, each re-running the build's own bot evidence and its own
probes, scored it 32 and then 33 eight times. In every 33 the first five minutes score 5 and the
other seven criteria 4 each (choice, pacing, payoff, variety, clarity, hooks and the owner's
complaint, "boons are passive number bumps I do not notice"); the 32 had clarity at 3. On the
eleven principles the last review has it ahead of Hades on four (the next reward source is
chosen with its terms visible; dry streaks are protected, with low stock and the Guardian
guarantee stated; the debrief sets a named next goal; top-tier prerequisites a player can act on,
all 1,325 short-path claims matching native candidates), level on two (a between-run item that
steers the run; risk for reward, which moved up from behind once a wager became any of six costs
with any of six rewards and all 36 previewed pairs paid through their stated paths, though Chaos
also varies how long a curse lasts) and behind on five (every pick changes play, readable cards,
the number of two-source combinations, power carried between runs, and a distinct look in the
fight for every reward). Behind on carried power is a decision, not a gap. The round-24 review, the first after handling variants, again scored 33 with no principle moving, but found late passive or numerical picks down from 38 of 129 to 11 and every one of the thirty forms paying a distinct action. The review before it found card
silhouettes now tell Crossfire from Slipstream Mine but Lightning Rod and Ball Lightning still
shared a bolt; that 15 late Caches offered no card that changes play and the bot passed one in 32
others (it scores Logistics moves like Amplifiers), so the late-pick figure measures both the design
and the bot; that a late Core swap still left the player to compare the outgoing Core and its
dependents; and ten smaller defects (the Anchor named for a pull an eruption overrode, a name
moved to the marine left behind when the marine moved, stacks hiding the only brackets, repeats
entering bracket corners or taking a turn they could not use, the big shape skipping its motion,
two misdescribing shapes, wagers that changed with signal order, impossible Module receipts that
loaded, and stale history). These were changed after that review, none of it scored yet: every
ordinary card now has its own shape within its Division (38 shapes for 44 cards, none shared
inside a Division); the Anchor is named on the first frame its own pull moves an enemy inward;
a name moved to the marine rides with the marine for its hold; stacks hand their brackets to a
fresher mark and never chain; repeats keep out of a mark's square, and one that cannot be drawn
gives its turn back; the big shape plays its own motion; a wager is a function of the seed, the
sector, the Division and that Division's own eligibility after the pick (an ability to lock, a
missing piece, something to level), not of the other signal, and saves reject a Module receipt
no Division could have produced; every
late Cache other than a Module holds a card that changes play while any is legal, and a late
Module Cache offers a level of one; and a Core swap card states what comes in, what goes out,
what keeps working, what happens to Resonance (with its effect) and every recipe whose checklist moves.

"Best in the industry" is therefore not shown, and this document does not claim it: the build is
a smaller system on the benchmark's structure, ahead on steering and behind on content, look and
late-run variety. Whether it is fun or holds a player for another run cannot be settled without a
person playing it. No person has played this build: every score above is a reviewer's judgement of
code, captures and bot runs, bots follow their own scoring, and the rows below are design
judgements of single principles, not comparisons of whole games.

| Principle | Shown best by | Division Protocol |
| --- | --- | --- |
| A boon comes from someone: a source with a colour, a voice and a status | Hades | Matches for the four core Divisions (a speaker and one status each); Logistics has a speaker and no status |
| Slots force identity | Hades, Balatro | Matches: five input slots, mixed kits, swaps one tier up |
| Rarity scales numbers, with protection from dry streaks | Hades, Slay the Spire | Ahead on dry streaks: four tiers on real stats, pity `luck` that raises the odds (it can still miss at full luck) and a Guardian Cache that always holds a Prototype or better |
| Picks grow during the run | Hades (Pom of Power) | Matches in structure; a Module never offers a dead level. Trails in use: bots took a Module in 6 of 30 runs (20 of 30 when they take wagers, because Lockout pays one), although its signal names the card and its gain |
| Explicit recipes, signposted before you own them | Hades II, Enter the Gungeon | Close: "Opens" hints, full checklists, signals that name the capstone. The pause Loadout ranks all 30 live recipes by how many picks the build is from each. Trails Hades II in the number of recipes (29) |
| Preview the next reward | Hades | Ahead: one of two signals chosen after the pick, stock stated, and at a Guardian one signal is always for a Division with an eligible capstone (the Cache shows a capstone of the chosen Division, not every recipe at once) |
| Buy control over randomness | Balatro, Slay the Spire | Close: rising-cost rerolls and a paid-out pass. Trails Balatro's shop |
| Risk with terms stated up front | Returnal, Hades (Chaos) | Matches in honesty: each hazard signal states its cost and its reward beside the suit's health (costs: 35% harder hits, 40% slower recharge, 30% more enemy health, the Tactical, or the Power when no Tactical is fitted, locked for 30 seconds, 25% faster enemies, 45% less weapon damage; rewards: a tier on every card with a rarity, a second pick, a named missing piece of the build, a free Module level, 30 points of health and armor, 90 credits), on top of the route detours and contracts the run already had. Cost and reward are drawn separately, so any cost can come with any reward: 36 pairs, two different ones on offer at once. Close to Chaos in variety (dozens of pairs there); Chaos also lets a curse last several rooms, which no wager here does |
| Limits on chained effects | Risk of Rain 2 | Has the limits (`BUILD_LIMITS`, capped capstones). That is a fact about the code, not a claim to match Risk of Rain 2's spectacle |
| Show the build | Risk of Rain 2, Vampire Survivors | Close: capstone strip, first-trigger callouts, a tagged mark with a Division-coloured silhouette per capstone (twenty-four shapes, a few shared by cards whose colours and world effects differ, such as the return bolt of Return Stroke, Ice Stitch and Return Round; rate-limited to one per capstone every 0.3 s) that names the outcome where a card has two, a room-clear count, an in-fight strip that names the ordinary card that just paid, a new card's first hit named at the point of impact and on the strip, and after every room and in the debrief the cards that dealt the damage or restored the suit; every later payment of a known card shows that card's family silhouette and name at the point of effect (rate-limited, so a busy fight names some payments, not all). Trails Hades: the 3D effects under the marks still share silhouettes, and the card shapes (38, none shared by two cards of one Division) are small HUD marks over the effect, not the effect itself |
| Choices at natural pauses | Hades | Matches: a Cache after each draft room (supply and medical stops pay resources instead), plus Install and refit bonuses |
| Every pick changes what the player does | Hades | Level: Cores, augments, capstones, three Logistics moves, every Amplifier and the five passive Support cards change a button (each is taken in one of two forms asking for a different aim, range, timing, position or target; see "Handling variants"), and a Module also keeps, switches or exchanges a form. From sector 14 every Cache holds a card that changes play while any is legal. Round-27 review, focused cohort: 134 of 134 late spreads (depth 13 to 17) offered an action and 130 of 134 picks changed play; the four numerical picks were deliberate Module keeps. Earlier rounds: 118 of 129 (round 26), 91 of 129 (round 25) |
| Two-source combinations | Hades (duo boons) | Matches per pair, twice, for all ten source pairs: each of the six Division pairs has a Cross-link from sector 5 and a Resonant Cross-link from sector 8 once both Divisions hold their Resonance, and each core Division has a dash maneuver with Logistics from sector 5 and a second Logistics link from sector 8 (a landing, a reload, a withdrawing dash or a Power placement), requirements shown in advance. Live: 26 Cross-link cards over 16 distinct source pairs, including five Gunnery pairs and Flight Deck with Cryogenics, described in "Stations and two-source links", against 28 pairs in Hades |
| Viable, not equal, measured by pick rate | Slay the Spire | Same method, weaker data: seeded bot cohorts and per-card pick rates. Bot picks follow the bot's scoring, not a human's taste, and a passed Cache costs less than a skipped card does in Slay the Spire |
| An item earned between runs that steers the next one | Hades (keepsakes) | Matches in kind: four Division Liaisons, each recruited by finding 8 of that Division's cards, guarantee its Tactical and keep its signal on offer until Resonance. Four against Hades' two dozen keepsakes |
| Permanent progress between runs | Hades II | Light by choice: a field record of discoveries, records, the next goal and the Liaisons. No power carries over |

## Not in this version

Power that carries between runs (stat upgrades, new starting gear), a 3D cache prop in the room, voiced lines,
and distinct 3D combat effects for each capstone (the HUD marks name and shape every trigger, but
the effects under them still share silhouettes).

### Pursue a station recipe

Pin one station link from the Cache, signal screen or paused Loadout. A pin
also gets its next step named on the signal that holds it (see "Named
follow-ups"). The
checklist names the next missing ingredient before the link itself. A station
signal naming a ready link reserves it. If the current signal list can issue
the pin, the pursuit panel names the available Cache and says whether the
card is guaranteed or only a chance. The signal and the actual card carry a
Pinned recipe mark. When the card is on screen, the pursuit panel names it
and gives its choice number even without a pin. Only a pinned card gets the
Pinned recipe mark. The paused Loadout recipe map starts closed and names the
pinned or nearest recipe and its state in the summary. Taking the card confirms the recipe is complete. A
pinned partner link displaces ordinary Cross-links in its slot, but
independent Singulars can still appear. Guardian Caches do not draw station
links.

Edition 6 and later rotate ready station stock by sector. Logistics alternates its
contested slot between Division recipes and ready station recipes. A ready pin
takes priority among eligible station stock and in the competing Logistics
slot. The active signal records its reservation separately from the player's
pin, so repinning never changes the Cache already earned. Earlier editions
keep their original dealer order. The debrief can store a preference for
the next expedition. An unfinished pin comes first on either ending, with a
used link offered separately when available. The queued preference is consumed
on launch (a preset rig retry cannot draw station cards, so it leaves it
queued). Continue restores the checkpoint’s own goal without consuming a queued
preference. No cards, ranks or combat power carry over. The only thing a queued
goal changes in the dealer is that a repeated Core is put in the next Starting
Cache (see "Run flow"); a recipe pin or Repeat changes no signal.

#### Repeat

The ending asks one question about what the run made work. The button stays
short ("Repeat Ice Stitch"; once pressed, "Cancel Repeat") and the question
runs the full width of the panel under it.

| Ending | Question | Carried to the next run |
|---|---|---|
| A used Gunnery link | its last result, then its move again | the link |
| Return Round paid with Carry Through or Cross Bore | that fit and its input, again | the link and that fit |
| Return Round paid with a legacy Original | what the Original did, that it is no longer dealt, then Carry Through and its input | the link and Carry Through |
| A held link that never fired, or an unfinished pin | the move, with the fit when one applies | the link |
| Cold Crossing used | what the pad froze or staggered; catch two, or again | the link |
| Return Pad staggered, no Crossing | chill them first for Cold Crossing | Cold Crossing |
| No link held or pinned, tactical Core dealt damage | the Core's own conditional payoff | the Core |
| A Core Repeat that no Cache answered | the same question | the Core |

What the next run is told matches what it deals. A Core is said to be in the
next Starting Cache (except on a preset-rig retry, which has none), and edition 9
deals it there beside two other cards. A recipe names the card to take first and
says its station's signals appear by chance. Neither the recipe nor its tool is
promised, because no signal is added. Over 60 seeds per path, with a scripted
policy that follows the marks and signals, the goal card was offered:

| Repeat | Edition 8 | Edition 9 |
|---|---:|---:|
| Any of the four Cores | 46 to 54 | 60, all in the Starting Cache |
| Ice Stitch | 29 | 29 |
| Bank Warrant | 27 | 27 |
| Pilot Light | 31 | 31 |
| Switchyard | 34 | 34 |
| Return Round (either fit) | 23 | 23 |
| Cold Crossing | 26 | 26 |

A Repeat is stored as `repeat:<link>`, `repeat:return-round:a|b` or
`core:<ability>`; a bare link id is a plain pin. It stays live until the goal
card is actually on offer and the player takes it, takes something else,
salvages or rerolls. A Cache without it leaves it alone, and a held but
unconfirmed choice does not settle it. Unpinning a repeated link, or pinning
another, drops its Repeat.

While it is live the pursuit panel names that goal and its question, not
whichever recipe is nearest. The goal card is marked **Your Repeat**; a card or
fit on the way is marked **For your Repeat** or **Your Repeat · fit Cross
Bore**, and the matching handling choice and signal are marked too. The other
cards and choices stay as they are and nothing is preselected. Bank Warrant
suggests Wall Bank, the fit it needs.

So that the panel and its question fit one screen down to 1280×720, the ending
lists only the station cards the run held. Recipes it never held, and after a
win the build recap, sit under the expedition details.

The Return Pad debrief line says how often the pad set up Cold Crossing and how
often its own stagger fired, since a Crossing can take every body the stagger
would have caught. A mixed Crossing receipt names both counts ("Froze 1,
staggered 1 in lane"). The first pad and Crossing callouts name the footstep and
the result, and their world receipt is placed clear of the marine and the bodies
it describes.

Return Round Details show the fitted parent’s current-rank values. Cross Bore
quotes its minimum sidestep and second-hit window; Carry Through quotes the
carried-shot bonus and extra contact. Bank Warrant Details show Wall Bank’s
range and cooldown alongside the link’s own values.
