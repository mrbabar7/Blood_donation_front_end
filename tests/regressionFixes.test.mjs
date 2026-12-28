// Problems found by running the app against the real server. These are wiring faults, so the
// checks read the source; the rules themselves have their own tests.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("a call that is dialled again after a hang-up can be accepted", () => {
  const src = read("src/context/SocketContext.tsx");
  const invite = src.slice(src.indexOf('"call:invite"'), src.indexOf('socket.on("call:end"'));
  const forget = invite.indexOf("cancelledCallsRef.current.delete(requestId)");
  assert.ok(forget > 0 && forget < invite.indexOf("setIncomingCall({ requestId"), "the earlier hang-up is forgotten before the new call rings");
});

test("the call page names the call, not who started it", () => {
  assert.doesNotMatch(read("app/call/[requestId].tsx"), /incomingVoiceCallLabel/);
});

test("every \"Register as a donor\" button opens the form", () => {
  for (const f of ["src/screens/DonorDashboard.tsx", "app/donor-card.tsx", "app/edit-profile.tsx"]) {
    assert.match(read(f), /"\/\(tabs\)\/profile\?register=1"/, f);
  }
});

test("only the rest after a donation makes a donor not eligible on Home", () => {
  const src = read("src/screens/DonorDashboard.tsx");
  assert.match(src, /const eligible = !donor \|\| donorStanding\(donor\) !== "resting"/);
});
