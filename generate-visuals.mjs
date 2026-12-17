import { writeFile } from "node:fs/promises";
import { paintStill, projector } from "./hero-mesh.mjs";
import { caduceusIllustration, gloveIllustration, illustrationModel, modelSpecs, paintModel, projectIllustration } from "./scene-models.mjs";

const cyan = "#7eddff";
const blue = "#7eb4ef";
const lavender = "#b192eb";
const navy = "#0c1932";
const round = value => +value.toFixed(2);
const attrs = (fill, stroke, weight = 1) =>
  `fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${weight}"` : ""}`;
const path = (points, closed = true) => points.map(([x, y], i) =>
  (i === 0 ? "M" : "L") + round(x) + " " + round(y)).join("") + (closed ? "Z" : "");
function scene(yaw,pitch,size,build) {
  const project = projector(640,360,yaw,pitch,size);
  return projectIllustration(illustrationModel(build),project).map(part=>{
    const d = part.rings.map(ring=>path(ring,part.closed)).join("");
    if (part.tube){
      const segment = (stroke,weight) =>
        `<path d="${d}" fill="none" stroke-linecap="round" stroke="${stroke}" stroke-width="${weight}"/>`;
      return (part.outlined ? segment(navy,part.weight+2.3) : "")+segment(part.stroke,part.weight);
    }
    return `<path d="${d}" ${attrs(part.fill,part.stroke,part.weight)}${part.rings.length>1 ? ' fill-rule="evenodd"' : ""}/>`;
  }).join("\n");
}

const glove = scene(.43,-.23,97,gloveIllustration);
const caduceus = scene(.19,-.14,95,caduceusIllustration);

// Share the runtime painter so the canvas and SVG use the same geometry.
function renderModel(spec, height) {
  const paths = [];
  let commands, filledPath;
  const ctx = {
    beginPath() { commands = ""; filledPath = null; },
    moveTo(x, y) { commands += "M" + round(x) + " " + round(y); },
    lineTo(x, y) { commands += "L" + round(x) + " " + round(y); },
    closePath() { commands += "Z"; },
    fill(rule) {
      filledPath = attrs(this.fillStyle);
      if (rule === "evenodd") filledPath += ' fill-rule="evenodd"';
      paths.push(this.path(filledPath));
    },
    stroke() {
      const stroke = ' stroke="' + this.strokeStyle + '" stroke-width="' + this.lineWidth + '"';
      if (filledPath) paths[paths.length - 1] = this.path(filledPath + stroke);
      else paths.push(this.path('fill="none"' + stroke));
    },
    path(attributes) {
      const opacity = this.globalAlpha === 1 ? "" : ' opacity="' + round(this.globalAlpha) + '"';
      return '<path d="' + commands + '" ' + attributes + opacity + '/>';
    }
  };
  paintModel(ctx, spec.create(true), spec, projector, 640, height);
  return paths.join("\n");
}

const gradient = (id, stops) => `<linearGradient id="${id}" x2="0" y2="1">${stops.map(([offset,color]) =>
  `<stop offset="${offset}" stop-color="${color}"/>`).join("")}</linearGradient>`;
const symbol = (id, height, illustration) =>
  `<symbol id="${id}" viewBox="0 0 640 ${height}" stroke-linejoin="round" stroke-linecap="round">
${illustration}
</symbol>`;
const focus = `<svg xmlns="http://www.w3.org/2000/svg">
<defs>
${gradient("alloy",[[0,"#263e60"],[.48,"#25304e"],[1,navy]])}
${gradient("glass",[[0,"#364c72"],[.28,"#232e53"],[.68,"#101c37"],[1,"#1b3654"]])}
</defs>
${symbol("xr", 360, glove)}
${symbol("health", 360, caduceus)}
${Object.entries(modelSpecs).map(([name, spec]) => {
  const height = spec.viewHeight ?? 440;
  return symbol(name, height, renderModel(spec, height));
}).join("\n")}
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
