import { defineCharacter } from "@markwylde/pet";

const ink = "#33251f";
const skin = "#e4b290";
const shirt = "#383932";

export const Ross = defineCharacter({
  id: "ross",
  name: "Ross",
  kind: "teacher",
  face: "toon",
  antenna: false,
  rocket: false,
  palette: { phosphor: ink, phosphorDim: "#806351", screenInner: "#fff8f0", screenOuter: "#b18c76" },
  anchors: { shoulder: { x: 33, y: -53 }, antenna: { x: 0, y: -153 }, sweat: { x: 41, y: -130 } },
  effectsOffsetY: -18,
  iconViewBox: "-78 -166 156 174",
  body: ({ h, id, url }) => [
    h("defs", null,
      h("pattern", { id: id("ross-plaid"), width: 16, height: 16, patternUnits: "userSpaceOnUse" },
        h("rect", { width: 16, height: 16, fill: shirt }),
        h("path", { d: "M 2 0 V 16 M 8 0 V 16 M 0 3 H 16 M 0 10 H 16", stroke: "#b7b0a1", strokeWidth: 1.4, opacity: 0.75 }),
        h("path", { d: "M 4 0 V 16 M 0 5 H 16", stroke: "#171a19", strokeWidth: 2, opacity: 0.8 }))),
    h("path", { d: "M -19 -68 Q -38 -65 -40 -44 L -34 -11 Q -17 -3 0 -3 Q 17 -3 34 -11 L 40 -44 Q 38 -65 19 -68 Z", fill: url("ross-plaid"), stroke: ink, strokeWidth: 2.5, strokeLinejoin: "round" }),
    h("path", { d: "M -17 -70 L -21 -57 L -8 -46 L 0 -56 L 8 -46 L 21 -57 L 17 -70 Z", fill: url("ross-plaid"), stroke: ink, strokeWidth: 1.5, strokeLinejoin: "round" }),
    h("path", { d: "M -17 -65 L 0 -39 L 17 -65 Z", fill: "#eeeae0" }),
    h("path", { d: "M -13 -75 L -13 -58 Q 0 -48 13 -58 L 13 -75 Z", fill: skin, stroke: ink, strokeWidth: 2 }),
    h("ellipse", { cx: -37, cy: -105, rx: 8, ry: 12, fill: skin, stroke: ink, strokeWidth: 2 }),
    h("ellipse", { cx: 37, cy: -105, rx: 8, ry: 12, fill: skin, stroke: ink, strokeWidth: 2 }),
    h("path", { d: "M -38 -118 Q -38 -153 0 -153 Q 38 -153 38 -118 L 36 -98 Q 33 -75 18 -68 Q 0 -60 -18 -68 Q -33 -75 -36 -98 Z", fill: skin, stroke: ink, strokeWidth: 2.5, strokeLinejoin: "round" }),
    h("path", { d: "M -38 -119 Q -40 -153 -12 -157 Q 20 -161 34 -142 Q 40 -133 38 -116 L 32 -122 Q 32 -139 19 -143 Q -4 -150 -24 -140 Q -33 -134 -33 -120 Z", fill: "#4c352c", stroke: ink, strokeWidth: 2 }),
    h("path", { d: "M -32 -113 Q -23 -120 -13 -115 M 13 -115 Q 23 -120 32 -113", fill: "none", stroke: "#60453a", strokeWidth: 3, strokeLinecap: "round" }),
    h("path", { d: "M -39 -105 L -34 -103 M 34 -103 L 39 -105", fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    h("rect", { x: -34, y: -111, width: 27, height: 19, rx: 7, fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    h("rect", { x: 7, y: -111, width: 27, height: 19, rx: 7, fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    h("path", { d: "M -7 -105 Q 0 -109 7 -105 M 0 -98 L -2 -86 L 3 -85", fill: "none", stroke: "#85614f", strokeWidth: 1.8, strokeLinecap: "round" }),
  ].join(""),
  arm: ({ h, side, angle, shoulder }) => h("g", { transform: `translate(${shoulder.x} ${shoulder.y}) rotate(${side === "L" ? angle : -angle})` },
    h("path", { d: "M -4 -2 Q -11 13 -8 25 L 8 25 Q 11 13 4 -2 Z", fill: shirt, stroke: ink, strokeWidth: 2 }),
    h("circle", { cx: 0, cy: 28, r: 7, fill: skin, stroke: ink, strokeWidth: 2 })),
  legs: ({ h, left, right }) => [-1, 1].map((side, index) => h("g", { transform: `translate(0 ${-(index === 0 ? left : right)})` },
    h("path", { d: `M ${side * 9} -13 L ${side * 9} -5 L ${side * 25} -5 L ${side * 25} -13 Z`, fill: "#45433f", stroke: ink, strokeWidth: 2 }),
    h("ellipse", { cx: side * 19, cy: -4, rx: 12, ry: 5, fill: "#302c2a", stroke: ink, strokeWidth: 2 }))).join(""),
});
