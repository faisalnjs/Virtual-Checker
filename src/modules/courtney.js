import { defineCharacter } from "@markwylde/pet";

const outline = "#493b35";
const gray = "#696762";
const tan = "#b18d6f";
const pale = "#c5a184";
const pink = "#a94f70";

export const Courtney = defineCharacter({
  id: "courtney",
  name: "Courtney",
  kind: "shaggy dog",
  face: "toon",
  antenna: false,
  rocket: false,
  palette: { phosphor: "#201a19", phosphorDim: "#756053", screenInner: "#fff9f4", screenOuter: "#a38878" },
  anchors: { shoulder: { x: 30, y: -56 }, antenna: { x: 0, y: -148 }, sweat: { x: 42, y: -130 } },
  effectsOffsetY: -14,
  iconViewBox: "-80 -164 160 172",
  body: ({ h, pose, time }) => {
    const wag = Math.sin(time * (pose.hearts > 0 ? 14 : 4)) * 14;
    const ear = 8 + (pose.antenna * 0.5) + (pose.propeller * (45 + 15 * Math.sin(time * 12)));
    const earShape = side => h("g", { transform: `translate(${side * 40} -133) rotate(${-side * ear})` },
      h("path", { d: "M -10 -1 Q -17 10 -13 32 L -9 43 L -5 38 L -1 46 L 3 40 L 7 43 Q 15 27 11 1 Z", fill: "#8d715e", stroke: outline, strokeWidth: 2, strokeLinejoin: "round" }),
      h("path", { d: "M -5 7 Q -8 23 -3 34 M 3 5 Q 1 20 5 32", fill: "none", stroke: pale, strokeWidth: 2, strokeLinecap: "round" }));
    return [
      h("g", { transform: `translate(30 -37) rotate(${wag})` },
        h("path", { d: "M 0 0 Q 27 -6 31 -30 Q 33 -41 25 -45", fill: "none", stroke: outline, strokeWidth: 15, strokeLinecap: "round" }),
        h("path", { d: "M 0 0 Q 27 -6 31 -30 Q 33 -41 25 -45", fill: "none", stroke: gray, strokeWidth: 10, strokeLinecap: "round" })),
      h("path", { d: "M -32 -72 Q -46 -62 -39 -37 L -43 -28 L -35 -27 Q -30 -9 0 -9 Q 30 -9 35 -27 L 43 -28 L 39 -37 Q 46 -62 32 -72 Z", fill: gray, stroke: outline, strokeWidth: 2.5, strokeLinejoin: "round" }),
      h("path", { d: "M -21 -54 Q -13 -42 -15 -20 Q 0 -10 15 -20 Q 13 -42 21 -54", fill: "#a99584" }),
      h("path", { d: "M -31 -59 Q 0 -43 31 -59 M -14 -49 L -10 -20 M 14 -49 L 10 -20", fill: "none", stroke: pink, strokeWidth: 7, strokeLinecap: "round" }),
      h("path", { d: "M -49 -92 L -55 -83 L -49 -81 L -53 -73 L -44 -72 Q -35 -56 0 -59 Q 35 -56 44 -72 L 53 -73 L 49 -81 L 55 -83 L 49 -92 Q 49 -137 24 -143 L 19 -150 L 14 -145 L 8 -152 L 3 -146 L -3 -152 L -8 -146 L -15 -150 L -20 -143 Q -49 -137 -49 -92 Z", fill: tan, stroke: outline, strokeWidth: 2.5, strokeLinejoin: "round" }),
      h("path", { d: "M -36 -127 Q -22 -141 -8 -141 L -14 -132 L -4 -138 L -8 -126 M 35 -127 Q 22 -141 8 -141 L 14 -132 L 4 -138 L 8 -126", fill: "none", stroke: pale, strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" }),
      h("ellipse", { cx: 0, cy: -76, rx: 27, ry: 16, fill: pale }),
      h("path", { d: "M -8 -89 Q 0 -93 8 -89 Q 9 -84 0 -80 Q -9 -84 -8 -89 Z", fill: "#211c1b" }),
      h("ellipse", { cx: -2, cy: -88, rx: 2.5, ry: 1.3, fill: "#fff", opacity: 0.65 }),
      earShape(-1), earShape(1),
      h("path", { d: "M -31 -99 L -36 -89 M -27 -93 L -29 -83 M 31 -99 L 36 -89 M 27 -93 L 29 -83", stroke: "#d1ae8e", strokeWidth: 2, strokeLinecap: "round" }),
      h("circle", { cx: 0, cy: -49, r: 8, fill: "#e990ae", stroke: "#e4d9d5", strokeWidth: 2 }),
      h("path", { d: "M -4 -50 Q -4 -54 0 -51 Q 4 -54 4 -50 Q 4 -47 0 -45 Q -4 -47 -4 -50 Z", fill: "#fff1f3" }),
    ].join("");
  },
  arm: ({ h, side, angle, shoulder }) => h("g", { transform: `translate(${shoulder.x} ${shoulder.y}) rotate(${side === "L" ? angle : -angle})` },
    h("path", { d: "M -7 -2 Q -9 13 -7 24 L 7 24 Q 9 13 7 -2 Z", fill: gray, stroke: outline, strokeWidth: 2 }),
    h("ellipse", { cx: 0, cy: 25, rx: 9, ry: 7, fill: tan, stroke: outline, strokeWidth: 2 }),
    h("path", { d: "M -4 26 L -4 29 M 0 27 L 0 30 M 4 26 L 4 29", stroke: outline, strokeWidth: 1.2, strokeLinecap: "round" })),
  legs: ({ h, left, right }) => [-1, 1].map((side, index) => {
    const lift = index === 0 ? left : right;
    return h("g", { transform: `translate(0 ${-lift})` },
      h("ellipse", { cx: side * 24, cy: -15, rx: 14, ry: 12, fill: gray, stroke: outline, strokeWidth: 2 }),
      h("ellipse", { cx: side * 25, cy: -5, rx: 13, ry: 7, fill: tan, stroke: outline, strokeWidth: 2 }));
  }).join(""),
});
