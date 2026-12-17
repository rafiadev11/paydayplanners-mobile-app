import type { SavingsGoal, SavingsGoalInput } from "@features/planning/api";

export function goalStatusUpdate(
  goal: SavingsGoal,
  active: boolean,
): SavingsGoalInput | null {
  // PUT requires the full configuration. Never overwrite the contribution balance.
  if (goal.is_completed || goal.is_active === active) return null;
  return {
    name: goal.name,
    target_amount: goal.target_amount,
    contribution_amount: goal.contribution_amount,
    start_date: goal.start_date,
    target_date: goal.target_date,
    priority: goal.priority,
    notes: goal.notes,
    is_active: active,
  };
}
