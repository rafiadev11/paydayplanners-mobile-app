import assert from "node:assert/strict";
import { it } from "node:test";
import { goalStatusUpdate } from "@features/goals/goal-status";

const plan = {
  name: "Japan trip",
  target_amount: "5000.00",
  contribution_amount: "200.00",
  start_date: "2026-10-01",
  target_date: null,
  priority: 3,
  notes: "Flights and hotels",
};
const goal = {
  ...plan,
  id: 7,
  is_active: true,
  is_completed: false,
  saved_amount: "3200.00",
  remaining_target: "1800.00",
};

it("pauses without writing a stale balance or calculated fields", () => {
  assert.deepEqual(goalStatusUpdate(goal, false), {
    ...plan,
    is_active: false,
  });
});
it("resumes a dated goal without changing its deadline or per-payday settings", () => {
  const dated = {
    ...plan,
    target_date: "2027-06-01",
    contribution_amount: null,
  };
  assert.deepEqual(
    goalStatusUpdate({ ...goal, ...dated, is_active: false }, true),
    { ...dated, is_active: true },
  );
});
it("skips a redundant update or a goal completed on another device", () => {
  assert.equal(goalStatusUpdate(goal, true), null);
  assert.equal(
    goalStatusUpdate({ ...goal, is_active: false, is_completed: true }, true),
    null,
  );
});
