// Pebblescape: one tank on the Home screen, with keys that open the app at that tank
const TANK = "Clover Cottage";
const APP = "https://jottieplans.web.app/finflora/", AT = APP + "?tank=" + encodeURIComponent(TANK);
const KEYS = [{ word: "Log a feed", short: "Feed", url: AT + "&do=feed" }, { word: "Tank TV", short: "TV", url: AT + "&do=tv" }, { word: "Open tank", short: "Open", url: AT }];
const M = Modifier, P = ColorProvider;
// Sea glass, the app's own colors
const K = { ground: P("#DCEFEE", "#15262D"), ink: P("#1E3640", "#E3EEEE"), soft: P("#3D5E66", "#A9C2C6"), line: P("#7FAFB3", "#4E7178"), accent: P("#2F6F8F", "#7FC6CF"), onAccent: P("#FFFFFF", "#0E1C22"),
  water: P("#A6D9D8", "#21454F"), floor: P("#E6D9B8", "#4A4534"), stone: P("#8FA9AB", "#5E7478"), stone2: P("#B7C6C2", "#7A8C88"), plant: P("#3F8A5B", "#8FD0A8"), fish: P("#E07A4F", "#F29B72"), fish2: P("#2F6F8F", "#BFE6EE") };
// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const pill = (text, onClick, fill, ink, m = M, high = 40) => Button(m.height(high), { onClick, shape: CircleShape, colors: ButtonDefaults.buttonColors({ containerColor: fill, contentColor: ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, 15, FontWeight.SemiBold));
const quiet = (text, onClick, m = M, high = 32) => OutlinedButton(m.height(high), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, 15, FontWeight.Medium));
const oval = (d, x, y, w, h, color) => d.drawOval({ color, topLeft: Offset(x, y), size: Size(w, h) });

// The tank: water in a rounded glass, sand, 2 stem plants, pebbles and 3 fish. vw, vh: its room in dp.
const stem = (d, sx, top, base, bend) => {
  d.drawPath({ path: Path("M" + sx + " " + base + " Q" + (sx + bend) + " " + (top + (base - top) / 2) + " " + (sx + 2) + " " + top), color: K.plant, style: Stroke({ width: 3, cap: StrokeCap.Round }) });
  for (let y = base - 12, i = 0; y > top + 6; y -= 14, i++) {
    const x = sx + 2, side = i % 2 ? -1 : 1;
    d.drawPath({ path: Path("M" + x + " " + y + " Q" + (x + side * 8) + " " + (y - 10) + " " + (x + side * 14) + " " + (y - 7) + " Q" + (x + side * 8) + " " + (y + 1) + " " + x + " " + y + " Z"), color: K.plant });
  }
};
const fish = (d, x, y, s, color, left) => {
  const dir = left ? -1 : 1;
  d.drawPath({ path: Path("M" + (x - dir * s * 0.45) + " " + y + " L" + (x - dir * s * 0.85) + " " + (y - s * 0.28) + " L" + (x - dir * s * 0.85) + " " + (y + s * 0.28) + " Z"), color });
  oval(d, x - s * 0.5, y - s * 0.3, s, s * 0.6, color);
};
const tank = (m, vw, vh) => Canvas(m.semantics({ contentDescription: TANK + ", a planted tank" }), { viewport: [vw, vh] }, d => {
  const sand = Math.max(10, vh * 0.14), base = vh - sand + 4, s = Math.max(12, Math.min(24, Math.min(vw, vh) * 0.16));
  d.drawRoundRect({ color: K.water, topLeft: Offset(0, 0), size: Size(vw, vh), cornerRadius: CornerRadius(14) });
  d.drawRoundRect({ color: K.floor, topLeft: Offset(0, vh - sand), size: Size(vw, sand), cornerRadius: CornerRadius(14) });
  d.drawRect({ color: K.floor, topLeft: Offset(0, vh - sand), size: Size(vw, sand / 2) });
  stem(d, Math.max(14, vw * 0.14), Math.max(10, vh * 0.12), base, 5);
  if (vw >= 120) stem(d, vw * 0.82, Math.max(10, vh * 0.32), base, -5);
  const pw = Math.min(vw * 0.4, 110), px = vw * 0.36;
  oval(d, px, vh - sand - 6, pw * 0.42, 14, K.stone); oval(d, px + pw * 0.38, vh - sand - 3, pw * 0.3, 10, K.stone2);
  fish(d, vw * 0.5, vh * 0.3, s, K.fish, false);
  fish(d, vw * 0.68, vh * 0.52, s * 0.8, K.fish2, true);
  if (vh >= 70) fish(d, vw * 0.38, vh * 0.58, s * 0.7, K.fish, false);
});

const head = (ctx, big, tight) => Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(4) },
  tight ? null : say("Pebblescape", ctx.width < 150 ? 13 : 15, FontWeight.Normal, K.soft),
  say(TANK, big, FontWeight.Bold, K.ink, M.fillMaxWidth(), { maxLines: tight ? 1 : 2, autoSize: TextAutoSize.StepBased({ minFontSize: 13, maxFontSize: big }) }));

widget = {
  initialState: {},
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), fs = Math.min(ctx.fontScale, 1.3);
    const word = (k, room) => (room >= 116 * fs ? k.word : k.short);
    const key = (k, i, m, room, high = 32) => i ? quiet(word(k, room), openUrl(k.url), m, high) : pill(word(k, room), openUrl(k.url), K.accent, K.onAccent, m, high);
    const stack = room => Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, KEYS.map((k, i) => key(k, i, M.fillMaxWidth(), room)));
    const page = M.fillMaxSize().clickable(openUrl(AT)).padding(E);
    const root = node => Surface({ color: K.ground, contentColor: K.ink }, node);
    const pic = (pad, vw, vh) => Box(M.weight(1).fillMaxWidth().padding(pad), tank(M.fillMaxSize(), vw, Math.max(40, vh)));
    const headH = big => (18 + 4 + big * 2.4) * fs;
    if (f === "wide" && H < 160) return root(Row(page, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(12) },
      say(TANK, 20, FontWeight.Bold, K.ink, M.weight(1), { maxLines: 2, autoSize: TextAutoSize.StepBased({ minFontSize: 13, maxFontSize: 20 }) }), key(KEYS[0], 0, M, 999, 40)));
    if (f === "wide") { const cw = Math.min(150, (W - 2 * E) * 0.42), lw = W - 2 * E - cw - 16;
      return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(16) },
        Column(M.weight(1).fillMaxHeight(), head(ctx, 28), pic({ top: 8 }, lw, H - 2 * E - headH(28) - 8)),
        Column(M.width(cw).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(8, Alignment.Bottom) }, stack(cw)))); }
    if (f === "small") { const tight = H < 190 * fs, big = tight ? 20 : 28;
      return root(Column(page, head(ctx, big, tight), pic({ vertical: 6 }, W - 2 * E, H - 2 * E - (tight ? big * 1.2 * fs : headH(big)) - 52 * fs), key(KEYS[0], 0, M.fillMaxWidth(), W - 2 * E, 40))); }
    const large = f === "large", room = W - 2 * E;
    const sub = large ? say("Your cosy aquarium journal", 15, FontWeight.Normal, K.soft, M.padding({ top: 6 }), { maxLines: 2 }) : null;
    const keys = large ? Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, key(KEYS[0], 0, M.fillMaxWidth(), room, 44),
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8) }, KEYS.slice(1).map((k, i) => key(k, i + 1, M.weight(1), (room - 8) / 2)))) : stack(room);
    const keysH = large ? 44 + 8 + 32 : 3 * 32 + 16;
    return root(Column(page, head(ctx, large ? 34 : 28), sub, pic({ vertical: 12 }, room, H - 2 * E - headH(large ? 34 : 28) - (large ? 28 : 0) - 24 - keysH * fs), keys));
  },
};
