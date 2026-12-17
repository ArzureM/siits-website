import { writeFile } from "node:fs/promises";
import { paintStill, projector } from "./hero-mesh.mjs";

const cyan = "#7eddff";
const blue = "#7eb4ef";
const lavender = "#b192eb";
const navy = "#0c1932";
const round = value => +value.toFixed(2);
const attrs = (fill, stroke, weight = 1) =>
  `fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${weight}"` : ""}`;
const path = (points, closed = true) => points.map(([x, y], i) =>
  (i === 0 ? "M" : "L") + round(x) + " " + round(y)).join("") + (closed ? "Z" : "");
const TAU = Math.PI * 2;
const steps = (count, sample) => Array.from({ length: count }, (_, i) => sample(i / count * TAU, i));
const oval = (x, y, rx, ry, count = 24) => steps(count,
  angle => [x + rx * Math.cos(angle), y + ry * Math.sin(angle)]);
const track = (count, sample) => Array.from({ length: count + 1 }, (_, i) => sample(i / count));

// The scene uses the same camera projection as the headset. Surfaces and
// details are sorted together so the illustrations can contain real overlaps.
function scene(yaw, pitch, size, build) {
  const project = projector(640, 360, yaw, pitch, size);
  const parts = [];
  function shape(rings, fill, stroke, weight = 1, closed = true, bias = 0) {
    const projected = rings.map(ring => ring.map(project));
    const points = projected[0];
    const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
    parts.push({ depth: depth + bias,
      svg: `<path d="${projected.map(ring => path(ring, closed)).join("")}" ${attrs(fill, stroke, weight)}${rings.length > 1 ? ' fill-rule="evenodd"' : ""}/>` });
  }
  const plane = (points, z) => points.map(([x, y]) => [x, y, z]);
  function plate(outline, back, front, fill = "url(#alloy)", edge = blue, holes = []) {
    // One strip per visible edge, including the wall of any through-hole.
    for (const [index, ring] of [outline, ...holes].entries()) {
      const upper = plane(ring, front);
      const lower = plane(ring, back);
      const points = upper.map(project);
      const area = points.reduce((sum, [x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length];
        return sum + x * ny - y * nx;
      }, 0);
      ring.forEach((_, i) => {
        const k = (i + 1) % ring.length;
        const [a, b, c] = [points[i], points[k], project(lower[i])];
        const side = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.sign(side * area) === (index ? 1 : -1)) {
          shape([[lower[i], upper[i], upper[k], lower[k]]], navy, edge, .62);
        }
      });
    }
    shape([outline, ...holes].map(ring => plane(ring, front)), fill, edge, 1.25);
  }
  function detail(points, z, color = cyan, weight = 1, fill = "none") {
    shape([plane(points, z)], fill, color, weight, fill !== "none", .25);
  }
  function tube(points, width, color = blue, outlined = true) {
    // Draw small round-ended segments so a tube can loop behind another part.
    points.slice(1).forEach((point, i) => {
      const [a, b] = [project(points[i]), project(point)];
      const segment = (stroke, weight) => `<path d="${path([a, b], false)}" fill="none" stroke-linecap="round" stroke="${stroke}" stroke-width="${weight}"/>`;
      parts.push({ depth: (a[2] + b[2]) / 2,
        svg: (outlined ? segment(navy, width + 2.3) : "") + segment(color, width) });
    });
  }
  build({ plate, detail, tube });
  return parts.sort((a, b) => a.depth - b.depth).map(part => part.svg).join("\n");
}

const glove = scene(.43, -.23, 97, ({ plate, detail }) => {
  const tilt = points => points.map(([x, y]) => [.96 * x + .28 * y, -.28 * x + .96 * y]);
  const mount = (points, z, ...style) => detail(tilt(points), z, ...style);
  const shell = (points, back, front, ...style) => plate(tilt(points), back, front, ...style);
  const palm = [[-.65,.48],[-.69,.02],[-.80,-.23],[-.69,-.47],[-.33,-.57],[.15,-.65],
    [.51,-.54],[.67,-.29],[.63,.18],[.41,.62],[.26,.76],[-.43,.74]];
  shell(palm, -.12, .18, "url(#alloy)", cyan);
  shell([[-.48,.54],[.33,.53],[.50,.80],[.38,1.21],[-.39,1.24],[-.53,.98]], -.17, .23);
  shell([[-.34,.76],[.31,.75],[.26,1.09],[-.28,1.12]], .23, .28, "url(#glass)", lavender);
  for (let i = 0; i < 4; i++) mount([[-.16 + i * .11,.84],[-.17 + i * .11,.96]], .30, cyan, 1.2);
  shell([[-.43,-.25],[-.13,-.47],[.37,-.29],[.44,.16],[.17,.43],[-.29,.36]], .17, .28, "url(#glass)", lavender);
  mount(oval(.04,-.04,.22,.19,36), .32, blue, 1, navy);
  mount(oval(.04,-.04,.105,.088,24), .33, cyan, 1.4, "#264364");
  mount([[-.26,.14],[-.35,.23],[-.29,.31],[-.07,.32]], .32, blue);
  mount([[.19,-.23],[.28,-.19],[.33,-.04]], .32, blue);

  const fingers = [
    [[.49,-.37],[.61,-.64],[.73,-.95],[.74,-1.21]],
    [[.20,-.49],[.25,-.86],[.32,-1.25],[.31,-1.58]],
    [[-.13,-.46],[-.14,-.87],[-.17,-1.30],[-.23,-1.65]],
    [[-.47,-.39],[-.53,-.76],[-.61,-1.09],[-.70,-1.39]],
    [[-.60,.25],[-.91,.11],[-1.13,-.10],[-1.29,-.36]]
  ];
  fingers.forEach((joints, finger) => {
    joints.slice(1).forEach(([x, y], i) => {
      const [a, b] = joints[i];
      const span = Math.hypot(x - a, y - b);
      const width = (finger === 0 ? .105 : .132) - i * .014;
      const dx = (x - a) / span, dy = (y - b) / span;
      const end = span - (i === 2 ? .004 : .042);
      const point = (along, normal) => [a + dx * along - dy * normal, b + dy * along + dx * normal];
      shell([point(-.045,-.065),point(span,-.057),point(span,.057),point(-.045,.065)],
        -.09, .01, "url(#alloy)", "#5b82a7");
      const piece = [[.026,-.68],[.065,-1],[end-.055,-.78],[end,-.33],
        [end,.33],[end-.055,.78],[.065,1],[.026,.68]].map(([u,v]) => point(u,v * width));
      shell(piece, -.03 - i * .025, .17 - i * .021, i === 2 ? "url(#glass)" : "url(#alloy)");
      const [sx, sy] = point(end - .082, 0);
      mount(oval(sx, sy, .030, .026, 10), .18 - i * .021, cyan, .8, i === 2 ? cyan : navy);
      if (i < 2) mount([point(end * .50, -.061), point(end * .50, .061)], .19 - i * .021, lavender);
    });
  });
});

const caduceus = scene(.19, -.14, 95, ({ plate, detail, tube }) => {
  for (const side of [-1, 1]) {
    const wing = points => points.map(([x, y]) => [x * side, y]);
    plate(wing([[.10,-.95],[.36,-1.07],[.72,-1.12],[1.20,-1.24],[1.70,-1.40],
      [1.58,-1.13],[1.37,-.99],[1.49,-1.02],[1.36,-.78],[1.15,-.67],
      [1.28,-.72],[1.13,-.49],[.94,-.43],[1.01,-.48],[.79,-.29],[.51,-.28],
      [.27,-.42],[.18,-.60]]), -.18, .04, "url(#alloy)", blue);
    for (const [x,y] of [[1.55,-1.18],[1.31,-.91],[1.08,-.66],[.84,-.45]]) {
      detail(wing([[.24,-.79],[.62,-.71],[x * .77,y + .05],[x,y]]), .05, lavender, 1);
    }
  }
  plate([[-.056,-1.34],[.056,-1.34],[.05,1.42],[0,1.60],[-.05,1.42]],
    -.08, .09, "url(#glass)", cyan);
  plate(oval(0,-1.45,.119,.116), -.04, .17, "url(#glass)", cyan);
  for (const side of [-1, 1]) {
    const body = track(42, t => {
      const angle = t * TAU * 1.5;
      return [side * (.48 - .38 * t) * Math.cos(angle), -.57 + t * 1.84,
        side * (.29 - .17 * t) * Math.sin(angle) + .04];
    });
    tube([[side*.24,-.64,.15],[side*.35,-.69,.11],[side*.46,-.67,.08],
      [side*.51,-.62,.05], ...body], 4.5, side > 0 ? cyan : lavender, false);
    plate([[side*.39,-.73],[side*.25,-.75],[side*.18,-.69],[side*.20,-.62],[side*.37,-.61],[side*.45,-.67]],
      .06, .18, "url(#glass)", side > 0 ? cyan : lavender);
    detail(oval(side*.26,-.69,.017,.016,8), .19, cyan, .6, cyan);
  }
});

const art = scene(.33, -.30, 94, ({ plate, detail, tube }) => {
  // Kidney-shaped body with a beveled, open thumb hole.
  const outline = steps(56, a => {
    const inset = .72 * Math.exp(-(((Math.cos(a) - .86) / .22) ** 2)) * Math.max(0, -Math.sin(a));
    return [-.19 + (1.53 - inset) * Math.cos(a) + .22 * Math.sin(a),
      .10 + 1.09 * Math.sin(a) - .14 * Math.cos(a)];
  });
  const opening = oval(.68,.40,.27,.216,24);
  plate(outline, -.26, .03, "url(#alloy)", cyan, [opening]);
  detail([...oval(.68,.40,.303,.249,28), [.983,.40]], .035, lavender);
  const colors = ["#84cef4", "#a897ef", "#da9ac7", "#eba88e", "#ddcc9d"];
  [[-1.05,-.27],[-.68,-.58],[-.20,-.67],[.26,-.54],[-1.19,.20]].forEach(([x,y], i) => {
    const puddle = steps(22, a => {
      const irregular = 1 + .10 * Math.sin(3 * a + i) + .04 * Math.cos(5 * a);
      return [x + .174 * irregular * Math.cos(a), y + .123 * irregular * Math.sin(a)];
    });
    plate(puddle,.03,.066,colors[i],colors[i]);
    detail([[x-.085,y-.025],[x-.029,y-.064],[x+.039,y-.063]],.088,"#e5f5ff",1);
  });
  const brush = (u, v) => [-.96 + u * .84 + v * .54, 1.07 - u * .54 + v * .84];
  const profile = points => points.map(([u,v]) => brush(u,v));
  plate(profile([[.00,0],[.08,-.06],[2.33,-.093],[2.58,-.10],[2.62,.10],[2.31,.108],[.07,.05]]),
    .26,.405,"url(#alloy)",cyan);
  plate(profile([[2.23,-.108],[2.76,-.119],[2.79,.122],[2.24,.117]]), .25,.43,"url(#glass)",lavender);
  for (const u of [2.36,2.48,2.70]) detail(profile([[u,-.105],[u,.107]]),.46,cyan,1.3);
  plate(profile([[2.76,-.115],[2.99,-.14],[3.33,-.075],[3.40,.00],[3.25,.10],[2.98,.141],[2.76,.114]]),
    .28,.42,"url(#bristles)",blue);
  for (let i = -3; i <= 3; i++) {
    tube(profile([[2.80,i*.031],[3.06,i*.035],[3.33,i*.017]]).map(([x,y]) => [x,y,.45]),.65,"#c3b6ef");
  }
});

function gears() {
  // Project the parallel gear planes with an affine camera so the tooth edges
  // keep their depth as the two wheels counter-rotate at their pitch ratio.
  const axis = "matrix(.91 -.14 .17 .66 0 0)";
  function gear(x, y, teeth, pitch, phase, direction, seconds) {
    const profile = steps(teeth * 6, (a, i) => {
      const radius = pitch + (i % 6 >= 2 && i % 6 <= 4 ? 5 : -5);
      return [radius * Math.cos(a), radius * Math.sin(a)];
    });
    const bore = oval(0,0,pitch * .17,pitch * .17,22);
    const cutouts = steps(5, angle => oval(Math.cos(angle) * pitch * .50, Math.sin(angle) * pitch * .50,
      pitch * .125, pitch * .125,16));
    const outline = [profile, bore, ...cutouts].map(points => path(points)).join("");
    return `<g transform="translate(${x} ${y}) ${axis}"><g transform="rotate(${phase})"><g class="gear" style="--gear-time:${seconds}s;--gear-direction:${direction}">
      <path d="${outline}" transform="translate(0 12)" ${attrs(navy,lavender,1.2)} fill-rule="evenodd"/>
      <path d="${outline}" transform="translate(0 6)" ${attrs(navy,blue,1)} fill-rule="evenodd"/>
      <path d="${outline}" ${attrs("url(#alloy)",cyan,1.5)} fill-rule="evenodd"/>
      <circle r="${pitch * .72}" fill="none" stroke="${blue}" stroke-opacity=".62"/>
      <circle r="${pitch * .26}" fill="none" stroke="${lavender}" stroke-width="1.4"/>
    </g></g></g>`;
  }
  return gear(355,260,16,78,0,"normal",48) + gear(476,261,11,53.625,7,"reverse",33);
}

const bulb = scene(.30, -.16, 96, ({ plate, tube, detail }) => {
  const offset = points => points.map(([x,y]) => [x-.91,y-.30]);
  const body = [[-.29,.56],[-.34,.31],[-.57,.03],[-.67,-.27],[-.67,-.54],[-.55,-.80],
    [-.34,-1.00],[-.10,-1.09],[.19,-1.07],[.43,-.96],[.62,-.73],[.69,-.43],
    [.63,-.13],[.49,.11],[.34,.34],[.28,.56]];
  plate(offset(body), -.24, .12, "url(#glass)", cyan);
  detail(offset([[-.51,-.51],[-.43,-.72],[-.23,-.88],[-.09,-.93]]),.16,blue,1.6);
  plate(offset([[-.30,.53],[.28,.53],[.27,.87],[.13,1.00],[-.13,1.00],[-.28,.87]]),
    -.14,.18,"url(#alloy)",blue);
  for (const y of [.62,.73,.84]) detail(offset([[-.24,y+.04],[.23,y-.018]]),.20,lavender,1.4);
  tube(offset([[-.11,.53],[-.20,-.22],[-.26,-.28],[-.13,-.35],[-.055,-.23],
    [.032,-.35],[.13,-.24],[.24,-.34],[.19,-.22],[.09,.53]]).map(([x,y]) => [x,y,.24]),2.7,"#dbf2ff");
});

const gradient = (id, stops) => `<linearGradient id="${id}" x2="0" y2="1">${stops.map(([offset,color]) =>
  `<stop offset="${offset}" stop-color="${color}"/>`).join("")}</linearGradient>`;
const symbols = { xr: glove, health: caduceus, art, engineering: gears() + bulb };
const focus = `<svg xmlns="http://www.w3.org/2000/svg">
<style>
  .gear { transform-origin: 0 0; animation: gear-turn var(--gear-time) linear infinite var(--gear-direction); animation-play-state: var(--focus-play, paused); }
  @keyframes gear-turn { to { transform: rotate(1turn); } }
  @media (prefers-reduced-motion: reduce) { .gear { animation: none; } }
</style>
<defs>
${gradient("alloy",[[0,"#263e60"],[.48,"#25304e"],[1,navy]])}
${gradient("glass",[[0,"#364c72"],[.28,"#232e53"],[.68,"#101c37"],[1,"#1b3654"]])}
${gradient("bristles",[[0,"#645284"],[1,"#233757"]])}
</defs>
${Object.entries(symbols).map(([id, illustration]) =>
  `<symbol id="${id}" viewBox="0 0 640 360" stroke-linejoin="round">\n${illustration}\n</symbol>`).join("\n")}
</svg>\n`;

// Serialize the still using the headset's Canvas painter so the fallback
// stays in step with the interactive shape and palette.
function headset() {
  const defs = [];
  const artwork = [];
  let points = [], closed = false, clipped = false;
  const ctx = {
    beginPath() { points = []; closed = false; },
    moveTo(x, y) { points = [[x,y]]; },
    lineTo(x, y) { points.push([x,y]); },
    closePath() { closed = true; },
    createLinearGradient(x1, y1, x2, y2) {
      const id = "visor-" + defs.length;
      const stops = [];
      return {
        addColorStop(offset, color) { stops.push(`<stop offset="${offset}" stop-color="${color}"/>`); },
        toString() {
          defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}">${stops.join("")}</linearGradient>`);
          return `url(#${id})`;
        }
      };
    },
    draw(fill, stroke) {
      artwork.push(`<path d="${path(points, closed)}" ${attrs(fill, stroke, this.lineWidth)} opacity="${round(this.globalAlpha)}"${clipped ? ' clip-path="url(#glass)"' : ""}/>`);
    },
    fill() { this.draw(this.fillStyle); },
    stroke() { this.draw("none", this.strokeStyle); },
    save() {},
    clip() { defs.push(`<clipPath id="glass"><path d="${path(points)}"/></clipPath>`); clipped = true; },
    restore() { clipped = false; }
  };
  paintStill(ctx, 640, 390, [cyan, blue, lavender]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="390" viewBox="0 0 640 390">
<defs>${defs.join("")}</defs>
${artwork.join("\n")}
</svg>\n`;
}

await Promise.all([
  writeFile(new URL("./hero-headset.svg", import.meta.url), headset()),
  writeFile(new URL("./focus-visuals.svg", import.meta.url), focus)
]);
