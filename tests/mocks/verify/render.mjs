// Renders REAL React components without a DOM. The providers under test only
// render context providers (no host elements), so React never touches a node;
// the container just has to satisfy react-dom's entry checks.
import React from "react";
import { createRoot } from "react-dom/client";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// react-dom reads a few browser globals when it schedules work.
globalThis.window ??= globalThis;
globalThis.window.addEventListener ??= () => {};
globalThis.window.removeEventListener ??= () => {};
globalThis.window.event ??= undefined;
globalThis.window.HTMLIFrameElement ??= class HTMLIFrameElement {};

function fakeContainer() {
  const doc = { createElement: () => ({}), nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
  return {
    nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, childNodes: [], firstChild: null,
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {}, insertBefore() {},
    setAttribute() {}, style: {},
  };
}

export async function mount(element) {
  const root = createRoot(fakeContainer());
  await React.act(async () => { root.render(element); });
  return {
    rerender: (el) => React.act(async () => { root.render(el); }),
    unmount: () => React.act(async () => { root.unmount(); }),
  };
}
// Lets pending promises / microtasks settle inside act().
export const settle = (ms = 0) => React.act(async () => { await new Promise((r) => setTimeout(r, ms)); });
export const flush = () => settle(0);
export { React };
