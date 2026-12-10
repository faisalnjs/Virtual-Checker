import { defineCharacter } from "@markwylde/pet";
import { Ross } from "./ross.js";

const ink = "#33251f";
const skin = "#e4b290";
const shirt = "#202020";

export const Ross2 = defineCharacter({
  ...Ross,
  id: "ross-2",
  name: "Ross 2",
  body: context => [
    context.h("path", { d: "M -19 -68 Q -38 -65 -40 -44 L -34 -17 Q -17 -11 0 -11 Q 17 -11 34 -17 L 40 -44 Q 38 -65 19 -68 Z", fill: shirt, stroke: ink, strokeWidth: 2.5, strokeLinejoin: "round" }),
    context.h("path", { d: "M -17 -67 L -8 -49 L 0 -56 L 8 -49 L 17 -67", fill: "#33312f", stroke: ink, strokeWidth: 1.5, strokeLinejoin: "round" }),
    context.h("path", { d: "M -15 -63 L 0 -34 L 15 -63", fill: "none", stroke: "#9e2741", strokeWidth: 3, strokeLinecap: "round" }),
    context.h("rect", { x: -7, y: -34, width: 14, height: 10, rx: 1.5, fill: "#f5f3ed", stroke: "#8b8580", strokeWidth: 1 }),
    context.h("path", { d: "M -4 -30 H 4 M -4 -27 H 3", stroke: "#9c9690", strokeWidth: 1 }),
    context.h("text", { x: 0, y: -40, fill: "#f7f5f0", fontSize: 6, fontWeight: 700, textAnchor: "middle", fontFamily: "sans-serif" }, "SOUTH"),
    context.h("path", { d: "M -33 -17 Q 0 -10 33 -17 L 32 -11 Q 0 -5 -32 -11 Z", fill: "#332820", stroke: ink, strokeWidth: 1.5 }),
    context.h("rect", { x: -3, y: -16, width: 6, height: 5, fill: "none", stroke: "#aca28c", strokeWidth: 1 }),
    context.h("path", { d: "M -13 -75 L -13 -58 Q 0 -48 13 -58 L 13 -75 Z", fill: skin, stroke: ink, strokeWidth: 2 }),
    context.h("ellipse", { cx: -37, cy: -105, rx: 8, ry: 12, fill: skin, stroke: ink, strokeWidth: 2 }),
    context.h("ellipse", { cx: 37, cy: -105, rx: 8, ry: 12, fill: skin, stroke: ink, strokeWidth: 2 }),
    context.h("path", { d: "M -38 -118 Q -38 -153 0 -153 Q 38 -153 38 -118 L 36 -98 Q 33 -75 18 -68 Q 0 -60 -18 -68 Q -33 -75 -36 -98 Z", fill: skin, stroke: ink, strokeWidth: 2.5, strokeLinejoin: "round" }),
    context.h("path", { d: "M -38 -119 Q -40 -153 -12 -157 Q 20 -161 34 -142 Q 40 -133 38 -116 L 32 -122 Q 32 -139 19 -143 Q -4 -150 -24 -140 Q -33 -134 -33 -120 Z", fill: "#4c352c", stroke: ink, strokeWidth: 2 }),
    context.h("path", { d: "M -32 -113 Q -23 -120 -13 -115 M 13 -115 Q 23 -120 32 -113", fill: "none", stroke: "#60453a", strokeWidth: 3, strokeLinecap: "round" }),
    context.h("path", { d: "M -39 -105 L -34 -103 M 34 -103 L 39 -105", fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    context.h("rect", { x: -34, y: -111, width: 27, height: 19, rx: 7, fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    context.h("rect", { x: 7, y: -111, width: 27, height: 19, rx: 7, fill: "none", stroke: "#5a504a", strokeWidth: 2 }),
    context.h("path", { d: "M -7 -105 Q 0 -109 7 -105 M 0 -98 L -2 -86 L 3 -85", fill: "none", stroke: "#85614f", strokeWidth: 1.8, strokeLinecap: "round" }),
  ].join(""),
  arm: ({ h, side, angle, shoulder }) => h("g", { transform: `translate(${shoulder.x} ${shoulder.y}) rotate(${side === "L" ? angle : -angle})` },
    h("path", { d: "M -4 -2 Q -11 13 -8 25 L 8 25 Q 11 13 4 -2 Z", fill: shirt, stroke: ink, strokeWidth: 2 }),
    h("circle", { cx: 0, cy: 28, r: 7, fill: skin, stroke: ink, strokeWidth: 2 })),
  legs: ({ h, left, right }) => [-1, 1].map((side, index) => h("g", { transform: `translate(0 ${-(index === 0 ? left : right)})` },
    h("path", { d: `M ${side * 8} -15 L ${side * 8} -5 L ${side * 25} -5 L ${side * 25} -15 Z`, fill: "#a19d70", stroke: ink, strokeWidth: 2 }),
    h("ellipse", { cx: side * 19, cy: -4, rx: 12, ry: 5, fill: "#604238", stroke: ink, strokeWidth: 2 }))).join(""),
});
