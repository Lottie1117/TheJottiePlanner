// Pebblescape launcher: the app's name over a calm tank floor, and keys that open the app
const APP = "https://jottieplans.web.app/finflora/";
const KEYS = [{ word: "Tanks", url: APP }, { word: "Guide", url: APP + "?view=guide" }, { word: "Journal", url: APP + "?view=journal" }, { word: "More", url: APP + "?view=more" }];
const M = Modifier, P = ColorProvider;
// Sea glass, the app's own colors
const K = { ground: P("#DCEFEE", "#15262D"), ink: P("#1E3640", "#E3EEEE"), soft: P("#3D5E66", "#A9C2C6"), line: P("#7FAFB3", "#4E7178"), accent: P("#2F6F8F", "#7FC6CF"), onAccent: P("#FFFFFF", "#0E1C22"),
  floor: P("#BFE0DD", "#1F3A41"), stone: P("#8FBFC2", "#3C6168"), stone2: P("#A9D1CC", "#2F5258"), plant: P("#4E9A6A", "#8FD0A8") };
// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const pill = (text, onClick, fill, ink, m = M, high = 40) => Button(m.height(high), { onClick, shape: CircleShape, colors: ButtonDefaults.buttonColors({ containerColor: fill, contentColor: ink }), contentPadding: PaddingValues({ horizontal: 14 }) }, say(text, 15, FontWeight.SemiBold));
const quiet = (text, onClick, m = M, high = 32) => OutlinedButton(m.height(high), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, 15, FontWeight.Medium));
const oval = (x, y, w, h, color) => d => d.drawOval({ color, topLeft: Offset(x, y), size: Size(w, h) });

// The tank floor: sand, a stem plant that grows with the room, and three flat pebbles. vw, vh: the room in dp.
const stem = (d, sx, top, base, bend) => {
  d.drawPath({ path: Path("M" + sx + " " + base + " Q" + (sx + bend) + " " + (top + (base - top) / 2) + " " + (sx + 2) + " " + top), color: K.plant, style: Stroke({ width: 3, cap: StrokeCap.Round }) });
  for (let y = base - 14, i = 0; y > top + 6; y -= 15, i++) {
    const x = sx + 2, side = i % 2 ? -1 : 1;
    d.drawPath({ path: Path("M" + x + " " + y + " Q" + (x + side * 9) + " " + (y - 11) + " " + (x + side * 16) + " " + (y - 8) + " Q" + (x + side * 9) + " " + (y + 1) + " " + x + " " + y + " Z"), color: K.plant });
  }
};
const floor = (m, vw, vh) => Canvas(m, { viewport: [vw, vh] }, d => {
  const base = vh - 8, two = vw >= 160 && vh >= 90;
  d.drawRoundRect({ color: K.floor, topLeft: Offset(0, vh - 10), size: Size(vw, 10), cornerRadius: CornerRadius(5) });
  stem(d, Math.min(vw * 0.22, 40), Math.max(6, vh * 0.06), base, 6);
  if (two) stem(d, vw - 30, Math.max(6, vh * 0.3), base, -6);
  const pw = Math.min(vw * (two ? 0.5 : 0.6), 120), px = two ? (vw - pw) / 2 + 8 : vw - pw - 4;
  [oval(px, vh - 24, pw * 0.42, 16, K.stone), oval(px + pw * 0.4, vh - 20, pw * 0.32, 12, K.stone2), oval(px + pw * 0.74, vh - 17, pw * 0.22, 9, K.accent)].forEach(p => p(d));
});

const head = (ctx, big) => Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(4) },
  say("Your aquarium", ctx.width < 150 ? 13 : 15, FontWeight.Normal, K.soft),
  say("Pebblescape", big, FontWeight.Bold, K.ink, M.fillMaxWidth(), { autoSize: TextAutoSize.StepBased({ minFontSize: 13, maxFontSize: big }) }));

widget = {
  initialState: {},
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), go = openUrl(APP), fs = Math.min(ctx.fontScale, 1.3);
    const button = (k, i, m) => i ? quiet(k.word, openUrl(k.url), m) : pill(k.word, openUrl(k.url), K.accent, K.onAccent, m, 32);
    const keys = (list, row) => row
      ? Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8) }, list.map((k, i) => button(k, i, M.weight(1))))
      : Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, list.map((k, i) => button(k, i, M.fillMaxWidth())));
    const page = M.fillMaxSize().clickable(go).padding(E);
    const root = node => Surface({ color: K.ground, contentColor: K.ink }, node);
    const headH = (big) => (18 + 4 + big * 1.2) * fs;
    if (f === "wide" && H < 160) return root(Row(page, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(12) },
      say("Pebblescape", 20, FontWeight.Bold, K.ink, M.weight(1), { autoSize: TextAutoSize.StepBased({ minFontSize: 13, maxFontSize: 20 }) }), pill("Open", go, K.accent, K.onAccent)));
    if (f === "wide") { const cw = (W - 2 * E - 16) * 0.58, ch = H - 2 * E - headH(28) - 8;
      return root(Row(page, { horizontalArrangement: Arrangement.spacedBy(16) },
        Column(M.weight(1).fillMaxHeight(), head(ctx, 28), Box(M.weight(1).fillMaxWidth().padding({ top: 8 }), { contentAlignment: Alignment.BottomStart }, floor(M.fillMaxSize(), cw, Math.max(30, ch)))),
        Column(M.width(Math.min(140, (W - 2 * E) * 0.42)).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(8, Alignment.Bottom) }, keys(KEYS.slice(0, 3), false)))); }
    if (f === "small") { const ch = H - 2 * E - headH(28) - 16 - 40 * fs;
      return root(Column(page, head(ctx, 28), Box(M.weight(1).fillMaxWidth().padding({ vertical: 8 }), floor(M.fillMaxSize(), W - 2 * E, Math.max(30, ch))), pill("Open", go, K.accent, K.onAccent, M.fillMaxWidth()))); }
    const large = f === "large", row = large, list = large ? KEYS : KEYS.slice(0, 3), big = large ? 34 : 28;
    const sub = large ? say("Your cosy aquarium journal", 15, FontWeight.Normal, K.soft, M.padding({ top: 6 }), { maxLines: 2 }) : null;
    const keysH = row ? (large ? 2 * 32 + 8 : 32) : list.length * 32 + (list.length - 1) * 8;
    const ch = H - 2 * E - headH(big) - (large ? 28 * fs : 0) - 24 - keysH * fs;
    return root(Column(page, head(ctx, big), sub, Box(M.weight(1).fillMaxWidth().padding({ vertical: 12 }), floor(M.fillMaxSize(), W - 2 * E, Math.max(30, ch))),
      row ? Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, keys(list.slice(0, 2), true), keys(list.slice(2), true)) : keys(list, false)));
  },
};
